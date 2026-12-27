import { NextRequest, NextResponse } from "next/server";
import { isWithinQuietHours, renderTemplate, toLocalDateInputValue } from "@/lib/format";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * POST /api/automations/run
 * Cron-ready endpoint (Vercel Cron / Supabase pg_cron / Trigger.dev).
 * Performs just-in-time safety checks: quiet hours, opt-out, unpaid/not-cancelled, idempotency.
 */
export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization");
    const cronSecret = process.env.CRON_SECRET;
    if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = getSupabaseAdminClient();
    const waToken = process.env.WHATSAPP_API_TOKEN;
    const waPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;

    if (!supabase) {
      return NextResponse.json({
        mode: "dry_run",
        note: "Supabase service role not configured. Connect .env.local to execute scheduled automations.",
        processed: 0,
        sent: 0,
        skipped: 0,
      });
    }

    const todayStr = toLocalDateInputValue();
    const { data: workspaces } = await supabase.from("workspaces").select("*");
    let sent = 0;
    let skipped = 0;
    let processed = 0;

    for (const ws of workspaces ?? []) {
      if (
        isWithinQuietHours(
          ws.quiet_hours_start || "21:00",
          ws.quiet_hours_end || "08:00",
          new Date(),
          ws.timezone || "Asia/Kolkata"
        )
      ) {
        skipped += 1;
        continue;
      }

      const { data: invoices } = await supabase
        .from("invoices")
        .select("id, invoice_number, amount_cents, due_date, customer_id, status")
        .eq("workspace_id", ws.id)
        .in("status", ["sent", "overdue"])
        .lte("due_date", todayStr);

      for (const inv of invoices ?? []) {
        processed += 1;
        const idempotencyKey = `cron-inv-due-${inv.id}-${todayStr}`;
        const { data: existingLog } = await supabase
          .from("message_logs")
          .select("id")
          .eq("idempotency_key", idempotencyKey)
          .maybeSingle();

        if (existingLog) {
          skipped += 1;
          continue;
        }

        const { data: customer } = await supabase
          .from("customers")
          .select("id, name, phone, opted_out")
          .eq("id", inv.customer_id)
          .maybeSingle();

        if (!customer || customer.opted_out) {
          skipped += 1;
          continue;
        }

        const preview = renderTemplate(
          "Hi {name}, a friendly reminder from {business}: invoice {invoice} for {amount} is due ({dueDate}).",
          {
            name: customer.name.split(" ")[0],
            business: ws.name,
            invoice: inv.invoice_number,
            amount: `${ws.currency} ${(inv.amount_cents / 100).toFixed(0)}`,
            dueDate: inv.due_date,
          }
        );

        let status: "sent" | "skipped" | "failed" = "skipped";
        if (waToken && waPhoneId) {
          const digits = String(customer.phone).replace(/\D/g, "");
          const to = digits.length === 10 ? `91${digits}` : digits;
          const res = await fetch(`https://graph.facebook.com/v21.0/${waPhoneId}/messages`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${waToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              messaging_product: "whatsapp",
              to,
              type: "text",
              text: { body: preview },
            }),
          });
          status = res.ok ? "sent" : "failed";
        }

        await supabase.from("message_logs").insert({
          workspace_id: ws.id,
          customer_id: customer.id,
          channel: "whatsapp",
          trigger_type: "invoice_due",
          status,
          idempotency_key: idempotencyKey,
          preview: preview.slice(0, 120),
          sent_at: status === "sent" ? new Date().toISOString() : null,
        });

        if (status === "sent") sent += 1;
        else skipped += 1;
      }
    }

    return NextResponse.json({
      ok: true,
      mode: waToken && waPhoneId ? "cloud_api" : "dry_run",
      processed,
      sent,
      skipped,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Automation runner failed" },
      { status: 500 }
    );
  }
}

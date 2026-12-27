import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * GET /api/webhooks/whatsapp
 * Meta WhatsApp Business Cloud API webhook verification handshake.
 */
export async function GET(req: NextRequest) {
  const mode = req.nextUrl.searchParams.get("hub.mode");
  const token = req.nextUrl.searchParams.get("hub.verify_token");
  const challenge = req.nextUrl.searchParams.get("hub.challenge");
  const expected = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || "pocketdesk_verify_token";

  if (mode === "subscribe" && token === expected && challenge) {
    return new NextResponse(challenge, { status: 200 });
  }
  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}

/**
 * POST /api/webhooks/whatsapp
 * Handles incoming WhatsApp STOP opt-outs and message status updates.
 */
export async function POST(req: NextRequest) {
  try {
    const payload = (await req.json()) as {
      entry?: Array<{
        changes?: Array<{
          value?: {
            messages?: Array<{ from?: string; text?: { body?: string } }>;
            statuses?: Array<{ id?: string; status?: string }>;
          };
        }>;
      }>;
    };

    const supabase = getSupabaseAdminClient();
    const entries = payload.entry ?? [];
    let optOutsProcessed = 0;

    for (const entry of entries) {
      for (const change of entry.changes ?? []) {
        const messages = change.value?.messages ?? [];
        for (const msg of messages) {
          const text = msg.text?.body?.trim().toUpperCase() ?? "";
          const from = msg.from ?? "";
          if (["STOP", "UNSUBSCRIBE", "CANCEL"].includes(text) && from && supabase) {
            const last10 = from.slice(-10);
            await supabase
              .from("customers")
              .update({ opted_out: true })
              .ilike("phone", `%${last10}%`);
            optOutsProcessed += 1;
          }
        }
      }
    }

    return NextResponse.json({ ok: true, optOutsProcessed });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Webhook processing failed" },
      { status: 500 }
    );
  }
}

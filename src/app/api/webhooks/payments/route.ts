import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * POST /api/webhooks/payments
 * Handles Razorpay (`payment_link.paid`) and Stripe (`checkout.session.completed`) webhooks
 * to automatically mark invoices as paid in Supabase.
 */
export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const rzpSig = req.headers.get("x-razorpay-signature");
    const stripeSig = req.headers.get("stripe-signature");

    const supabase = getSupabaseAdminClient();
    let invoiceId: string | null = null;
    let provider: "razorpay" | "stripe" | "unknown" = "unknown";

    // --- Razorpay Verification & Parsing ---
    if (rzpSig) {
      provider = "razorpay";
      const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
      if (secret) {
        const expected = crypto
          .createHmac("sha256", secret)
          .update(rawBody)
          .digest("hex");
        if (expected !== rzpSig) {
          return NextResponse.json({ error: "Invalid Razorpay signature" }, { status: 401 });
        }
      }
      const event = JSON.parse(rawBody) as {
        event?: string;
        payload?: { payment_link?: { entity?: { reference_id?: string; notes?: { invoice_id?: string } } } };
      };
      if (event.event === "payment_link.paid") {
        invoiceId =
          event.payload?.payment_link?.entity?.reference_id ??
          event.payload?.payment_link?.entity?.notes?.invoice_id ??
          null;
      }
    }
    // --- Stripe Parsing (verify with STRIPE_WEBHOOK_SECRET + stripe SDK when deployed) ---
    else if (stripeSig) {
      provider = "stripe";
      const event = JSON.parse(rawBody) as {
        type?: string;
        data?: { object?: { metadata?: { invoice_id?: string }; client_reference_id?: string } };
      };
      if (event.type === "checkout.session.completed") {
        invoiceId =
          event.data?.object?.metadata?.invoice_id ??
          event.data?.object?.client_reference_id ??
          null;
      }
    }

    if (invoiceId && supabase) {
      await supabase
        .from("invoices")
        .update({ status: "paid", paid_at: new Date().toISOString() })
        .eq("id", invoiceId);
    }

    return NextResponse.json({ ok: true, provider, markedPaidInvoiceId: invoiceId });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Payment webhook error" },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";

/**
 * POST /api/payments/link
 * Creates a Razorpay Payment Link when configured, or returns a UPI deep-link fallback.
 */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      invoiceId?: string;
      invoiceNumber?: string;
      amountCents?: number;
      currency?: string;
      customerName?: string;
      customerPhone?: string;
      businessName?: string;
      upiId?: string;
    };

    if (!body.amountCents || !body.invoiceId) {
      return NextResponse.json({ error: "Missing amountCents or invoiceId" }, { status: 400 });
    }

    const rzpKey = process.env.RAZORPAY_KEY_ID;
    const rzpSecret = process.env.RAZORPAY_KEY_SECRET;

    if (rzpKey && rzpSecret && (body.currency ?? "INR") === "INR") {
      const auth = Buffer.from(`${rzpKey}:${rzpSecret}`).toString("base64");
      const res = await fetch("https://api.razorpay.com/v1/payment_links", {
        method: "POST",
        headers: {
          Authorization: `Basic ${auth}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: body.amountCents,
          currency: "INR",
          reference_id: body.invoiceId,
          description: `Invoice ${body.invoiceNumber ?? body.invoiceId}`,
          customer: {
            name: body.customerName || "Customer",
            contact: body.customerPhone || undefined,
          },
          notify: { sms: true, email: false },
          notes: { invoice_id: body.invoiceId },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        return NextResponse.json(
          { error: "Razorpay API error", details: data },
          { status: 502 }
        );
      }
      return NextResponse.json({
        provider: "razorpay",
        url: data.short_url,
        id: data.id,
      });
    }

    // Universal UPI deep-link fallback (works immediately with zero API setup)
    const amount = (body.amountCents / 100).toFixed(2);
    const pa = encodeURIComponent(body.upiId || "");
    const pn = encodeURIComponent(body.businessName || "PocketDesk");
    const tn = encodeURIComponent(`Invoice ${body.invoiceNumber ?? body.invoiceId}`);
    const upiUrl = body.upiId
      ? `upi://pay?pa=${pa}&pn=${pn}&am=${amount}&cu=INR&tn=${tn}`
      : null;

    return NextResponse.json({
      provider: "upi_fallback",
      url: upiUrl,
      note: "Configure RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET in .env.local for hosted payment links & auto-paid webhooks.",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create payment link" },
      { status: 500 }
    );
  }
}

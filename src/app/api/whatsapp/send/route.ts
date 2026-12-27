import { NextRequest, NextResponse } from "next/server";
import { buildWhatsAppUrl, normalizePhoneForWhatsApp } from "@/lib/format";

/**
 * POST /api/whatsapp/send
 * Sends a WhatsApp message via Meta Cloud API when configured.
 * Gracefully falls back to a wa.me deep-link descriptor when API keys are absent.
 */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      to?: string;
      message?: string;
      idempotencyKey?: string;
    };

    if (!body.to || !body.message) {
      return NextResponse.json({ error: "Missing 'to' or 'message'" }, { status: 400 });
    }

    const token = process.env.WHATSAPP_API_TOKEN;
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const waLink = buildWhatsAppUrl(body.to, body.message);

    if (!token || !phoneNumberId) {
      return NextResponse.json({
        mode: "fallback_deep_link",
        status: "not_configured",
        waUrl: waLink,
        note: "Set WHATSAPP_API_TOKEN and WHATSAPP_PHONE_NUMBER_ID in .env.local for automated API sending.",
      });
    }

    const toDigits = normalizePhoneForWhatsApp(body.to);
    const apiRes = await fetch(
      `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: toDigits,
          type: "text",
          text: { body: body.message },
        }),
      }
    );

    const payload = await apiRes.json();
    if (!apiRes.ok) {
      return NextResponse.json(
        { error: "WhatsApp API error", details: payload, waUrl: waLink },
        { status: 502 }
      );
    }

    return NextResponse.json({
      mode: "cloud_api",
      status: "sent",
      providerMessageId: payload?.messages?.[0]?.id ?? null,
      idempotencyKey: body.idempotencyKey ?? null,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to send message" },
      { status: 500 }
    );
  }
}

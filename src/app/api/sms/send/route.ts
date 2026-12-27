import { NextRequest, NextResponse } from "next/server";
import { buildSmsUrl, normalizePhoneForWhatsApp } from "@/lib/format";

/**
 * POST /api/sms/send
 * Sends an SMS via Twilio (global) or MSG91 (India DLT) when configured.
 * Gracefully returns an `sms:` deep-link fallback when API keys are absent.
 */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { to?: string; message?: string };
    if (!body.to || !body.message) {
      return NextResponse.json({ error: "Missing 'to' or 'message'" }, { status: 400 });
    }

    const smsLink = buildSmsUrl(body.to, body.message);

    // 1. Twilio adapter (global)
    const twilioSid = process.env.TWILIO_ACCOUNT_SID;
    const twilioToken = process.env.TWILIO_AUTH_TOKEN;
    const twilioFrom = process.env.TWILIO_FROM_NUMBER;
    if (twilioSid && twilioToken && twilioFrom) {
      const auth = Buffer.from(`${twilioSid}:${twilioToken}`).toString("base64");
      const form = new URLSearchParams({
        To: body.to,
        From: twilioFrom,
        Body: body.message,
      });
      const res = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`,
        {
          method: "POST",
          headers: {
            Authorization: `Basic ${auth}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: form.toString(),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        return NextResponse.json({ error: "Twilio API error", details: data }, { status: 502 });
      }
      return NextResponse.json({ mode: "twilio", status: "sent", id: data.sid });
    }

    // 2. MSG91 adapter (India DLT)
    const msg91Key = process.env.MSG91_AUTH_KEY;
    const msg91TemplateId = process.env.MSG91_TEMPLATE_ID;
    if (msg91Key && msg91TemplateId) {
      const res = await fetch("https://control.msg91.com/api/v5/flow/", {
        method: "POST",
        headers: {
          authkey: msg91Key,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          template_id: msg91TemplateId,
          recipients: [
            {
              mobiles: normalizePhoneForWhatsApp(body.to),
              message: body.message,
            },
          ],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        return NextResponse.json({ error: "MSG91 API error", details: data }, { status: 502 });
      }
      return NextResponse.json({ mode: "msg91", status: "sent", data });
    }

    return NextResponse.json({
      mode: "fallback_deep_link",
      status: "not_configured",
      smsUrl: smsLink,
      note: "Configure Twilio or MSG91 credentials in .env.local for automated SMS sending.",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to send SMS" },
      { status: 500 }
    );
  }
}

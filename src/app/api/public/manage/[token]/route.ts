import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { isWithinRescheduleCutoff } from "@/lib/format";

const manageRateMap = new Map<string, { count: number; resetAt: number }>();

function checkManageRateLimit(ip: string, limit = 10, windowMs = 10 * 60 * 1000): boolean {
  const now = Date.now();
  const entry = manageRateMap.get(ip);
  if (!entry || now > entry.resetAt) {
    manageRateMap.set(ip, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= limit) return false;
  entry.count += 1;
  return true;
}

/**
 * GET /api/public/manage/[token]
 * Fetches a booking by its reschedule_token for the customer self-reschedule portal.
 */
export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({ mode: "local", token });
  }

  const { data: booking } = await supabase
    .from("bookings")
    .select("id, workspace_id, service_id, start_at, end_at, status, staff_name")
    .eq("reschedule_token", token)
    .maybeSingle();

  if (!booking) {
    return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  }

  const [wsRes, svcRes] = await Promise.all([
    supabase
      .from("workspaces")
      .select("name, slug, phone, settings")
      .eq("id", booking.workspace_id)
      .maybeSingle(),
    supabase
      .from("services")
      .select("name, duration_min")
      .eq("id", booking.service_id)
      .maybeSingle(),
  ]);

  return NextResponse.json({
    mode: "supabase",
    booking: {
      id: booking.id,
      startAt: booking.start_at,
      endAt: booking.end_at,
      status: booking.status,
      staffName: booking.staff_name,
      serviceName: svcRes.data?.name ?? "Appointment",
      durationMin: svcRes.data?.duration_min ?? 30,
      businessName: wsRes.data?.name ?? "Business",
      businessPhone: wsRes.data?.phone ?? "",
    },
  });
}

/**
 * PATCH /api/public/manage/[token]
 * Lets the customer reschedule or cancel their booking using the signed token.
 */
export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!checkManageRateLimit(ip)) {
    return NextResponse.json(
      { error: "Too many requests. Please try again in a few minutes." },
      { status: 429 }
    );
  }

  const { token } = await context.params;
  const body = (await req.json()) as { action?: "reschedule" | "cancel"; startAt?: string };
  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({ mode: "local", updated: false });
  }

  const { data: booking } = await supabase
    .from("bookings")
    .select("id, start_at, end_at")
    .eq("reschedule_token", token)
    .maybeSingle();

  if (!booking) {
    return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  }

  if (isWithinRescheduleCutoff(booking.start_at, 2)) {
    return NextResponse.json(
      { error: "Self-service changes are closed within 2 hours of the appointment. Please call the business directly." },
      { status: 409 }
    );
  }

  if (body.action === "cancel") {
    await supabase.from("bookings").update({ status: "cancelled" }).eq("id", booking.id);
    return NextResponse.json({ ok: true, status: "cancelled" });
  }

  if (body.action === "reschedule" && body.startAt) {
    const durMs = new Date(booking.end_at).getTime() - new Date(booking.start_at).getTime();
    const start = new Date(body.startAt);
    const end = new Date(start.getTime() + Math.max(15 * 60000, durMs));
    await supabase
      .from("bookings")
      .update({
        start_at: start.toISOString(),
        end_at: end.toISOString(),
        status: "confirmed",
      })
      .eq("id", booking.id);
    return NextResponse.json({ ok: true, status: "confirmed", startAt: start.toISOString() });
  }

  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
}

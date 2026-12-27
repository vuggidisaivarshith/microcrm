import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * GET /api/public/book/[slug]
 * Returns public workspace details, active services, and busy slots from Supabase.
 * Falls back cleanly to { mode: "local" } when Supabase service credentials aren't set.
 */
export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({ mode: "local", slug });
  }

  const { data: ws } = await supabase
    .from("workspaces")
    .select("id, name, slug, phone, currency, timezone, settings")
    .eq("slug", slug)
    .maybeSingle();

  if (!ws) {
    return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
  }

  const [servicesRes, bookingsRes] = await Promise.all([
    supabase
      .from("services")
      .select("id, name, duration_min, price_cents, active")
      .eq("workspace_id", ws.id)
      .eq("active", true),
    supabase
      .from("bookings")
      .select("start_at, end_at, status")
      .eq("workspace_id", ws.id)
      .neq("status", "cancelled")
      .gte("start_at", new Date().toISOString()),
  ]);

  return NextResponse.json({
    mode: "supabase",
    workspace: {
      id: ws.id,
      name: ws.name,
      slug: ws.slug,
      phone: ws.phone ?? "",
      currency: ws.currency ?? "INR",
      workingHours:
        (ws.settings as { workingHours?: string } | null)?.workingHours ?? "09:00 - 20:00",
    },
    services: (servicesRes.data ?? []).map((s) => ({
      id: s.id,
      name: s.name,
      durationMin: s.duration_min,
      priceCents: s.price_cents,
    })),
    busySlots: (bookingsRes.data ?? []).map((b) => ({
      startAt: b.start_at,
      endAt: b.end_at,
      status: b.status,
    })),
  });
}

const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string, limit = 5, windowMs = 10 * 60 * 1000): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);
  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= limit) return false;
  entry.count += 1;
  return true;
}

/**
 * POST /api/public/book/[slug]
 * Creates/matches a customer and inserts a self-booked slot into Supabase.
 * Includes honeypot spam check & basic IP rate limiting.
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!checkRateLimit(ip)) {
    return NextResponse.json(
      { error: "Too many booking requests. Please try again in a few minutes." },
      { status: 429 }
    );
  }

  const { slug } = await context.params;
  const body = (await req.json()) as {
    serviceId?: string;
    startAt?: string;
    name?: string;
    phone?: string;
    notes?: string;
    website?: string; // honeypot field
  };

  // Silently accept & discard bot submissions that fill hidden honeypot field
  if (body.website && body.website.trim().length > 0) {
    return NextResponse.json({ ok: true, saved: false });
  }

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({ mode: "local", saved: false });
  }
  if (!body.serviceId || !body.startAt || !body.name || !body.phone) {
    return NextResponse.json({ error: "Missing required booking fields" }, { status: 400 });
  }

  const { data: ws } = await supabase
    .from("workspaces")
    .select("id")
    .eq("slug", slug)
    .maybeSingle();
  if (!ws) return NextResponse.json({ error: "Workspace not found" }, { status: 404 });

  const { data: svc } = await supabase
    .from("services")
    .select("id, duration_min")
    .eq("id", body.serviceId)
    .maybeSingle();
  const durationMin = svc?.duration_min ?? 30;

  const last10 = body.phone.replace(/\D/g, "").slice(-10);
  const { data: existingCust } = await supabase
    .from("customers")
    .select("id")
    .eq("workspace_id", ws.id)
    .ilike("phone", `%${last10}%`)
    .maybeSingle();

  let customerId = existingCust?.id as string | undefined;
  if (!customerId) {
    const { data: created } = await supabase
      .from("customers")
      .insert({
        workspace_id: ws.id,
        name: body.name.trim(),
        phone: body.phone.trim(),
        status: "booked",
        tags: ["Booking Link"],
      })
      .select("id")
      .single();
    customerId = created?.id;
  }

  const start = new Date(body.startAt);
  const end = new Date(start.getTime() + durationMin * 60000);
  const { data: booking, error } = await supabase
    .from("bookings")
    .insert({
      workspace_id: ws.id,
      customer_id: customerId,
      service_id: body.serviceId,
      start_at: start.toISOString(),
      end_at: end.toISOString(),
      status: "confirmed",
      source: "public_link",
      notes: body.notes?.trim() ?? "",
    })
    .select("id, start_at")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ mode: "supabase", saved: true, booking });
}

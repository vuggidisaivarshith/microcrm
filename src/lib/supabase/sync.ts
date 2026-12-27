import type { CRMState } from "../types";
import { getSupabaseBrowserClient } from "./client";

/**
 * Loads the authenticated user's first workspace snapshot from Supabase.
 * Returns null if not configured, not signed in, or no workspace exists yet.
 */
export async function loadWorkspaceFromSupabase(): Promise<CRMState | null> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return null;

  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.user) return null;

  const { data: membership } = await supabase
    .from("workspace_members")
    .select("workspace_id")
    .eq("user_id", session.user.id)
    .limit(1)
    .maybeSingle();

  if (!membership?.workspace_id) return null;
  const wsId = membership.workspace_id as string;

  const [wsRes, svcRes, custRes, bkRes, invRes, tplRes, logRes] = await Promise.all([
    supabase.from("workspaces").select("*").eq("id", wsId).single(),
    supabase.from("services").select("*").eq("workspace_id", wsId),
    supabase.from("customers").select("*").eq("workspace_id", wsId).order("created_at", { ascending: false }),
    supabase.from("bookings").select("*").eq("workspace_id", wsId).order("start_at", { ascending: true }),
    supabase.from("invoices").select("*").eq("workspace_id", wsId).order("created_at", { ascending: false }),
    supabase.from("message_templates").select("*").eq("workspace_id", wsId),
    supabase.from("message_logs").select("*").eq("workspace_id", wsId).order("created_at", { ascending: false }).limit(100),
  ]);

  if (!wsRes.data) return null;
  const ws = wsRes.data;

  return {
    workspace: {
      id: ws.id,
      name: ws.name,
      slug: ws.slug,
      businessType: ws.business_type || "other",
      phone: ws.phone || "",
      currency: ws.currency || "INR",
      timezone: ws.timezone || "Asia/Kolkata",
      upiId: ws.upi_id || "",
      googleReviewUrl: ws.google_review_url || "",
      quietHoursStart: ws.quiet_hours_start || "21:00",
      quietHoursEnd: ws.quiet_hours_end || "08:00",
      workingHours: (ws.settings as { workingHours?: string } | null)?.workingHours || "09:00 - 20:00",
    },
    services: (svcRes.data ?? []).map((s) => ({
      id: s.id,
      workspaceId: s.workspace_id,
      name: s.name,
      durationMin: s.duration_min,
      priceCents: s.price_cents,
      active: s.active,
    })),
    customers: (custRes.data ?? []).map((c) => ({
      id: c.id,
      workspaceId: c.workspace_id,
      name: c.name,
      phone: c.phone,
      status: c.status,
      tags: c.tags ?? [],
      notes: c.notes ?? "",
      optedOut: Boolean(c.opted_out),
      lastVisitAt: c.last_visit_at,
      createdAt: c.created_at,
    })),
    bookings: (bkRes.data ?? []).map((b) => ({
      id: b.id,
      workspaceId: b.workspace_id,
      customerId: b.customer_id,
      serviceId: b.service_id,
      startAt: b.start_at,
      endAt: b.end_at,
      status: b.status,
      notes: b.notes ?? "",
      source: b.source ?? "owner",
      createdAt: b.created_at,
    })),
    invoices: (invRes.data ?? []).map((i) => ({
      id: i.id,
      workspaceId: i.workspace_id,
      customerId: i.customer_id,
      bookingId: i.booking_id,
      invoiceNumber: i.invoice_number,
      items: i.items ?? [],
      amountCents: i.amount_cents,
      status: i.status,
      dueDate: i.due_date,
      paymentUrl: i.payment_url,
      createdAt: i.created_at,
      paidAt: i.paid_at,
    })),
    templates: (tplRes.data ?? []).map((t) => ({
      id: t.id,
      trigger: t.trigger_type,
      label: String(t.trigger_type).replace(/_/g, " "),
      description: "",
      channel: t.channel,
      enabled: t.enabled,
      body: t.body,
    })),
    messageLogs: (logRes.data ?? []).map((l) => ({
      id: l.id,
      workspaceId: l.workspace_id,
      customerId: l.customer_id,
      channel: l.channel,
      triggerType: l.trigger_type,
      status: l.status,
      idempotencyKey: l.idempotency_key,
      preview: l.preview ?? "",
      sentAt: l.sent_at ?? l.created_at,
    })),
  };
}

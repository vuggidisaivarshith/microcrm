import type {
  Booking,
  CRMState,
  Customer,
  Expense,
  Invoice,
  MessageLog,
  MessageTemplate,
  Service,
  Workspace,
} from "../types";
import { getSupabaseBrowserClient } from "./client";

const MUTATIONS_KEY = "pocketdesk_pending_mutations_v1";
const DEAD_LETTER_KEY = "pocketdesk_dead_letter_v1";
const MAX_RETRIES = 3;

export type PendingMutation = (
  | { op: "upsert"; table: string; row: Record<string, unknown> }
  | { op: "delete"; table: string; id: string }
) & { attempts?: number; lastError?: string };

function readJsonList<T>(key: string): T[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T[]) : [];
  } catch {
    return [];
  }
}

function writeJsonList<T>(key: string, items: T[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // ignore quota
  }
}

export function getDeadLetterMutations(): PendingMutation[] {
  return readJsonList<PendingMutation>(DEAD_LETTER_KEY);
}

export function enqueueMutation(m: PendingMutation) {
  const q = readJsonList<PendingMutation>(MUTATIONS_KEY);
  q.push({ ...m, attempts: m.attempts ?? 0 });
  writeJsonList(MUTATIONS_KEY, q);
}

export async function runOrQueueMutation(m: PendingMutation): Promise<boolean> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return false;
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    enqueueMutation(m);
    return false;
  }

  try {
    if (m.op === "upsert") {
      const { error } = await supabase.from(m.table).upsert(m.row);
      if (error) throw error;
    } else {
      const { error } = await supabase.from(m.table).delete().eq("id", m.id);
      if (error) throw error;
    }
    return true;
  } catch (err) {
    enqueueMutation({
      ...m,
      attempts: (m.attempts ?? 0) + 1,
      lastError: err instanceof Error ? err.message : "Sync failed",
    });
    return false;
  }
}

export async function flushPendingMutations(): Promise<{
  flushed: number;
  remaining: number;
  deadLettered: number;
}> {
  const queue = readJsonList<PendingMutation>(MUTATIONS_KEY);
  if (queue.length === 0) return { flushed: 0, remaining: 0, deadLettered: 0 };

  const supabase = getSupabaseBrowserClient();
  if (!supabase) return { flushed: 0, remaining: queue.length, deadLettered: 0 };

  const remaining: PendingMutation[] = [];
  const deadLetter = readJsonList<PendingMutation>(DEAD_LETTER_KEY);
  let flushed = 0;
  let deadLettered = 0;

  for (const m of queue) {
    try {
      if (m.op === "upsert") {
        const { error } = await supabase.from(m.table).upsert(m.row);
        if (error) throw error;
      } else {
        const { error } = await supabase.from(m.table).delete().eq("id", m.id);
        if (error) throw error;
      }
      flushed += 1;
    } catch (err) {
      const nextAttempts = (m.attempts ?? 0) + 1;
      const failed: PendingMutation = {
        ...m,
        attempts: nextAttempts,
        lastError: err instanceof Error ? err.message : "Sync failed",
      };
      if (nextAttempts >= MAX_RETRIES) {
        deadLetter.push(failed);
        deadLettered += 1;
      } else {
        remaining.push(failed);
      }
    }
  }

  writeJsonList(MUTATIONS_KEY, remaining);
  if (deadLettered > 0) writeJsonList(DEAD_LETTER_KEY, deadLetter.slice(-50));
  return { flushed, remaining: remaining.length, deadLettered };
}

// --- Typed Write Helpers ---

export const syncWorkspace = (ws: Workspace) =>
  runOrQueueMutation({
    op: "upsert",
    table: "workspaces",
    row: {
      id: ws.id,
      name: ws.name,
      slug: ws.slug,
      business_type: ws.businessType,
      phone: ws.phone,
      currency: ws.currency,
      timezone: ws.timezone,
      upi_id: ws.upiId,
      google_review_url: ws.googleReviewUrl,
      quiet_hours_start: ws.quietHoursStart,
      quiet_hours_end: ws.quietHoursEnd,
      settings: {
        workingHours: ws.workingHours,
        businessGstin: ws.businessGstin,
        depositAmountCents: ws.depositAmountCents,
        staffMembers: ws.staffMembers,
        labels: ws.labels,
      },
    },
  });

export const syncCustomer = (c: Customer) =>
  runOrQueueMutation({
    op: "upsert",
    table: "customers",
    row: {
      id: c.id,
      workspace_id: c.workspaceId,
      name: c.name,
      phone: c.phone,
      status: c.status,
      tags: c.tags,
      notes: c.notes,
      opted_out: c.optedOut,
      last_visit_at: c.lastVisitAt,
    },
  });

export const deleteCustomerRemote = (id: string) =>
  runOrQueueMutation({ op: "delete", table: "customers", id });

export const syncService = (s: Service) =>
  runOrQueueMutation({
    op: "upsert",
    table: "services",
    row: {
      id: s.id,
      workspace_id: s.workspaceId,
      name: s.name,
      duration_min: s.durationMin,
      price_cents: s.priceCents,
      active: s.active,
    },
  });

export const deleteServiceRemote = (id: string) =>
  runOrQueueMutation({ op: "delete", table: "services", id });

export const syncBooking = (b: Booking) =>
  runOrQueueMutation({
    op: "upsert",
    table: "bookings",
    row: {
      id: b.id,
      workspace_id: b.workspaceId,
      customer_id: b.customerId,
      service_id: b.serviceId,
      staff_name: b.staffName ?? null,
      start_at: b.startAt,
      end_at: b.endAt,
      status: b.status,
      notes: b.notes,
      source: b.source,
      deposit_amount_cents: b.depositAmountCents ?? 0,
      deposit_status: b.depositStatus ?? "none",
      reschedule_token: b.rescheduleToken ?? null,
      recurrence_group_id: b.recurrenceGroupId ?? null,
    },
  });

export const syncInvoice = (i: Invoice) =>
  runOrQueueMutation({
    op: "upsert",
    table: "invoices",
    row: {
      id: i.id,
      workspace_id: i.workspaceId,
      customer_id: i.customerId,
      booking_id: i.bookingId,
      invoice_number: i.invoiceNumber,
      items: i.items,
      tax_rate_pct: i.taxRatePct ?? 0,
      customer_gstin: i.customerGstin ?? null,
      amount_cents: i.amountCents,
      status: i.status,
      due_date: i.dueDate,
      payment_url: i.paymentUrl ?? null,
      paid_at: i.paidAt,
    },
  });

export const deleteInvoiceRemote = (id: string) =>
  runOrQueueMutation({ op: "delete", table: "invoices", id });

export const syncExpense = (e: Expense) =>
  runOrQueueMutation({
    op: "upsert",
    table: "expenses",
    row: {
      id: e.id,
      workspace_id: e.workspaceId,
      category: e.category,
      description: e.description,
      amount_cents: e.amountCents,
      spent_on: e.spentOn,
    },
  });

export const deleteExpenseRemote = (id: string) =>
  runOrQueueMutation({ op: "delete", table: "expenses", id });

export const syncTemplate = (workspaceId: string, t: MessageTemplate) =>
  runOrQueueMutation({
    op: "upsert",
    table: "message_templates",
    row: {
      id: t.id,
      workspace_id: workspaceId,
      trigger_type: t.trigger,
      channel: t.channel,
      enabled: t.enabled,
      body: t.body,
    },
  });

export const syncMessageLog = (l: MessageLog) =>
  runOrQueueMutation({
    op: "upsert",
    table: "message_logs",
    row: {
      id: l.id,
      workspace_id: l.workspaceId,
      customer_id: l.customerId,
      channel: l.channel,
      trigger_type: l.triggerType,
      status: l.status,
      idempotency_key: l.idempotencyKey,
      preview: l.preview,
      sent_at: l.sentAt,
    },
  });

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

  const [wsRes, svcRes, custRes, bkRes, invRes, expRes, tplRes, logRes] = await Promise.all([
    supabase.from("workspaces").select("*").eq("id", wsId).single(),
    supabase.from("services").select("*").eq("workspace_id", wsId),
    supabase.from("customers").select("*").eq("workspace_id", wsId).order("created_at", { ascending: false }),
    supabase.from("bookings").select("*").eq("workspace_id", wsId).order("start_at", { ascending: true }),
    supabase.from("invoices").select("*").eq("workspace_id", wsId).order("created_at", { ascending: false }),
    supabase.from("expenses").select("*").eq("workspace_id", wsId).order("created_at", { ascending: false }),
    supabase.from("message_templates").select("*").eq("workspace_id", wsId),
    supabase.from("message_logs").select("*").eq("workspace_id", wsId).order("created_at", { ascending: false }).limit(100),
  ]);

  if (!wsRes.data) return null;
  const ws = wsRes.data;
  const settings = (ws.settings as Partial<Workspace> | null) ?? {};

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
      businessGstin: settings.businessGstin,
      depositAmountCents: settings.depositAmountCents,
      staffMembers: settings.staffMembers,
      labels: settings.labels,
      googleReviewUrl: ws.google_review_url || "",
      quietHoursStart: ws.quiet_hours_start || "21:00",
      quietHoursEnd: ws.quiet_hours_end || "08:00",
      workingHours: settings.workingHours || "09:00 - 20:00",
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
      staffName: b.staff_name ?? undefined,
      startAt: b.start_at,
      endAt: b.end_at,
      status: b.status,
      notes: b.notes ?? "",
      source: b.source ?? "owner",
      depositAmountCents: b.deposit_amount_cents ?? 0,
      depositStatus: b.deposit_status ?? "none",
      rescheduleToken: b.reschedule_token ?? undefined,
      recurrenceGroupId: b.recurrence_group_id ?? undefined,
      createdAt: b.created_at,
    })),
    invoices: (invRes.data ?? []).map((i) => ({
      id: i.id,
      workspaceId: i.workspace_id,
      customerId: i.customer_id,
      bookingId: i.booking_id,
      invoiceNumber: i.invoice_number,
      items: i.items ?? [],
      taxRatePct: Number(i.tax_rate_pct ?? 0),
      customerGstin: i.customer_gstin ?? undefined,
      amountCents: i.amount_cents,
      status: i.status,
      dueDate: i.due_date,
      paymentUrl: i.payment_url,
      createdAt: i.created_at,
      paidAt: i.paid_at,
    })),
    expenses: (expRes.data ?? []).map((e) => ({
      id: e.id,
      workspaceId: e.workspace_id,
      category: e.category,
      description: e.description,
      amountCents: e.amount_cents,
      spentOn: e.spent_on,
      createdAt: e.created_at,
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

"use client";

import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import type {
  Booking,
  BookingStatus,
  CRMState,
  Customer,
  CustomerStatus,
  DepositStatus,
  Expense,
  FollowUpItem,
  Invoice,
  InvoiceItem,
  InvoiceStatus,
  MessageChannel,
  MessageLog,
  MessageTemplate,
  RecurrenceCadence,
  Service,
  TemplateTrigger,
  Workspace,
  WorkspaceLabels,
} from "./types";
import { createSeedState } from "./seed";
import { VERTICAL_PRESETS } from "./verticals";
import {
  deleteCustomerRemote,
  deleteExpenseRemote,
  deleteInvoiceRemote,
  deleteServiceRemote,
  flushPendingMutations,
  loadWorkspaceFromSupabase,
  syncBooking,
  syncCustomer,
  syncExpense,
  syncInvoice,
  syncMessageLog,
  syncService,
  syncTemplate,
  syncWorkspace,
} from "./supabase/sync";
import {
  formatDateWithDay,
  formatMoney,
  formatShortDate,
  formatTime,
  generateRecurringDates,
  generateRescheduleToken,
  isSameDay,
  isWithinQuietHours,
  renderTemplate,
  slugify,
  toLocalDateInputValue,
} from "./format";

const STORAGE_KEY = "pocketdesk_crm_v1";

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

interface ToastState {
  message: string;
  undoLabel?: string;
  onUndo?: () => void;
}

interface CRMContextValue {
  state: CRMState;
  hydrated: boolean;
  dataSource: "local" | "supabase";
  toast: string | null;
  toastAction: { label: string; onClick: () => void } | null;
  notify: (msg: string, undo?: () => void) => void;
  quietHoursActive: boolean;
  followUps: FollowUpItem[];
  // Customers
  addCustomer: (input: {
    name: string;
    phone: string;
    status?: CustomerStatus;
    tags?: string[];
    notes?: string;
    optedOut?: boolean;
  }) => Customer;
  updateCustomer: (id: string, patch: Partial<Customer>) => void;
  deleteCustomer: (id: string) => void;
  // Services
  addService: (input: { name: string; durationMin: number; priceCents: number }) => Service;
  toggleService: (id: string) => void;
  deleteService: (id: string) => void;
  // Bookings
  addBooking: (input: {
    customerId: string;
    serviceId: string;
    startAt: string;
    staffName?: string;
    notes?: string;
    source?: "owner" | "public_link";
    depositAmountCents?: number;
    depositStatus?: DepositStatus;
    recurrence?: RecurrenceCadence;
  }) => Booking;
  updateBookingStatus: (id: string, status: BookingStatus) => void;
  updateBooking: (id: string, patch: Partial<Booking>) => void;
  rescheduleBooking: (id: string, startAt: string) => void;
  // Invoices
  addInvoice: (input: {
    customerId: string;
    bookingId?: string | null;
    items: InvoiceItem[];
    taxRatePct?: number;
    customerGstin?: string;
    dueDate: string;
    status?: InvoiceStatus;
  }) => Invoice;
  updateInvoice: (id: string, patch: Partial<Invoice>) => void;
  updateInvoiceStatus: (id: string, status: InvoiceStatus) => void;
  deleteInvoice: (id: string) => void;
  // Expenses
  addExpense: (input: {
    category: Expense["category"];
    description: string;
    amountCents: number;
    spentOn: string;
  }) => Expense;
  deleteExpense: (id: string) => void;
  // Templates & Messages
  updateTemplate: (id: string, patch: Partial<MessageTemplate>) => void;
  logMessage: (input: {
    customerId: string;
    channel: MessageChannel;
    triggerType: TemplateTrigger | "manual";
    status: "sent" | "skipped" | "failed";
    idempotencyKey: string;
    preview: string;
  }) => void;
  // Workspace
  updateWorkspace: (patch: Partial<Workspace>) => void;
  applyVerticalPreset: (input: {
    businessType: Workspace["businessType"];
    businessName: string;
    phone: string;
    currency: Workspace["currency"];
    workingHours: string;
    labels?: WorkspaceLabels;
  }) => void;
  resetSampleData: () => void;
  clearAllData: () => void;
  // Helpers
  getCustomer: (id: string) => Customer | undefined;
  getService: (id: string) => Service | undefined;
  getOrigin: () => string;
}

const CRMContext = createContext<CRMContextValue | null>(null);

const EMPTY_STATE: CRMState = {
  workspace: {
    id: "ws-glow-studio",
    name: "Glow Studio Salon",
    slug: "glow-studio",
    businessType: "salon",
    phone: "",
    currency: "INR",
    timezone: "Asia/Kolkata",
    upiId: "",
    googleReviewUrl: "",
    quietHoursStart: "21:00",
    quietHoursEnd: "08:00",
    workingHours: "09:30 - 20:30",
  },
  services: [],
  customers: [],
  bookings: [],
  invoices: [],
  expenses: [],
  templates: [],
  messageLogs: [],
};

export function CRMProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<CRMState>(EMPTY_STATE);
  const [hydrated, setHydrated] = useState(false);
  const [dataSource, setDataSource] = useState<"local" | "supabase">("local");
  const [toastState, setToastState] = useState<ToastState | null>(null);
  const toastTimerRef = React.useRef<number | null>(null);

  // Hydrate from Supabase (if signed in) or localStorage (or seed sample data) on client mount
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const remote = await loadWorkspaceFromSupabase();
        if (!cancelled && remote) {
          setState(remote);
          setDataSource("supabase");
          setHydrated(true);
          return;
        }
      } catch {
        // Fall through cleanly to localStorage demo mode
      }

      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as CRMState;
          if (parsed && parsed.workspace && Array.isArray(parsed.customers)) {
            if (!cancelled) setState(parsed);
          } else if (!cancelled) {
            setState(createSeedState());
          }
        } else if (!cancelled) {
          setState(createSeedState());
        }
      } catch {
        if (!cancelled) setState(createSeedState());
      } finally {
        if (!cancelled) setHydrated(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Persist to localStorage after hydration
  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }, [state, hydrated]);

  // Listen to storage updates from other tabs (e.g., public booking link open in another tab)
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        try {
          setState(JSON.parse(e.newValue) as CRMState);
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // Flush queued offline mutations whenever connectivity returns
  useEffect(() => {
    const onOnline = async () => {
      if (dataSource !== "supabase") return;
      const res = await flushPendingMutations();
      if (res.flushed > 0) notify(`Synced ${res.flushed} offline change(s)`);
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [dataSource]);

  const notify = (msg: string, undo?: () => void) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToastState({
      message: msg,
      undoLabel: undo ? "Undo" : undefined,
      onUndo: undo,
    });
    toastTimerRef.current = window.setTimeout(
      () => setToastState(null),
      undo ? 5000 : 2800
    );
  };

  const getOrigin = () =>
    typeof window !== "undefined" ? window.location.origin : "https://pocketdesk.app";

  const addCustomer: CRMContextValue["addCustomer"] = (input) => {
    const customer: Customer = {
      id: uid("cust"),
      workspaceId: state.workspace.id,
      name: input.name.trim(),
      phone: input.phone.trim(),
      status: input.status ?? "lead",
      tags: input.tags ?? [],
      notes: input.notes?.trim() ?? "",
      optedOut: input.optedOut ?? false,
      lastVisitAt: null,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({ ...prev, customers: [customer, ...prev.customers] }));
    if (dataSource === "supabase") void syncCustomer(customer);
    return customer;
  };

  const updateCustomer: CRMContextValue["updateCustomer"] = (id, patch) => {
    setState((prev) => {
      const updated = prev.customers.map((c) => (c.id === id ? { ...c, ...patch } : c));
      const target = updated.find((c) => c.id === id);
      if (dataSource === "supabase" && target) void syncCustomer(target);
      return { ...prev, customers: updated };
    });
  };

  const updateBooking: CRMContextValue["updateBooking"] = (id, patch) => {
    setState((prev) => {
      const bookings = prev.bookings.map((b) => (b.id === id ? { ...b, ...patch } : b));
      const target = bookings.find((b) => b.id === id);
      if (dataSource === "supabase" && target) void syncBooking(target);
      return { ...prev, bookings };
    });
  };

  const deleteCustomer: CRMContextValue["deleteCustomer"] = (id) => {
    const snapshot = state;
    setState((prev) => ({
      ...prev,
      customers: prev.customers.filter((c) => c.id !== id),
      bookings: prev.bookings.filter((b) => b.customerId !== id),
      invoices: prev.invoices.filter((inv) => inv.customerId !== id),
    }));
    if (dataSource === "supabase") void deleteCustomerRemote(id);
    const target = snapshot.customers.find((c) => c.id === id);
    notify(`Deleted ${target?.name ?? "customer"}`, () => {
      setState(snapshot);
      notify("Customer restored");
    });
  };

  const addService: CRMContextValue["addService"] = (input) => {
    const service: Service = {
      id: uid("svc"),
      workspaceId: state.workspace.id,
      name: input.name.trim(),
      durationMin: input.durationMin,
      priceCents: input.priceCents,
      active: true,
    };
    setState((prev) => ({ ...prev, services: [...prev.services, service] }));
    if (dataSource === "supabase") void syncService(service);
    return service;
  };

  const toggleService: CRMContextValue["toggleService"] = (id) => {
    setState((prev) => {
      const services = prev.services.map((s) => (s.id === id ? { ...s, active: !s.active } : s));
      const target = services.find((s) => s.id === id);
      if (dataSource === "supabase" && target) void syncService(target);
      return { ...prev, services };
    });
  };

  const deleteService: CRMContextValue["deleteService"] = (id) => {
    setState((prev) => ({
      ...prev,
      services: prev.services.filter((s) => s.id !== id),
    }));
    if (dataSource === "supabase") void deleteServiceRemote(id);
  };

  const addBooking: CRMContextValue["addBooking"] = (input) => {
    const service = state.services.find((s) => s.id === input.serviceId);
    const dates = generateRecurringDates(input.startAt, input.recurrence ?? "none");
    const groupId = dates.length > 1 ? uid("rec") : undefined;

    const created: Booking[] = dates.map((iso) => {
      const start = new Date(iso);
      const end = new Date(start.getTime() + (service?.durationMin ?? 30) * 60000);
      return {
        id: uid("bk"),
        workspaceId: state.workspace.id,
        customerId: input.customerId,
        serviceId: state.services.some((s) => s.id === input.serviceId)
          ? input.serviceId
          : state.services[0]?.id ?? input.serviceId,
        staffName: input.staffName?.trim() || undefined,
        startAt: start.toISOString(),
        endAt: end.toISOString(),
        status: "confirmed",
        notes: input.notes?.trim() ?? "",
        source: input.source ?? "owner",
        depositAmountCents: input.depositAmountCents ?? 0,
        depositStatus: input.depositStatus ?? "none",
        rescheduleToken: generateRescheduleToken(),
        recurrenceGroupId: groupId,
        createdAt: new Date().toISOString(),
      };
    });

    setState((prev) => ({
      ...prev,
      bookings: [...prev.bookings, ...created].sort(
        (a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime()
      ),
      customers: prev.customers.map((c) =>
        c.id === input.customerId && c.status === "lead" ? { ...c, status: "booked" } : c
      ),
    }));
    if (dataSource === "supabase") {
      created.forEach((bk) => void syncBooking(bk));
    }
    return created[0];
  };

  const updateBookingStatus: CRMContextValue["updateBookingStatus"] = (id, status) => {
    setState((prev) => {
      const target = prev.bookings.find((b) => b.id === id);
      return {
        ...prev,
        bookings: prev.bookings.map((b) => (b.id === id ? { ...b, status } : b)),
        customers:
          status === "completed" && target
            ? prev.customers.map((c) =>
                c.id === target.customerId
                  ? {
                      ...c,
                      status: c.lastVisitAt ? "repeat" : "done",
                      lastVisitAt: new Date().toISOString(),
                    }
                  : c
              )
            : prev.customers,
      };
    });
  };

  const rescheduleBooking: CRMContextValue["rescheduleBooking"] = (id, startAt) => {
    setState((prev) => ({
      ...prev,
      bookings: prev.bookings
        .map((b) => {
          if (b.id !== id) return b;
          const durMs = new Date(b.endAt).getTime() - new Date(b.startAt).getTime();
          const start = new Date(startAt);
          return {
            ...b,
            startAt: start.toISOString(),
            endAt: new Date(start.getTime() + durMs).toISOString(),
            status: "confirmed" as BookingStatus,
          };
        })
        .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime()),
    }));
  };

  const addInvoice: CRMContextValue["addInvoice"] = (input) => {
    const subtotalCents = input.items.reduce(
      (sum, item) => sum + item.qty * item.unitPriceCents,
      0
    );
    const taxRatePct = input.taxRatePct ?? 0;
    const taxCents = Math.round(subtotalCents * (taxRatePct / 100));
    const amountCents = subtotalCents + taxCents;
    const year = new Date().getFullYear();
    const maxNum = state.invoices.reduce((max, inv) => {
      const m = inv.invoiceNumber.match(/(\d+)$/);
      return m ? Math.max(max, Number(m[1])) : max;
    }, 0);
    const seq = String(maxNum + 1).padStart(4, "0");
    const todayStr = toLocalDateInputValue();
    const initialStatus: InvoiceStatus =
      input.status ?? (input.dueDate < todayStr ? "overdue" : "sent");

    const invoice: Invoice = {
      id: uid("inv"),
      workspaceId: state.workspace.id,
      customerId: input.customerId,
      bookingId: input.bookingId ?? null,
      invoiceNumber: `INV-${year}-${seq}`,
      items: input.items,
      taxRatePct,
      customerGstin: input.customerGstin?.trim() || undefined,
      amountCents,
      status: initialStatus,
      dueDate: input.dueDate,
      paymentUrl: null,
      createdAt: new Date().toISOString(),
      paidAt: initialStatus === "paid" ? new Date().toISOString() : null,
    };
    setState((prev) => ({ ...prev, invoices: [invoice, ...prev.invoices] }));
    if (dataSource === "supabase") void syncInvoice(invoice);
    return invoice;
  };

  const updateInvoice: CRMContextValue["updateInvoice"] = (id, patch) => {
    setState((prev) => {
      const updated = prev.invoices.map((inv) => (inv.id === id ? { ...inv, ...patch } : inv));
      const target = updated.find((i) => i.id === id);
      if (dataSource === "supabase" && target) void syncInvoice(target);
      return { ...prev, invoices: updated };
    });
  };

  const updateInvoiceStatus: CRMContextValue["updateInvoiceStatus"] = (id, status) => {
    setState((prev) => ({
      ...prev,
      invoices: prev.invoices.map((inv) =>
        inv.id === id
          ? {
              ...inv,
              status,
              paidAt: status === "paid" ? new Date().toISOString() : inv.paidAt,
            }
          : inv
      ),
    }));
  };

  const deleteInvoice: CRMContextValue["deleteInvoice"] = (id) => {
    const snapshot = state.invoices;
    const target = snapshot.find((i) => i.id === id);
    setState((prev) => ({
      ...prev,
      invoices: prev.invoices.filter((inv) => inv.id !== id),
    }));
    if (dataSource === "supabase") void deleteInvoiceRemote(id);
    notify(`Deleted ${target?.invoiceNumber ?? "invoice"}`, () => {
      setState((prev) => ({ ...prev, invoices: snapshot }));
      notify("Invoice restored");
    });
  };

  const addExpense: CRMContextValue["addExpense"] = (input) => {
    const expense: Expense = {
      id: uid("exp"),
      workspaceId: state.workspace.id,
      category: input.category,
      description: input.description.trim(),
      amountCents: input.amountCents,
      spentOn: input.spentOn,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({ ...prev, expenses: [expense, ...(prev.expenses ?? [])] }));
    if (dataSource === "supabase") void syncExpense(expense);
    return expense;
  };

  const deleteExpense: CRMContextValue["deleteExpense"] = (id) => {
    const snapshot = state.expenses ?? [];
    setState((prev) => ({
      ...prev,
      expenses: (prev.expenses ?? []).filter((e) => e.id !== id),
    }));
    if (dataSource === "supabase") void deleteExpenseRemote(id);
    notify("Expense deleted", () => {
      setState((prev) => ({ ...prev, expenses: snapshot }));
      notify("Expense restored");
    });
  };

  const updateTemplate: CRMContextValue["updateTemplate"] = (id, patch) => {
    setState((prev) => {
      const updated = prev.templates.map((t) => (t.id === id ? { ...t, ...patch } : t));
      const target = updated.find((t) => t.id === id);
      if (dataSource === "supabase" && target) void syncTemplate(prev.workspace.id, target);
      return { ...prev, templates: updated };
    });
  };

  const logMessage: CRMContextValue["logMessage"] = (input) => {
    const entry: MessageLog = {
      id: uid("log"),
      workspaceId: state.workspace.id,
      customerId: input.customerId,
      channel: input.channel,
      triggerType: input.triggerType,
      status: input.status,
      idempotencyKey: input.idempotencyKey,
      preview: input.preview.slice(0, 120),
      sentAt: new Date().toISOString(),
    };
    setState((prev) => ({ ...prev, messageLogs: [entry, ...prev.messageLogs] }));
    if (dataSource === "supabase") void syncMessageLog(entry);
  };

  const updateWorkspace: CRMContextValue["updateWorkspace"] = (patch) => {
    setState((prev) => {
      const ws = { ...prev.workspace, ...patch };
      if (dataSource === "supabase") void syncWorkspace(ws);
      return { ...prev, workspace: ws };
    });
  };

  const applyVerticalPreset: CRMContextValue["applyVerticalPreset"] = (input) => {
    const preset = VERTICAL_PRESETS.find((v) => v.id === input.businessType) ?? VERTICAL_PRESETS[0];
    setState((prev) => {
      const nextWs: Workspace = {
        ...prev.workspace,
        name: input.businessName.trim() || preset.sampleName,
        slug: slugify(input.businessName.trim() || preset.sampleName),
        businessType: input.businessType,
        phone: input.phone.trim() || prev.workspace.phone,
        currency: input.currency,
        workingHours: input.workingHours.trim() || preset.defaultHours,
        labels: input.labels ?? preset.labels,
      };
      if (dataSource === "supabase") void syncWorkspace(nextWs);
      return {
        ...prev,
        workspace: nextWs,
        services: preset.services.map((s) => {
          const svc = { ...s, id: uid("svc"), workspaceId: prev.workspace.id };
          if (dataSource === "supabase") void syncService(svc);
          return svc;
        }),
        templates: prev.templates.map((t) => {
          const match = preset.templates.find((pt) => pt.trigger === t.trigger);
          return match ? { ...t, body: match.body } : t;
        }),
      };
    });
    notify(`Loaded ${preset.label} preset!`);
  };

  const resetSampleData = () => {
    const fresh = createSeedState();
    setState(fresh);
    notify("Sample data restored");
  };

  const clearAllData = () => {
    setState((prev) => ({
      ...prev,
      customers: [],
      bookings: [],
      invoices: [],
      messageLogs: [],
    }));
    notify("Cleared customers, bookings & invoices");
  };

  const getCustomer = (id: string) => state.customers.find((c) => c.id === id);
  const getService = (id: string) => state.services.find((s) => s.id === id);

  const quietHoursActive = hydrated
    ? isWithinQuietHours(
        state.workspace.quietHoursStart,
        state.workspace.quietHoursEnd,
        new Date(),
        state.workspace.timezone
      )
    : false;

  // Compute live Follow-Ups Due Today from bookings, invoices, and inactive repeat clients
  const followUps = useMemo<FollowUpItem[]>(() => {
    if (!hydrated) return [];
    const list: FollowUpItem[] = [];
    const now = new Date();
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const todayStr = toLocalDateInputValue(now);
    const sentKeys = new Set(
      state.messageLogs.filter((l) => l.status === "sent").map((l) => l.idempotencyKey)
    );
    const origin = getOrigin();
    const tplMap = new Map(state.templates.map((t) => [t.trigger, t]));

    // 1. Overdue & Due-Today Invoices
    const invTpl = tplMap.get("invoice_due");
    if (invTpl?.enabled) {
      for (const inv of state.invoices) {
        if (inv.status === "paid" || inv.status === "draft") continue;
        if (inv.dueDate <= todayStr) {
          const customer = state.customers.find((c) => c.id === inv.customerId);
          if (!customer) continue;
          const key = `inv-due-${inv.id}-${todayStr}`;
          const isOverdue = inv.dueDate < todayStr || inv.status === "overdue";
          list.push({
            id: key,
            customerId: customer.id,
            customerName: customer.name,
            customerPhone: customer.phone,
            trigger: "invoice_due",
            triggerLabel: isOverdue ? "Overdue Invoice" : "Invoice Due Today",
            priority: isOverdue ? "high" : "medium",
            reason: `${inv.invoiceNumber} · ${formatMoney(inv.amountCents, state.workspace.currency)} · Due ${formatShortDate(inv.dueDate)}`,
            message: renderTemplate(invTpl.body, {
              name: customer.name.split(" ")[0],
              business: state.workspace.name,
              invoice: inv.invoiceNumber,
              amount: formatMoney(inv.amountCents, state.workspace.currency),
              dueDate: formatShortDate(inv.dueDate),
              link: `${origin}/invoice/${inv.id}`,
            }),
            optedOut: customer.optedOut,
            alreadySent: sentKeys.has(key),
            invoiceId: inv.id,
          });
        }
      }
    }

    // 2. Upcoming Bookings (Today or Tomorrow)
    const remTpl = tplMap.get("reminder_24h");
    if (remTpl?.enabled) {
      for (const bk of state.bookings) {
        if (bk.status !== "confirmed") continue;
        const start = new Date(bk.startAt);
        if (isSameDay(start, now) || isSameDay(start, tomorrow)) {
          const customer = state.customers.find((c) => c.id === bk.customerId);
          const service = state.services.find((s) => s.id === bk.serviceId);
          if (!customer) continue;
          const key = `rem-24h-${bk.id}`;
          list.push({
            id: key,
            customerId: customer.id,
            customerName: customer.name,
            customerPhone: customer.phone,
            trigger: "reminder_24h",
            triggerLabel: isSameDay(start, now) ? "Today's Reminder" : "24h Reminder",
            priority: isSameDay(start, now) ? "high" : "medium",
            reason: `${service?.name ?? "Appointment"} · ${formatDateWithDay(bk.startAt)}, ${formatTime(bk.startAt)}`,
            message: renderTemplate(remTpl.body, {
              name: customer.name.split(" ")[0],
              business: state.workspace.name,
              service: service?.name ?? "appointment",
              date: isSameDay(start, now) ? "today" : formatDateWithDay(bk.startAt),
              time: formatTime(bk.startAt),
            }),
            optedOut: customer.optedOut,
            alreadySent: sentKeys.has(key),
            bookingId: bk.id,
          });
        }
      }
    }

    // 3. Post-Visit Review Requests (Completed today)
    const revTpl = tplMap.get("post_visit_review");
    if (revTpl?.enabled) {
      for (const bk of state.bookings) {
        if (bk.status !== "completed") continue;
        const start = new Date(bk.startAt);
        if (isSameDay(start, now)) {
          const customer = state.customers.find((c) => c.id === bk.customerId);
          const service = state.services.find((s) => s.id === bk.serviceId);
          if (!customer) continue;
          const key = `review-${bk.id}`;
          list.push({
            id: key,
            customerId: customer.id,
            customerName: customer.name,
            customerPhone: customer.phone,
            trigger: "post_visit_review",
            triggerLabel: "Review Request",
            priority: "low",
            reason: `Completed ${service?.name ?? "visit"} at ${formatTime(bk.startAt)}`,
            message: renderTemplate(revTpl.body, {
              name: customer.name.split(" ")[0],
              business: state.workspace.name,
              service: service?.name ?? "visit",
              link: state.workspace.googleReviewUrl || `${origin}/book/${state.workspace.slug}`,
            }),
            optedOut: customer.optedOut,
            alreadySent: sentKeys.has(key),
            bookingId: bk.id,
          });
        }
      }
    }

    // 4. No-Show Recovery Nudges
    const noShowTpl = tplMap.get("no_show_recovery");
    if (noShowTpl?.enabled) {
      for (const bk of state.bookings) {
        if (bk.status !== "no_show") continue;
        const customer = state.customers.find((c) => c.id === bk.customerId);
        const service = state.services.find((s) => s.id === bk.serviceId);
        if (!customer) continue;
        const key = `noshow-${bk.id}`;
        list.push({
          id: key,
          customerId: customer.id,
          customerName: customer.name,
          customerPhone: customer.phone,
          trigger: "no_show_recovery",
          triggerLabel: "No-Show Recovery",
          priority: "high",
          reason: `Missed ${service?.name ?? "appointment"} · ${formatShortDate(bk.startAt)}`,
          message: renderTemplate(noShowTpl.body, {
            name: customer.name.split(" ")[0],
            business: state.workspace.name,
            service: service?.name ?? "appointment",
            link: `${origin}/book/${state.workspace.slug}`,
          }),
          optedOut: customer.optedOut,
          alreadySent: sentKeys.has(key),
          bookingId: bk.id,
        });
      }
    }

    // 5. 30-Day Win-Back Nudges
    const winTpl = tplMap.get("win_back_30d");
    if (winTpl?.enabled) {
      const thirtyDaysMs = 30 * 24 * 3600 * 1000;
      for (const cust of state.customers) {
        if (!cust.lastVisitAt) continue;
        const diff = now.getTime() - new Date(cust.lastVisitAt).getTime();
        if (diff >= thirtyDaysMs) {
          const daysAgo = Math.floor(diff / (24 * 3600 * 1000));
          const hasUpcoming = state.bookings.some(
            (b) => b.customerId === cust.id && b.status === "confirmed"
          );
          if (hasUpcoming) continue;
          const key = `winback-${cust.id}-${todayStr.slice(0, 7)}`;
          list.push({
            id: key,
            customerId: cust.id,
            customerName: cust.name,
            customerPhone: cust.phone,
            trigger: "win_back_30d",
            triggerLabel: "Win-Back Nudge",
            priority: "low",
            reason: `Last visited ${daysAgo} days ago`,
            message: renderTemplate(winTpl.body, {
              name: cust.name.split(" ")[0],
              business: state.workspace.name,
              link: `${origin}/book/${state.workspace.slug}`,
            }),
            optedOut: cust.optedOut,
            alreadySent: sentKeys.has(key),
          });
        }
      }
    }

    const order = { high: 0, medium: 1, low: 2 };
    return list.sort((a, b) => {
      if (a.alreadySent !== b.alreadySent) return a.alreadySent ? 1 : -1;
      if (a.optedOut !== b.optedOut) return a.optedOut ? 1 : -1;
      return order[a.priority] - order[b.priority];
    });
  }, [state, hydrated]);

  return (
    <CRMContext.Provider
      value={{
        state,
        hydrated,
        dataSource,
        toast: toastState?.message ?? null,
        toastAction:
          toastState?.onUndo && toastState?.undoLabel
            ? {
                label: toastState.undoLabel,
                onClick: () => {
                  const fn = toastState.onUndo;
                  if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
                  setToastState(null);
                  fn?.();
                },
              }
            : null,
        notify,
        quietHoursActive,
        followUps,
        addCustomer,
        updateCustomer,
        deleteCustomer,
        addService,
        toggleService,
        deleteService,
        addBooking,
        updateBookingStatus,
        updateBooking,
        rescheduleBooking,
        addInvoice,
        updateInvoice,
        updateInvoiceStatus,
        deleteInvoice,
        addExpense,
        deleteExpense,
        updateTemplate,
        logMessage,
        updateWorkspace,
        applyVerticalPreset,
        resetSampleData,
        clearAllData,
        getCustomer,
        getService,
        getOrigin,
      }}
    >
      {children}
    </CRMContext.Provider>
  );
}

export function useCRM() {
  const ctx = useContext(CRMContext);
  if (!ctx) throw new Error("useCRM must be used within CRMProvider");
  return ctx;
}

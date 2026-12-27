"use client";

import React from "react";
import {
  CalendarClock,
  CheckCircle2,
  MessageCircle,
  Moon,
  AlertCircle,
  ArrowRight,
  Clock,
  ReceiptText,
  Star,
} from "lucide-react";
import { useCRM } from "@/lib/store";
import {
  buildSmsUrl,
  buildWhatsAppUrl,
  formatMoney,
  formatTime,
  isSameDay,
  toLocalDateInputValue,
} from "@/lib/format";
import type { FollowUpItem } from "@/lib/types";

interface TodayViewProps {
  onNavigate: (tab: "today" | "bookings" | "customers" | "invoices" | "automations") => void;
}

export function TodayView({ onNavigate }: TodayViewProps) {
  const {
    state,
    followUps,
    quietHoursActive,
    logMessage,
    updateBookingStatus,
    updateInvoiceStatus,
    getCustomer,
    getService,
    notify,
  } = useCRM();

  const now = new Date();
  const todayStr = toLocalDateInputValue(now);
  const todayBookings = state.bookings.filter(
    (b) => isSameDay(new Date(b.startAt), now) && b.status !== "cancelled"
  );
  const pendingFollowUps = followUps.filter((f) => !f.alreadySent && !f.optedOut);
  const overdueInvoices = state.invoices.filter(
    (inv) => inv.status === "overdue" || (inv.status === "sent" && inv.dueDate < todayStr)
  );
  const overdueTotal = overdueInvoices.reduce((sum, i) => sum + i.amountCents, 0);

  // End-of-Day Summary Metrics
  const tomorrowDate = new Date(now);
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const todayRevenue = state.invoices
    .filter((i) => i.status === "paid" && i.paidAt && isSameDay(new Date(i.paidAt), now))
    .reduce((sum, i) => sum + i.amountCents, 0);
  const todayExpenses = (state.expenses ?? [])
    .filter((e) => e.spentOn === todayStr)
    .reduce((sum, e) => sum + e.amountCents, 0);
  const todayNoShows = state.bookings.filter(
    (b) => isSameDay(new Date(b.startAt), now) && b.status === "no_show"
  ).length;
  const pendingDeposits = state.bookings.filter(
    (b) => b.status === "confirmed" && b.depositStatus === "pending"
  ).length;
  const tomorrowFirstBooking = state.bookings
    .filter((b) => isSameDay(new Date(b.startAt), tomorrowDate) && b.status === "confirmed")
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime())[0];

  const handleSendEodSummary = () => {
    const first = tomorrowFirstBooking
      ? `${formatTime(tomorrowFirstBooking.startAt)} (${getCustomer(tomorrowFirstBooking.customerId)?.name ?? "Client"})`
      : "None scheduled";
    const summaryText =
      `📊 ${state.workspace.name} — End of Day (${todayStr})\n` +
      `• Revenue collected: ${formatMoney(todayRevenue, state.workspace.currency)}\n` +
      `• Expenses today: ${formatMoney(todayExpenses, state.workspace.currency)}\n` +
      `• No-shows: ${todayNoShows}\n` +
      `• Pending deposits: ${pendingDeposits}\n` +
      `• Tomorrow's first booking: ${first}`;
    if (state.workspace.phone) {
      window.open(buildWhatsAppUrl(state.workspace.phone, summaryText), "_blank", "noopener,noreferrer");
    } else {
      navigator.clipboard?.writeText(summaryText).catch(() => {});
    }
    notify("End-of-day summary ready!");
  };

  const handleSendWhatsApp = async (item: FollowUpItem) => {
    const template = state.templates.find((t) => t.trigger === item.trigger);
    const channel = template?.channel ?? "whatsapp";

    if (channel === "sms") {
      window.open(buildSmsUrl(item.customerPhone, item.message), "_self");
      logMessage({
        customerId: item.customerId,
        channel: "sms",
        triggerType: item.trigger,
        status: "sent",
        idempotencyKey: item.id,
        preview: item.message,
      });
      notify(`SMS opened for ${item.customerName.split(" ")[0]}`);
      return;
    }

    try {
      const res = await fetch("/api/whatsapp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: item.customerPhone,
          message: item.message,
          idempotencyKey: item.id,
        }),
      });
      const data = (await res.json()) as { mode?: string; waUrl?: string };
      if (data.mode === "cloud_api" && res.ok) {
        logMessage({
          customerId: item.customerId,
          channel: "whatsapp",
          triggerType: item.trigger,
          status: "sent",
          idempotencyKey: item.id,
          preview: item.message,
        });
        notify(`Sent via WhatsApp API to ${item.customerName.split(" ")[0]}`);
        return;
      }
    } catch {
      // Fallback seamlessly to wa.me deep link
    }

    const url = buildWhatsAppUrl(item.customerPhone, item.message);
    window.open(url, "_blank", "noopener,noreferrer");
    logMessage({
      customerId: item.customerId,
      channel: "whatsapp",
      triggerType: item.trigger,
      status: "sent",
      idempotencyKey: item.id,
      preview: item.message,
    });
    notify(`WhatsApp opened for ${item.customerName.split(" ")[0]}`);
  };

  const handleMarkSent = (item: FollowUpItem) => {
    logMessage({
      customerId: item.customerId,
      channel: "whatsapp",
      triggerType: item.trigger,
      status: "sent",
      idempotencyKey: item.id,
      preview: item.message,
    });
    notify("Marked as sent");
  };

  const greeting = (() => {
    const h = now.getHours();
    if (h < 12) return "Good morning";
    if (h < 17) return "Good afternoon";
    return "Good evening";
  })();

  const todayDateLabel = now.toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  return (
    <div className="space-y-6">
      {/* Greeting */}
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-teal-700">
            {todayDateLabel}
          </p>
          <h1 className="text-2xl font-bold text-gray-900 mt-0.5">{greeting}</h1>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {state.workspace.googleReviewUrl && (
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(state.workspace.googleReviewUrl);
                  notify("Google Review link copied!");
                } catch {
                  notify(state.workspace.googleReviewUrl);
                }
              }}
              className="text-xs font-medium text-amber-800 hover:bg-amber-100 flex items-center gap-1 bg-amber-50 border border-amber-200 px-2.5 py-1.5 rounded-full"
              title="Copy Google Review link"
            >
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
              <span className="hidden sm:inline">Review Link</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate("automations")}
            className="text-xs font-medium text-gray-600 hover:text-teal-700 flex items-center gap-1 bg-white border border-gray-200 px-3 py-1.5 rounded-full shadow-xs"
          >
            <span>Templates</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Quiet Hours Banner */}
      {quietHoursActive && (
        <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-indigo-50 border border-indigo-100 text-indigo-900">
          <Moon className="w-5 h-5 shrink-0 text-indigo-600" />
          <div className="text-xs">
            <span className="font-semibold">Quiet hours active</span> ({state.workspace.quietHoursStart}–{state.workspace.quietHoursEnd}). Automated sends are paused until morning.
          </div>
        </div>
      )}

      {/* 3-Card Summary Strip */}
      <div className="grid grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => onNavigate("bookings")}
          className="bg-white rounded-2xl p-3.5 border border-gray-200/80 shadow-xs text-left hover:border-teal-300 transition"
        >
          <div className="text-xs text-gray-500 font-medium">Today</div>
          <div className="text-2xl font-bold text-gray-900 mt-1">{todayBookings.length}</div>
          <div className="text-[11px] text-teal-700 font-medium mt-0.5">bookings</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("automations")}
          className="bg-white rounded-2xl p-3.5 border border-gray-200/80 shadow-xs text-left hover:border-teal-300 transition"
        >
          <div className="text-xs text-gray-500 font-medium">Follow-ups</div>
          <div className="text-2xl font-bold text-gray-900 mt-1">{pendingFollowUps.length}</div>
          <div className="text-[11px] text-emerald-700 font-medium mt-0.5">due now</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("invoices")}
          className="bg-white rounded-2xl p-3.5 border border-gray-200/80 shadow-xs text-left hover:border-rose-300 transition"
        >
          <div className="text-xs text-gray-500 font-medium">Overdue</div>
          <div className="text-lg sm:text-2xl font-bold text-rose-600 mt-1 truncate">
            {formatMoney(overdueTotal, state.workspace.currency)}
          </div>
          <div className="text-[11px] text-rose-600 font-medium mt-0.5">
            {overdueInvoices.length} unpaid
          </div>
        </button>
      </div>

      {/* Section 1: Follow-ups Due Today */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2">
            <MessageCircle className="w-4 h-4 text-[#16a34a]" />
            Follow-ups Due
          </h2>
          <span className="text-xs text-gray-500">1-tap WhatsApp</span>
        </div>

        {followUps.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-6 text-center">
            <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
            <p className="text-sm font-medium text-gray-900">You&apos;re all caught up!</p>
            <p className="text-xs text-gray-500 mt-1">
              Upcoming reminders, review requests, and overdue nudges will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {followUps.map((item) => (
              <div
                key={item.id}
                className={`bg-white rounded-2xl border p-4 shadow-xs transition ${
                  item.alreadySent
                    ? "border-gray-100 opacity-65"
                    : item.optedOut
                    ? "border-gray-200 bg-gray-50"
                    : item.priority === "high"
                    ? "border-rose-200"
                    : "border-gray-200"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm text-gray-900 truncate">
                        {item.customerName}
                      </span>
                      <span
                        className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full ${
                          item.priority === "high"
                            ? "bg-rose-50 text-rose-700"
                            : item.priority === "medium"
                            ? "bg-amber-50 text-amber-700"
                            : "bg-sky-50 text-sky-700"
                        }`}
                      >
                        {item.triggerLabel}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 mt-0.5">{item.reason}</p>
                  </div>
                  {item.alreadySent && (
                    <span className="text-[11px] font-medium text-emerald-700 flex items-center gap-1 shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Sent
                    </span>
                  )}
                </div>

                {item.optedOut ? (
                  <p className="text-xs text-gray-500 italic mt-2 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5" /> Customer opted out of reminders
                  </p>
                ) : (
                  <>
                    <p className="text-xs text-gray-700 bg-gray-50 rounded-xl p-2.5 mt-2.5 leading-relaxed">
                      &ldquo;{item.message}&rdquo;
                    </p>
                    <div className="flex items-center gap-2 mt-3">
                      <button
                        type="button"
                        onClick={() => handleSendWhatsApp(item)}
                        className="flex-1 h-10 rounded-xl bg-[#25D366] hover:bg-[#1fb858] text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition"
                      >
                        <MessageCircle className="w-4 h-4" />
                        {item.alreadySent ? "Send Again" : "Send on WhatsApp"}
                      </button>
                      {!item.alreadySent && (
                        <button
                          type="button"
                          onClick={() => handleMarkSent(item)}
                          className="h-10 px-3.5 rounded-xl border border-gray-200 hover:bg-gray-50 text-gray-700 text-xs font-medium transition"
                        >
                          Mark Sent
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Section 2: Today's Schedule */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-teal-700" />
            Today&apos;s Bookings
          </h2>
          <button
            type="button"
            onClick={() => onNavigate("bookings")}
            className="text-xs font-medium text-teal-700 hover:underline"
          >
            View all
          </button>
        </div>

        {todayBookings.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-5 text-center text-xs text-gray-500">
            No bookings scheduled for today. Tap <span className="font-semibold">+</span> to add one.
          </div>
        ) : (
          <div className="space-y-2.5">
            {todayBookings.map((bk) => {
              const customer = getCustomer(bk.customerId);
              const service = getService(bk.serviceId);
              const done = bk.status === "completed";
              return (
                <div
                  key={bk.id}
                  className="bg-white rounded-2xl border border-gray-200 p-3.5 flex items-center justify-between gap-3 shadow-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-16 shrink-0 text-center bg-teal-50 text-teal-800 rounded-xl py-2 px-1">
                      <Clock className="w-3.5 h-3.5 mx-auto mb-0.5 opacity-70" />
                      <div className="text-[11px] font-bold leading-tight">
                        {formatTime(bk.startAt)}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-gray-900 truncate">
                        {customer?.name ?? "Customer"}
                      </div>
                      <div className="text-xs text-gray-500 truncate">
                        {service?.name ?? "Appointment"}
                      </div>
                    </div>
                  </div>
                  {done ? (
                    <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 shrink-0">
                      Done
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        updateBookingStatus(bk.id, "completed");
                        notify("Marked visit as completed");
                      }}
                      className="h-9 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium shrink-0 transition"
                    >
                      Complete
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 3: Overdue Invoices Quick Action */}
      {overdueInvoices.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2">
              <ReceiptText className="w-4 h-4 text-rose-600" />
              Needs Payment
            </h2>
            <button
              type="button"
              onClick={() => onNavigate("invoices")}
              className="text-xs font-medium text-teal-700 hover:underline"
            >
              Manage
            </button>
          </div>
          <div className="space-y-2.5">
            {overdueInvoices.map((inv) => {
              const customer = getCustomer(inv.customerId);
              return (
                <div
                  key={inv.id}
                  className="bg-white rounded-2xl border border-rose-200 p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-gray-900 truncate">
                      {customer?.name ?? "Customer"} · {inv.invoiceNumber}
                    </div>
                    <div className="text-xs text-rose-600 font-medium">
                      {formatMoney(inv.amountCents, state.workspace.currency)} overdue
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      updateInvoiceStatus(inv.id, "paid");
                      notify(`${inv.invoiceNumber} marked paid`);
                    }}
                    className="h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium shrink-0 transition"
                  >
                    Mark Paid
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}
      {/* End of Day Summary Card */}
      <section className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-gray-900">End of Day Summary</h2>
            <p className="text-[11px] text-gray-500">
              Tomorrow&apos;s first:{" "}
              {tomorrowFirstBooking
                ? `${formatTime(tomorrowFirstBooking.startAt)} · ${getCustomer(tomorrowFirstBooking.customerId)?.name ?? "Client"}`
                : "None scheduled"}
            </p>
          </div>
          <button
            type="button"
            onClick={handleSendEodSummary}
            className="h-8 px-3 rounded-lg bg-[#25D366]/10 hover:bg-[#25D366]/20 text-[#15803d] text-[11px] font-semibold flex items-center gap-1"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            Send to Self
          </button>
        </div>
        <div className="grid grid-cols-4 gap-2 text-center">
          <div className="rounded-xl bg-emerald-50/70 py-2 px-1">
            <div className="text-[10px] text-emerald-700 font-medium">Revenue</div>
            <div className="text-xs font-bold text-emerald-900 truncate">
              {formatMoney(todayRevenue, state.workspace.currency)}
            </div>
          </div>
          <div className="rounded-xl bg-rose-50/70 py-2 px-1">
            <div className="text-[10px] text-rose-700 font-medium">Expenses</div>
            <div className="text-xs font-bold text-rose-900 truncate">
              {formatMoney(todayExpenses, state.workspace.currency)}
            </div>
          </div>
          <div className="rounded-xl bg-amber-50/70 py-2 px-1">
            <div className="text-[10px] text-amber-700 font-medium">No-shows</div>
            <div className="text-xs font-bold text-amber-900">{todayNoShows}</div>
          </div>
          <div className="rounded-xl bg-sky-50/70 py-2 px-1">
            <div className="text-[10px] text-sky-700 font-medium">Deposits</div>
            <div className="text-xs font-bold text-sky-900">{pendingDeposits}</div>
          </div>
        </div>
      </section>
    </div>
  );
}

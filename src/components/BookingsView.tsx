"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarClock,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  MessageCircle,
  ReceiptText,
  X,
} from "lucide-react";
import { useCRM } from "@/lib/store";
import {
  buildWhatsAppUrl,
  formatDateWithDay,
  formatMoney,
  formatTime,
  getWeekDays,
  hasBookingOverlap,
  isSameDay,
  renderTemplate,
  toLocalDateInputValue,
  toLocalDateTimeInputValue,
} from "@/lib/format";
import type { Booking } from "@/lib/types";

interface BookingsViewProps {
  onNewBooking: () => void;
}

type ViewMode = "day" | "week" | "list";

export function BookingsView({ onNewBooking }: BookingsViewProps) {
  const {
    state,
    updateBookingStatus,
    updateBooking,
    rescheduleBooking,
    addInvoice,
    getCustomer,
    getService,
    getOrigin,
    notify,
  } = useCRM();

  const [viewMode, setViewMode] = useState<ViewMode>("day");
  const [selectedDate, setSelectedDate] = useState<Date>(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  });
  const [listFilter, setListFilter] = useState<"upcoming" | "completed" | "cancelled" | "all">(
    "upcoming"
  );
  const [rescheduleTarget, setRescheduleTarget] = useState<Booking | null>(null);
  const [rescheduleValue, setRescheduleValue] = useState("");
  const [rescheduleNotes, setRescheduleNotes] = useState("");

  const publicUrl = `${getOrigin()}/book/${state.workspace.slug}`;
  const weekDays = useMemo(() => getWeekDays(selectedDate), [selectedDate]);
  const today = new Date();

  const bookingsOnDay = (day: Date) =>
    state.bookings
      .filter((b) => isSameDay(new Date(b.startAt), day))
      .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());

  const listBookings = state.bookings
    .filter((b) => {
      if (listFilter === "upcoming") return b.status === "confirmed";
      if (listFilter === "completed") return b.status === "completed";
      if (listFilter === "cancelled") return b.status === "cancelled";
      return true;
    })
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());

  const shiftWeek = (deltaDays: number) => {
    setSelectedDate((prev) => {
      const next = new Date(prev);
      next.setDate(next.getDate() + deltaDays);
      return next;
    });
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      notify("Booking link copied!");
    } catch {
      notify(publicUrl);
    }
  };

  const handleConfirmWhatsApp = (bk: Booking) => {
    const customer = getCustomer(bk.customerId);
    const service = getService(bk.serviceId);
    if (!customer) return;
    const tpl = state.templates.find((t) => t.trigger === "booking_confirmation");
    const manageLink = bk.rescheduleToken ? `${getOrigin()}/manage/${bk.rescheduleToken}` : publicUrl;
    const msg = renderTemplate(
      tpl?.body ??
        "Hi {name}! Your {service} at {business} is confirmed for {date} at {time}. Manage: {manageLink}",
      {
        name: customer.name.split(" ")[0],
        business: state.workspace.name,
        service: service?.name ?? "appointment",
        date: formatDateWithDay(bk.startAt),
        time: formatTime(bk.startAt),
        manageLink,
      }
    );
    window.open(buildWhatsAppUrl(customer.phone, msg), "_blank", "noopener,noreferrer");
  };

  const handleCreateInvoiceFromBooking = (bk: Booking) => {
    const service = getService(bk.serviceId);
    const inv = addInvoice({
      customerId: bk.customerId,
      bookingId: bk.id,
      items: [
        {
          label: service?.name ?? "Service",
          qty: 1,
          unitPriceCents: service?.priceCents ?? 0,
        },
      ],
      dueDate: toLocalDateInputValue(),
    });
    notify(`Created ${inv.invoiceNumber}`);
  };

  const openReschedule = (bk: Booking) => {
    setRescheduleTarget(bk);
    setRescheduleValue(toLocalDateTimeInputValue(new Date(bk.startAt)));
    setRescheduleNotes(bk.notes || "");
  };

  const rescheduleDurationMin = rescheduleTarget
    ? Math.max(
        15,
        Math.round(
          (new Date(rescheduleTarget.endAt).getTime() -
            new Date(rescheduleTarget.startAt).getTime()) /
            60000
        )
      )
    : 30;

  const rescheduleHasConflict =
    rescheduleTarget && rescheduleValue
      ? hasBookingOverlap(
          new Date(rescheduleValue).toISOString(),
          rescheduleDurationMin,
          state.bookings,
          rescheduleTarget.id
        )
      : false;

  const handleSaveReschedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleTarget || !rescheduleValue) return;
    rescheduleBooking(rescheduleTarget.id, new Date(rescheduleValue).toISOString());
    updateBooking(rescheduleTarget.id, { notes: rescheduleNotes.trim() });
    notify("Booking updated");
    setRescheduleTarget(null);
  };

  const renderBookingCard = (bk: Booking) => {
    const customer = getCustomer(bk.customerId);
    const service = getService(bk.serviceId);
    const hasInvoice = state.invoices.some((i) => i.bookingId === bk.id);
    return (
      <div
        key={bk.id}
        className={`bg-white rounded-2xl border p-4 shadow-xs ${
          bk.status === "cancelled" ? "border-gray-100 opacity-65" : "border-gray-200"
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-sm text-gray-900">
                {customer?.name ?? "Customer"}
              </span>
              <span
                className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full ${
                  bk.status === "completed"
                    ? "bg-emerald-50 text-emerald-700"
                    : bk.status === "cancelled"
                    ? "bg-rose-50 text-rose-700"
                    : bk.status === "no_show"
                    ? "bg-amber-50 text-amber-800"
                    : "bg-sky-50 text-sky-700"
                }`}
              >
                {bk.status.replace("_", " ")}
              </span>
              {bk.source === "public_link" && (
                <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-purple-50 text-purple-700">
                  Self-booked
                </span>
              )}
              {bk.staffName && (
                <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-gray-100 text-gray-700">
                  {bk.staffName}
                </span>
              )}
              {bk.recurrenceGroupId && (
                <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                  Recurring
                </span>
              )}
              {bk.depositStatus === "paid" && Boolean(bk.depositAmountCents) && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                  Deposit {formatMoney(bk.depositAmountCents!, state.workspace.currency)}
                </span>
              )}
            </div>
            <div className="text-xs text-gray-600 mt-1">
              {service?.name ?? "Appointment"} · {service?.durationMin ?? 30}m ·{" "}
              {formatMoney(service?.priceCents ?? 0, state.workspace.currency)}
            </div>
            <div className="text-xs font-medium text-teal-700 mt-0.5">
              {formatDateWithDay(bk.startAt)} · {formatTime(bk.startAt)} – {formatTime(bk.endAt)}
            </div>
            {bk.notes && <p className="text-xs text-gray-500 mt-1.5 italic">{bk.notes}</p>}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-gray-100">
          <button
            type="button"
            onClick={() => handleConfirmWhatsApp(bk)}
            className="h-9 px-3 rounded-xl bg-[#25D366]/10 hover:bg-[#25D366]/20 text-[#15803d] text-xs font-semibold flex items-center gap-1.5 transition"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            WhatsApp
          </button>

          {bk.rescheduleToken && (
            <button
              type="button"
              onClick={async () => {
                const url = `${getOrigin()}/manage/${bk.rescheduleToken}`;
                try {
                  await navigator.clipboard.writeText(url);
                  notify("Self-reschedule link copied!");
                } catch {
                  notify(url);
                }
              }}
              className="h-9 px-2.5 rounded-xl border border-gray-200 hover:bg-gray-50 text-gray-600 text-xs font-medium flex items-center gap-1 transition"
              title="Copy customer self-reschedule link"
            >
              <Copy className="w-3.5 h-3.5" />
              Manage
            </button>
          )}

          {bk.status === "confirmed" && bk.depositStatus === "pending" && Boolean(bk.depositAmountCents) && (
            <button
              type="button"
              onClick={() => {
                updateBooking(bk.id, { depositStatus: "paid" });
                notify("Deposit marked paid");
              }}
              className="h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
            >
              Mark Deposit Paid
            </button>
          )}

          {bk.status === "confirmed" && bk.recurrenceGroupId && (
            <button
              type="button"
              onClick={() => {
                const futureSeries = state.bookings.filter(
                  (item) =>
                    item.recurrenceGroupId === bk.recurrenceGroupId &&
                    item.status === "confirmed" &&
                    new Date(item.startAt).getTime() >= new Date(bk.startAt).getTime()
                );
                futureSeries.forEach((item) => updateBookingStatus(item.id, "cancelled"));
                notify(`Cancelled ${futureSeries.length} booking(s) in series`);
              }}
              className="h-9 px-2.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-medium transition"
            >
              Cancel Series
            </button>
          )}

          {bk.status === "confirmed" && (
            <>
              <button
                type="button"
                onClick={() => {
                  updateBookingStatus(bk.id, "completed");
                  notify("Booking marked completed");
                }}
                className="h-9 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium flex items-center gap-1 transition"
              >
                <Check className="w-3.5 h-3.5" />
                Complete
              </button>
              <button
                type="button"
                onClick={() => openReschedule(bk)}
                className="h-9 px-3 rounded-xl border border-gray-200 hover:bg-gray-50 text-gray-700 text-xs font-medium flex items-center gap-1 transition"
              >
                <CalendarClock className="w-3.5 h-3.5" />
                Edit
              </button>
              <button
                type="button"
                onClick={() => {
                  updateBookingStatus(bk.id, "no_show");
                  notify("Marked no-show — recovery nudge added to Today");
                }}
                className="h-9 px-3 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-medium transition"
              >
                No-Show
              </button>
              <button
                type="button"
                onClick={() => {
                  updateBookingStatus(bk.id, "cancelled");
                  notify("Booking cancelled");
                }}
                title="Cancel booking"
                className="h-9 px-2.5 rounded-xl border border-gray-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-gray-500 text-xs font-medium flex items-center gap-1 transition"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          {(bk.status === "cancelled" || bk.status === "no_show") && (
            <button
              type="button"
              onClick={() => openReschedule(bk)}
              className="h-9 px-3 rounded-xl border border-teal-200 bg-teal-50 text-teal-800 text-xs font-medium flex items-center gap-1"
            >
              <CalendarClock className="w-3.5 h-3.5" />
              Rebook
            </button>
          )}

          {!hasInvoice && bk.status !== "cancelled" && (
            <button
              type="button"
              onClick={() => handleCreateInvoiceFromBooking(bk)}
              className="h-9 px-3 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-medium flex items-center gap-1.5 transition ml-auto"
            >
              <ReceiptText className="w-3.5 h-3.5" />
              Invoice
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Bookings</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            {state.workspace.workingHours} · {state.workspace.timezone}
          </p>
        </div>
        <button
          type="button"
          onClick={onNewBooking}
          className="h-10 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold flex items-center gap-1.5 transition"
        >
          <CalendarPlus className="w-4 h-4" />
          New
        </button>
      </div>

      {/* Public Booking Link Card */}
      <div className="bg-teal-50/70 border border-teal-200/70 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-teal-900">Shareable Self-Booking Link</div>
          <div className="text-[11px] text-teal-700 truncate mt-0.5">{publicUrl}</div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyLink}
            className="h-9 px-3 rounded-xl bg-white border border-teal-200 text-teal-800 text-xs font-medium flex items-center gap-1.5 hover:bg-teal-50 transition"
          >
            <Copy className="w-3.5 h-3.5" />
            Copy
          </button>
          <Link
            href={`/book/${state.workspace.slug}`}
            className="h-9 px-3 rounded-xl bg-teal-700 text-white text-xs font-medium flex items-center gap-1.5 hover:bg-teal-800 transition"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Open
          </Link>
        </div>
      </div>

      {/* View Mode Switcher */}
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex bg-gray-100 p-1 rounded-xl">
          {(
            [
              ["day", "Day"],
              ["week", "Week"],
              ["list", "List"],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              onClick={() => setViewMode(mode)}
              className={`h-8 px-4 rounded-lg text-xs font-semibold transition ${
                viewMode === mode
                  ? "bg-white text-gray-900 shadow-xs"
                  : "text-gray-600 hover:text-gray-900"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {viewMode !== "list" && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => shiftWeek(-7)}
              aria-label="Previous week"
              className="w-8 h-8 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 flex items-center justify-center text-gray-600"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                const t = new Date();
                t.setHours(0, 0, 0, 0);
                setSelectedDate(t);
              }}
              className="h-8 px-2.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-[11px] font-semibold text-gray-700"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => shiftWeek(7)}
              aria-label="Next week"
              className="w-8 h-8 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 flex items-center justify-center text-gray-600"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* 7-Day Date Strip (for Day & Week views) */}
      {viewMode !== "list" && (
        <div className="grid grid-cols-7 gap-1.5">
          {weekDays.map((d) => {
            const active = isSameDay(d, selectedDate);
            const isToday = isSameDay(d, today);
            const count = bookingsOnDay(d).filter((b) => b.status !== "cancelled").length;
            return (
              <button
                key={d.toISOString()}
                type="button"
                onClick={() => setSelectedDate(d)}
                className={`py-2.5 rounded-2xl border flex flex-col items-center gap-1 transition ${
                  active
                    ? "bg-teal-700 text-white border-teal-700 shadow-xs"
                    : isToday
                    ? "bg-teal-50 text-teal-900 border-teal-200"
                    : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
                }`}
              >
                <span className={`text-[10px] font-medium uppercase ${active ? "text-teal-100" : "text-gray-400"}`}>
                  {d.toLocaleDateString("en-IN", { weekday: "short" }).slice(0, 2)}
                </span>
                <span className="text-sm font-bold leading-none">{d.getDate()}</span>
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    count > 0
                      ? active
                        ? "bg-white"
                        : "bg-teal-600"
                      : "bg-transparent"
                  }`}
                />
              </button>
            );
          })}
        </div>
      )}

      {/* DAY AGENDA */}
      {viewMode === "day" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-gray-900">
              {selectedDate.toLocaleDateString("en-IN", {
                weekday: "long",
                day: "numeric",
                month: "long",
              })}
            </h2>
            <span className="text-xs text-gray-500">
              {bookingsOnDay(selectedDate).length} slot(s)
            </span>
          </div>
          {bookingsOnDay(selectedDate).length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center space-y-2">
              <p className="text-sm font-medium text-gray-700">No bookings on this day</p>
              <button
                type="button"
                onClick={onNewBooking}
                className="text-xs font-semibold text-teal-700 hover:underline"
              >
                + Schedule a booking
              </button>
            </div>
          ) : (
            bookingsOnDay(selectedDate).map(renderBookingCard)
          )}
        </div>
      )}

      {/* WEEK AGENDA */}
      {viewMode === "week" && (
        <div className="space-y-4">
          {weekDays.map((day) => {
            const items = bookingsOnDay(day);
            const isToday = isSameDay(day, today);
            return (
              <div key={day.toISOString()} className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <span
                    className={`text-xs font-bold uppercase tracking-wide ${
                      isToday ? "text-teal-700" : "text-gray-500"
                    }`}
                  >
                    {day.toLocaleDateString("en-IN", {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                    })}
                    {isToday ? " · Today" : ""}
                  </span>
                  <span className="text-[11px] text-gray-400">
                    {items.length > 0 ? `${items.length} booking(s)` : "Open"}
                  </span>
                </div>
                {items.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-gray-200 py-2.5 px-3 text-[11px] text-gray-400">
                    No appointments scheduled
                  </div>
                ) : (
                  <div className="space-y-2.5">{items.map(renderBookingCard)}</div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* LIST VIEW */}
      {viewMode === "list" && (
        <div className="space-y-4">
          <div className="flex gap-2 overflow-x-auto pb-1">
            {(
              [
                ["upcoming", "Upcoming"],
                ["completed", "Completed"],
                ["cancelled", "Cancelled"],
                ["all", "All"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setListFilter(key)}
                className={`h-9 px-4 rounded-full text-xs font-medium shrink-0 border transition ${
                  listFilter === key
                    ? "bg-gray-900 text-white border-gray-900"
                    : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {listBookings.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center text-sm text-gray-500">
              No bookings in this view.
            </div>
          ) : (
            <div className="space-y-3">{listBookings.map(renderBookingCard)}</div>
          )}
        </div>
      )}

      {/* Reschedule Slide-Up Sheet */}
      {rescheduleTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-[1px]"
          onClick={() => setRescheduleTarget(null)}
        >
          <div
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl p-5 pb-7 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-gray-900">Reschedule Booking</h3>
                <p className="text-xs text-gray-500">
                  {getCustomer(rescheduleTarget.customerId)?.name ?? "Customer"} ·{" "}
                  {getService(rescheduleTarget.serviceId)?.name ?? "Service"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveReschedule} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  New Date & Time
                </label>
                <input
                  required
                  type="datetime-local"
                  value={rescheduleValue}
                  onChange={(e) => setRescheduleValue(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-teal-600 text-sm"
                />
              </div>

              {rescheduleHasConflict && (
                <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>This time overlaps another confirmed booking. You can still save if intentional.</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={rescheduleNotes}
                  onChange={(e) => setRescheduleNotes(e.target.value)}
                  placeholder="Optional booking notes..."
                  className="w-full p-3 rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-teal-600 text-sm"
                />
              </div>

              <button
                type="submit"
                className="w-full h-11 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm transition"
              >
                Save Changes
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

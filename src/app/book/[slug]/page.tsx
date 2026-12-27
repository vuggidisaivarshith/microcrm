"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarCheck,
  CheckCircle2,
  Clock,
  MessageCircle,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { useCRM } from "@/lib/store";
import {
  buildWhatsAppUrl,
  formatDateWithDay,
  formatMoney,
  formatTime,
  generateAvailableSlots,
  getLabels,
  isSameDay,
} from "@/lib/format";

export default function PublicBookingPage() {
  const { state, hydrated, addCustomer, addBooking } = useCRM();
  const activeServices = state.services.filter((s) => s.active);

  const [selectedServiceId, setSelectedServiceId] = useState("");
  const [daysList, setDaysList] = useState<Date[]>([]);
  const [selectedDay, setSelectedDay] = useState<Date | null>(null);
  const [selectedSlotIso, setSelectedSlotIso] = useState("");
  const [selectedStaff, setSelectedStaff] = useState("");
  const [depositPaidConfirmed, setDepositPaidConfirmed] = useState(false);
  const [honeypot, setHoneypot] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const labels = getLabels(state.workspace);
  const staffList = state.workspace.staffMembers ?? [];
  const depositCents = state.workspace.depositAmountCents ?? 0;
  const requiresDeposit = depositCents > 0;
  const [confirmedBooking, setConfirmedBooking] = useState<{
    serviceName: string;
    startAt: string;
    customerName: string;
  } | null>(null);

  // Build 14-day picker on client mount (avoids SSR prerender clock warnings)
  React.useEffect(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const list = Array.from({ length: 14 }, (_, i) => {
      const d = new Date(today);
      d.setDate(today.getDate() + i);
      return d;
    });
    setDaysList(list);
    setSelectedDay(list[0]);
  }, []);

  const effectiveServiceId = selectedServiceId || activeServices[0]?.id || "";
  const selectedService = activeServices.find((s) => s.id === effectiveServiceId);

  const slots = useMemo(() => {
    if (!selectedDay || !selectedService) return [];
    return generateAvailableSlots(
      selectedDay,
      selectedService.durationMin,
      state.workspace.workingHours,
      state.bookings,
      30
    );
  }, [selectedDay, selectedService, state.workspace.workingHours, state.bookings]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (honeypot.trim().length > 0) return;
    if (!name.trim() || !phone.trim() || !effectiveServiceId || !selectedSlotIso) return;
    if (requiresDeposit && !depositPaidConfirmed) return;

    const cleanPhone = phone.replace(/\D/g, "");
    const existing = state.customers.find(
      (c) => c.phone.replace(/\D/g, "").slice(-10) === cleanPhone.slice(-10)
    );
    const customer =
      existing ??
      addCustomer({
        name,
        phone,
        status: "booked",
        tags: ["Booking Link"],
      });

    addBooking({
      customerId: customer.id,
      serviceId: effectiveServiceId,
      staffName: selectedStaff || undefined,
      depositAmountCents: requiresDeposit ? depositCents : 0,
      depositStatus: requiresDeposit ? (depositPaidConfirmed ? "paid" : "pending") : "none",
      startAt: selectedSlotIso,
      notes,
      source: "public_link",
    });

    setConfirmedBooking({
      serviceName: selectedService?.name ?? "Appointment",
      startAt: selectedSlotIso,
      customerName: customer.name,
    });
  };

  const confirmWhatsAppHref = confirmedBooking
    ? buildWhatsAppUrl(
        state.workspace.phone,
        `Hi ${state.workspace.name}! I just booked ${confirmedBooking.serviceName} for ${formatDateWithDay(confirmedBooking.startAt)} at ${formatTime(confirmedBooking.startAt)}. Name: ${confirmedBooking.customerName}.`
      )
    : "#";

  return (
    <div className="min-h-screen bg-[#f8f9fa] py-8 px-4">
      <div className="max-w-md mx-auto">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-500 hover:text-teal-700 mb-5"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to PocketDesk
        </Link>

        <div className="bg-white rounded-3xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="bg-teal-700 text-white p-6">
            <div className="flex items-center gap-2 text-teal-100 text-xs font-medium mb-1">
              <Sparkles className="w-3.5 h-3.5" />
              Online Booking
            </div>
            <h1 className="text-2xl font-bold">{state.workspace.name}</h1>
            <p className="text-xs text-teal-100 mt-1 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              Open {state.workspace.workingHours}
            </p>
          </div>

          <div className="p-6">
            {!hydrated ? (
              <div className="h-56 animate-pulse bg-gray-100 rounded-2xl" />
            ) : confirmedBooking ? (
              <div className="text-center py-6 space-y-3">
                <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
                <h2 className="text-xl font-bold text-gray-900">You&apos;re booked!</h2>
                <p className="text-sm text-gray-600">
                  <span className="font-semibold text-gray-900">
                    {confirmedBooking.serviceName}
                  </span>
                  <br />
                  {formatDateWithDay(confirmedBooking.startAt)} at{" "}
                  {formatTime(confirmedBooking.startAt)}
                </p>
                <p className="text-xs text-gray-500 pt-1">
                  Added directly to {state.workspace.name}&apos;s live schedule.
                </p>
                <div className="pt-4 flex flex-col gap-2">
                  {state.workspace.phone && (
                    <a
                      href={confirmWhatsAppHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-11 rounded-xl bg-[#25D366] hover:bg-[#1fb858] text-white text-sm font-semibold flex items-center justify-center gap-2"
                    >
                      <MessageCircle className="w-4 h-4" />
                      Message Business on WhatsApp
                    </a>
                  )}
                  <Link
                    href="/"
                    className="h-11 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold flex items-center justify-center"
                  >
                    View in Owner Dashboard
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmedBooking(null);
                      setSelectedSlotIso("");
                    }}
                    className="h-10 rounded-xl border border-gray-200 text-xs font-medium text-gray-700 hover:bg-gray-50"
                  >
                    Book another slot
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                {/* Step 1: Service */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-2">
                    1. Choose a Service
                  </label>
                  <div className="space-y-2">
                    {activeServices.map((s) => {
                      const active = effectiveServiceId === s.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            setSelectedServiceId(s.id);
                            setSelectedSlotIso("");
                          }}
                          className={`w-full p-3.5 rounded-2xl border text-left flex items-center justify-between transition ${
                            active
                              ? "border-teal-700 bg-teal-50/70"
                              : "border-gray-200 hover:border-gray-300"
                          }`}
                        >
                          <div>
                            <div className="font-semibold text-sm text-gray-900">{s.name}</div>
                            <div className="text-xs text-gray-500">{s.durationMin} mins</div>
                          </div>
                          <div className="font-bold text-sm text-teal-800">
                            {formatMoney(s.priceCents, state.workspace.currency)}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Step 2: Date Strip */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-2">
                    2. Pick a Day
                  </label>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {daysList.map((d) => {
                      const active = selectedDay ? isSameDay(d, selectedDay) : false;
                      return (
                        <button
                          key={d.toISOString()}
                          type="button"
                          onClick={() => {
                            setSelectedDay(d);
                            setSelectedSlotIso("");
                          }}
                          className={`min-w-[54px] py-2 px-2 rounded-2xl border flex flex-col items-center shrink-0 transition ${
                            active
                              ? "bg-teal-700 text-white border-teal-700"
                              : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
                          }`}
                        >
                          <span className={`text-[10px] font-medium uppercase ${active ? "text-teal-100" : "text-gray-400"}`}>
                            {d.toLocaleDateString("en-IN", { weekday: "short" })}
                          </span>
                          <span className="text-sm font-bold">{d.getDate()}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Step 3: Live Available Slots */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-2">
                    3. Choose an Available Time
                  </label>
                  {slots.length === 0 ? (
                    <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 text-xs text-gray-500 text-center">
                      No open slots left today — pick the next day above.
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-2 max-h-52 overflow-y-auto pr-1">
                      {slots.map((slot) => {
                        const chosen = selectedSlotIso === slot.iso;
                        return (
                          <button
                            key={slot.iso}
                            type="button"
                            disabled={!slot.available}
                            onClick={() => setSelectedSlotIso(slot.iso)}
                            className={`h-10 rounded-xl text-xs font-semibold border transition ${
                              !slot.available
                                ? "bg-gray-50 text-gray-300 border-gray-100 line-through cursor-not-allowed"
                                : chosen
                                ? "bg-teal-700 text-white border-teal-700"
                                : "bg-white text-gray-700 border-gray-200 hover:border-teal-400"
                            }`}
                          >
                            {slot.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Step 4: Details */}
                <div className="space-y-3">
                  <label className="block text-xs font-semibold text-gray-700">
                    4. Your Details
                  </label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Full name"
                    className="w-full h-11 px-3 rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-teal-600 text-sm"
                  />
                  <input
                    required
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="WhatsApp / Phone number"
                    className="w-full h-11 px-3 rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-teal-600 text-sm"
                  />
                  <input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional note or preference"
                    className="w-full h-11 px-3 rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-teal-600 text-sm"
                  />
                </div>

                {staffList.length > 0 && (
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-2">
                      Preferred {labels.staffSingular} (optional)
                    </label>
                    <select
                      value={selectedStaff}
                      onChange={(e) => setSelectedStaff(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl border border-gray-300 bg-white text-sm"
                    >
                      <option value="">Any available</option>
                      {staffList.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Hidden Honeypot against spam bots */}
                <input
                  type="text"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                  className="hidden"
                  tabIndex={-1}
                  autoComplete="off"
                  aria-hidden="true"
                />

                {requiresDeposit && (
                  <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-2.5">
                    <div className="text-xs font-semibold text-amber-900">
                      Booking Deposit Required:{" "}
                      {formatMoney(depositCents, state.workspace.currency)}
                    </div>
                    {state.workspace.upiId && state.workspace.currency === "INR" && (
                      <a
                        href={`upi://pay?pa=${encodeURIComponent(state.workspace.upiId)}&pn=${encodeURIComponent(state.workspace.name)}&am=${(depositCents / 100).toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Booking deposit`)}`}
                        className="w-full h-10 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                      >
                        <Smartphone className="w-3.5 h-3.5" />
                        Pay {formatMoney(depositCents, state.workspace.currency)} via UPI
                      </a>
                    )}
                    <label className="flex items-center gap-2 text-xs text-amber-900 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={depositPaidConfirmed}
                        onChange={(e) => setDepositPaidConfirmed(e.target.checked)}
                        className="rounded border-amber-300 text-teal-700"
                      />
                      I&apos;ve paid the deposit — lock my slot
                    </label>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={!selectedSlotIso || (requiresDeposit && !depositPaidConfirmed)}
                  className="w-full h-12 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:bg-gray-300 disabled:cursor-not-allowed text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm transition"
                >
                  <CalendarCheck className="w-4 h-4" />
                  {!selectedSlotIso
                    ? "Select a Time Slot First"
                    : requiresDeposit && !depositPaidConfirmed
                    ? "Confirm Deposit Above"
                    : "Confirm Appointment"}
                </button>
                <p className="text-[11px] text-center text-gray-400">
                  No account required · Powered by PocketDesk
                </p>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import React, { useState } from "react";
import { X, UserPlus, CalendarPlus, ReceiptText, AlertTriangle } from "lucide-react";
import { useCRM } from "@/lib/store";
import {
  formatMoney,
  getLabels,
  hasBookingOverlap,
  toLocalDateInputValue,
  toLocalDateTimeInputValue,
} from "@/lib/format";
import type { CustomerStatus, RecurrenceCadence } from "@/lib/types";

export type QuickAddMode = "menu" | "customer" | "booking" | "invoice";

interface QuickAddModalProps {
  open: boolean;
  initialMode?: QuickAddMode;
  presetCustomerId?: string;
  onClose: () => void;
}

export function QuickAddModal({
  open,
  initialMode = "menu",
  presetCustomerId,
  onClose,
}: QuickAddModalProps) {
  const { state, addCustomer, addBooking, addInvoice, notify } = useCRM();
  const [mode, setMode] = useState<QuickAddMode>(initialMode);

  // Sync mode whenever opened with a specific initialMode
  React.useEffect(() => {
    if (open) {
      setMode(initialMode);
      if (presetCustomerId) {
        setBkCustomerId(presetCustomerId);
        setInvCustomerId(presetCustomerId);
      }
    }
  }, [open, initialMode, presetCustomerId]);

  // Customer form
  const [cName, setCName] = useState("");
  const [cPhone, setCPhone] = useState("");
  const [cStatus, setCStatus] = useState<CustomerStatus>("lead");
  const [cTags, setCTags] = useState("");
  const [cNotes, setCNotes] = useState("");

  // Booking form
  const activeServices = state.services.filter((s) => s.active);
  const [bkCustomerId, setBkCustomerId] = useState(
    presetCustomerId || state.customers[0]?.id || ""
  );
  const [bkServiceId, setBkServiceId] = useState(activeServices[0]?.id || "");
  const [bkStart, setBkStart] = useState("");
  const [bkStaff, setBkStaff] = useState("");
  const [bkRecurrence, setBkRecurrence] = useState<RecurrenceCadence>("none");
  const [bkNotes, setBkNotes] = useState("");
  const labels = getLabels(state.workspace);
  const staffList = state.workspace.staffMembers ?? [];

  // Invoice form
  const [invCustomerId, setInvCustomerId] = useState(
    presetCustomerId || state.customers[0]?.id || ""
  );
  const [invLabel, setInvLabel] = useState(activeServices[0]?.name || "Service");
  const [invAmount, setInvAmount] = useState(
    activeServices[0] ? String(activeServices[0].priceCents / 100) : ""
  );
  const [invDue, setInvDue] = useState("");

  React.useEffect(() => {
    if (open) {
      const d = new Date();
      d.setHours(d.getHours() + 2, 0, 0, 0);
      setBkStart((prev) => prev || toLocalDateTimeInputValue(d));
      setInvDue((prev) => prev || toLocalDateInputValue());
    }
  }, [open]);

  if (!open) return null;

  const handleSaveCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cName.trim() || !cPhone.trim()) return;
    addCustomer({
      name: cName,
      phone: cPhone,
      status: cStatus,
      tags: cTags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      notes: cNotes,
    });
    notify(`Added ${cName.trim()}`);
    setCName("");
    setCPhone("");
    setCTags("");
    setCNotes("");
    onClose();
  };

  const selectedBookingService = activeServices.find((s) => s.id === (bkServiceId || activeServices[0]?.id));
  const bookingHasOverlap =
    mode === "booking" && bkStart && selectedBookingService
      ? hasBookingOverlap(
          new Date(bkStart).toISOString(),
          selectedBookingService.durationMin,
          state.bookings,
          undefined,
          bkStaff || undefined
        )
      : false;

  const handleSaveBooking = (e: React.FormEvent) => {
    e.preventDefault();
    const custId = bkCustomerId || state.customers[0]?.id;
    const svcId = bkServiceId || activeServices[0]?.id;
    if (!custId || !svcId || !bkStart) return;
    addBooking({
      customerId: custId,
      serviceId: svcId,
      staffName: bkStaff || undefined,
      recurrence: bkRecurrence,
      startAt: new Date(bkStart).toISOString(),
      notes: bkNotes,
    });
    notify(
      bkRecurrence === "none"
        ? `${labels.bookingSingular} scheduled`
        : `Recurring ${labels.bookingPlural.toLowerCase()} scheduled`
    );
    setBkNotes("");
    setBkRecurrence("none");
    onClose();
  };

  const handleSaveInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    const custId = invCustomerId || state.customers[0]?.id;
    const numericAmount = Number(invAmount);
    if (!custId || !invLabel.trim() || !numericAmount || numericAmount <= 0) return;
    const inv = addInvoice({
      customerId: custId,
      items: [
        {
          label: invLabel.trim(),
          qty: 1,
          unitPriceCents: Math.round(numericAmount * 100),
        },
      ],
      dueDate: invDue,
    });
    notify(`Created ${inv.invoiceNumber}`);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl p-5 pb-7 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">
              {mode === "menu" && "Quick Add"}
              {mode === "customer" && "Add Customer"}
              {mode === "booking" && "New Booking"}
              {mode === "invoice" && "Create Invoice"}
            </h2>
            {mode !== "menu" && (
              <button
                type="button"
                onClick={() => setMode("menu")}
                className="text-xs font-medium text-teal-700 hover:underline"
              >
                ← Back to menu
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {mode === "menu" && (
          <div className="grid gap-3">
            <button
              type="button"
              onClick={() => setMode("booking")}
              className="flex items-center gap-4 p-4 rounded-2xl border border-gray-200 hover:border-teal-600 hover:bg-teal-50/40 transition text-left"
            >
              <div className="w-11 h-11 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
                <CalendarPlus className="w-5 h-5" />
              </div>
              <div>
                <div className="font-semibold text-gray-900">New Booking</div>
                <div className="text-xs text-gray-500">Schedule an appointment slot</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setMode("customer")}
              className="flex items-center gap-4 p-4 rounded-2xl border border-gray-200 hover:border-teal-600 hover:bg-teal-50/40 transition text-left"
            >
              <div className="w-11 h-11 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
                <UserPlus className="w-5 h-5" />
              </div>
              <div>
                <div className="font-semibold text-gray-900">Add Customer</div>
                <div className="text-xs text-gray-500">Name & phone in 10 seconds</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setMode("invoice")}
              className="flex items-center gap-4 p-4 rounded-2xl border border-gray-200 hover:border-teal-600 hover:bg-teal-50/40 transition text-left"
            >
              <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                <ReceiptText className="w-5 h-5" />
              </div>
              <div>
                <div className="font-semibold text-gray-900">Create Invoice</div>
                <div className="text-xs text-gray-500">Generate shareable payment link</div>
              </div>
            </button>
          </div>
        )}

        {mode === "customer" && (
          <form onSubmit={handleSaveCustomer} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Full Name *</label>
              <input
                required
                value={cName}
                onChange={(e) => setCName(e.target.value)}
                placeholder="e.g. Neha Kulkarni"
                className="w-full h-11 px-3 rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-teal-600 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Phone / WhatsApp Number *
              </label>
              <input
                required
                type="tel"
                value={cPhone}
                onChange={(e) => setCPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full h-11 px-3 rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-teal-600 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Status</label>
              <div className="grid grid-cols-4 gap-2">
                {(["lead", "booked", "done", "repeat"] as CustomerStatus[]).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setCStatus(s)}
                    className={`h-9 rounded-lg text-xs font-medium capitalize border transition ${
                      cStatus === s
                        ? "bg-teal-700 text-white border-teal-700"
                        : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Tags (comma separated)
              </label>
              <input
                value={cTags}
                onChange={(e) => setCTags(e.target.value)}
                placeholder="VIP, Walk-in"
                className="w-full h-11 px-3 rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-teal-600 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Notes</label>
              <textarea
                rows={2}
                value={cNotes}
                onChange={(e) => setCNotes(e.target.value)}
                placeholder="Preferences, reminders..."
                className="w-full p-3 rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-teal-600 text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full h-11 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm transition"
            >
              Save Customer
            </button>
          </form>
        )}

        {mode === "booking" && (
          <form onSubmit={handleSaveBooking} className="space-y-3.5">
            {state.customers.length === 0 ? (
              <div className="p-4 rounded-xl bg-amber-50 text-amber-800 text-sm">
                Add a customer first before scheduling a booking.
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Customer *</label>
                  <select
                    required
                    value={bkCustomerId}
                    onChange={(e) => setBkCustomerId(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-gray-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600 text-sm"
                  >
                    {state.customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.phone})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Service *</label>
                  <select
                    required
                    value={bkServiceId}
                    onChange={(e) => setBkServiceId(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-gray-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600 text-sm"
                  >
                    {activeServices.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} · {s.durationMin}m · {formatMoney(s.priceCents, state.workspace.currency)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Date & Time *</label>
                  <input
                    required
                    type="datetime-local"
                    value={bkStart}
                    onChange={(e) => setBkStart(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-teal-600 text-sm"
                  />
                  {bookingHasOverlap && (
                    <div className="mt-2 flex items-start gap-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>Overlaps an existing confirmed booking. You can still save if needed.</span>
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      {labels.staffSingular} (optional)
                    </label>
                    {staffList.length > 0 ? (
                      <select
                        value={bkStaff}
                        onChange={(e) => setBkStaff(e.target.value)}
                        className="w-full h-11 px-3 rounded-xl border border-gray-300 bg-white text-sm"
                      >
                        <option value="">Any available</option>
                        {staffList.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        value={bkStaff}
                        onChange={(e) => setBkStaff(e.target.value)}
                        placeholder={`e.g. ${labels.staffSingular} name`}
                        className="w-full h-11 px-3 rounded-xl border border-gray-300 text-sm"
                      />
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Repeat</label>
                    <select
                      value={bkRecurrence}
                      onChange={(e) => setBkRecurrence(e.target.value as RecurrenceCadence)}
                      className="w-full h-11 px-3 rounded-xl border border-gray-300 bg-white text-sm"
                    >
                      <option value="none">Does not repeat</option>
                      <option value="weekly">Weekly (4 visits)</option>
                      <option value="biweekly">Bi-weekly (4 visits)</option>
                      <option value="monthly">Monthly (3 months)</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Notes</label>
                  <input
                    value={bkNotes}
                    onChange={(e) => setBkNotes(e.target.value)}
                    placeholder="Optional notes for this slot"
                    className="w-full h-11 px-3 rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-teal-600 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full h-11 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm transition"
                >
                  Confirm Booking
                </button>
              </>
            )}
          </form>
        )}

        {mode === "invoice" && (
          <form onSubmit={handleSaveInvoice} className="space-y-3.5">
            {state.customers.length === 0 ? (
              <div className="p-4 rounded-xl bg-amber-50 text-amber-800 text-sm">
                Add a customer first before creating an invoice.
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Customer *</label>
                  <select
                    required
                    value={invCustomerId}
                    onChange={(e) => setInvCustomerId(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-gray-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-600 text-sm"
                  >
                    {state.customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Service / Item *</label>
                  <input
                    required
                    value={invLabel}
                    onChange={(e) => setInvLabel(e.target.value)}
                    placeholder="e.g. Hydra Glow Facial"
                    className="w-full h-11 px-3 rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-teal-600 text-sm"
                  />
                  {activeServices.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {activeServices.slice(0, 4).map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            setInvLabel(s.name);
                            setInvAmount(String(s.priceCents / 100));
                          }}
                          className="text-[11px] px-2.5 py-1 rounded-full bg-gray-100 hover:bg-teal-50 hover:text-teal-800 text-gray-700 transition"
                        >
                          {s.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      Amount ({state.workspace.currency}) *
                    </label>
                    <input
                      required
                      type="number"
                      min="1"
                      step="0.01"
                      value={invAmount}
                      onChange={(e) => setInvAmount(e.target.value)}
                      placeholder="1500"
                      className="w-full h-11 px-3 rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-teal-600 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Due Date *</label>
                    <input
                      required
                      type="date"
                      value={invDue}
                      onChange={(e) => setInvDue(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-teal-600 text-sm"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full h-11 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm transition"
                >
                  Create & Save Invoice
                </button>
              </>
            )}
          </form>
        )}
      </div>
    </div>
  );
}

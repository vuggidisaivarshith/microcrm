"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CalendarClock, CheckCircle2, Sparkles, XCircle } from "lucide-react";
import { useCRM } from "@/lib/store";
import { formatDateWithDay, formatTime, isWithinRescheduleCutoff, toLocalDateTimeInputValue } from "@/lib/format";

function ManageBookingContent() {
  const params = useParams<{ token: string }>();
  const token = params?.token ?? "";
  const { state, hydrated, rescheduleBooking, updateBookingStatus, getService } = useCRM();

  const localBooking = state.bookings.find((b) => b.rescheduleToken === token);
  const service = localBooking ? getService(localBooking.serviceId) : undefined;

  const [newDateTime, setNewDateTime] = useState("");
  const [doneMessage, setDoneMessage] = useState<string | null>(null);

  React.useEffect(() => {
    if (localBooking) {
      setNewDateTime((prev) => prev || toLocalDateTimeInputValue(new Date(localBooking.startAt)));
    }
  }, [localBooking]);

  const handleReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDateTime) return;
    const iso = new Date(newDateTime).toISOString();
    try {
      await fetch(`/api/public/manage/${token}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reschedule", startAt: iso }),
      });
    } catch {
      // Fallback to local update
    }
    if (localBooking) rescheduleBooking(localBooking.id, iso);
    setDoneMessage(`Rescheduled to ${formatDateWithDay(iso)} at ${formatTime(iso)}.`);
  };

  const handleCancel = async () => {
    try {
      await fetch(`/api/public/manage/${token}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel" }),
      });
    } catch {
      // Fallback to local update
    }
    if (localBooking) updateBookingStatus(localBooking.id, "cancelled");
    setDoneMessage("Your booking has been cancelled.");
  };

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
              Manage Booking
            </div>
            <h1 className="text-xl font-bold">{state.workspace.name}</h1>
          </div>

          <div className="p-6">
            {!hydrated ? (
              <div className="h-44 animate-pulse bg-gray-100 rounded-2xl" />
            ) : doneMessage ? (
              <div className="text-center py-6 space-y-3">
                <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
                <h2 className="text-lg font-bold text-gray-900">All set!</h2>
                <p className="text-sm text-gray-600">{doneMessage}</p>
                <Link
                  href={`/book/${state.workspace.slug}`}
                  className="inline-flex h-10 px-4 items-center justify-center rounded-xl bg-teal-700 text-white text-xs font-semibold mt-2"
                >
                  Book Another Slot
                </Link>
              </div>
            ) : !localBooking ? (
              <div className="text-center py-6 space-y-2">
                <h2 className="text-lg font-bold text-gray-900">Booking link not found</h2>
                <p className="text-xs text-gray-500">
                  This link may have expired or belongs to another workspace.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="p-4 rounded-2xl bg-gray-50 border border-gray-200 space-y-1">
                  <div className="text-sm font-bold text-gray-900">
                    {service?.name ?? "Appointment"}
                  </div>
                  <div className="text-xs text-teal-700 font-medium">
                    {formatDateWithDay(localBooking.startAt)} · {formatTime(localBooking.startAt)}
                  </div>
                  {localBooking.staffName && (
                    <div className="text-xs text-gray-500">With {localBooking.staffName}</div>
                  )}
                  <div className="text-[11px] uppercase font-semibold text-gray-400 pt-1">
                    Status: {localBooking.status.replace("_", " ")}
                  </div>
                </div>

                {localBooking && isWithinRescheduleCutoff(localBooking.startAt, 2) ? (
                  <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
                    <div className="font-semibold">Self-service changes closed</div>
                    <p>
                      This appointment is less than 2 hours away. Please call{" "}
                      <span className="font-semibold">{state.workspace.name}</span> directly
                      {state.workspace.phone ? ` at ${state.workspace.phone}` : ""} to update your
                      slot.
                    </p>
                  </div>
                ) : (
                  <>
                    <form onSubmit={handleReschedule} className="space-y-3">
                      <label className="block text-xs font-semibold text-gray-700">
                        Pick a new date &amp; time
                      </label>
                      <input
                        required
                        type="datetime-local"
                        value={newDateTime}
                        onChange={(e) => setNewDateTime(e.target.value)}
                        className="w-full h-11 px-3 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                      />
                      <button
                        type="submit"
                        className="w-full h-11 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold flex items-center justify-center gap-2"
                      >
                        <CalendarClock className="w-4 h-4" />
                        Reschedule Booking
                      </button>
                    </form>

                    {localBooking.status !== "cancelled" && (
                      <button
                        type="button"
                        onClick={handleCancel}
                        className="w-full h-10 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold flex items-center justify-center gap-1.5"
                      >
                        <XCircle className="w-4 h-4" />
                        Cancel Appointment
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ManageBookingPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#f8f9fa] py-8 px-4">
          <div className="max-w-md mx-auto bg-white rounded-3xl border border-gray-200 p-8 h-64 animate-pulse" />
        </div>
      }
    >
      <ManageBookingContent />
    </Suspense>
  );
}

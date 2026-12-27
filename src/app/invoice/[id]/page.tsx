"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, Copy, ExternalLink, Printer, Smartphone, Sparkles } from "lucide-react";
import { useCRM } from "@/lib/store";
import { formatMoney, formatShortDate } from "@/lib/format";

function PublicInvoiceContent() {
  const params = useParams<{ id: string }>();
  const { state, hydrated, getCustomer, notify, toast } = useCRM();

  const invoice = state.invoices.find((i) => i.id === params?.id);
  const customer = invoice ? getCustomer(invoice.customerId) : undefined;

  const copyUpi = async () => {
    if (!state.workspace.upiId) return;
    try {
      await navigator.clipboard.writeText(state.workspace.upiId);
      notify("UPI ID copied!");
    } catch {
      notify(state.workspace.upiId);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8f9fa] py-8 px-4">
      <div className="max-w-lg mx-auto">
        <div className="flex items-center justify-between mb-5 no-print">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-500 hover:text-teal-700"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to PocketDesk
          </Link>
          {invoice && (
            <button
              type="button"
              onClick={() => window.print()}
              className="h-9 px-3 rounded-xl bg-white border border-gray-200 hover:bg-gray-50 text-xs font-medium text-gray-700 flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save PDF
            </button>
          )}
        </div>

        {!hydrated ? (
          <div className="bg-white rounded-3xl border border-gray-200 p-8 h-72 animate-pulse" />
        ) : !invoice ? (
          <div className="bg-white rounded-3xl border border-gray-200 p-8 text-center">
            <h1 className="text-lg font-bold text-gray-900">Invoice not found</h1>
            <p className="text-xs text-gray-500 mt-1">
              This invoice may have been deleted or belongs to a different workspace.
            </p>
          </div>
        ) : (
          <div className="bg-white rounded-3xl border border-gray-200 shadow-sm p-6 sm:p-8 space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-teal-700 mb-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  {state.workspace.name}
                </div>
                <h1 className="text-2xl font-bold text-gray-900">{invoice.invoiceNumber}</h1>
                <p className="text-xs text-gray-500 mt-1">{state.workspace.phone}</p>
                {state.workspace.businessGstin && (
                  <p className="text-[11px] font-mono text-gray-500 mt-0.5">
                    GSTIN: {state.workspace.businessGstin}
                  </p>
                )}
              </div>
              <span
                className={`text-xs font-bold uppercase px-3 py-1 rounded-full ${
                  invoice.status === "paid"
                    ? "bg-emerald-50 text-emerald-700"
                    : invoice.status === "overdue"
                    ? "bg-rose-50 text-rose-700"
                    : "bg-amber-50 text-amber-700"
                }`}
              >
                {invoice.status}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs border-y border-gray-100 py-4">
              <div>
                <div className="text-gray-400 uppercase font-medium mb-1">Billed To</div>
                <div className="font-semibold text-gray-900">{customer?.name ?? "Customer"}</div>
                <div className="text-gray-500">{customer?.phone}</div>
              </div>
              <div className="text-right">
                <div className="text-gray-400 uppercase font-medium mb-1">Due Date</div>
                <div className="font-semibold text-gray-900">{formatShortDate(invoice.dueDate)}</div>
                {invoice.paidAt && (
                  <div className="text-emerald-700 font-medium mt-0.5">
                    Paid {formatShortDate(invoice.paidAt)}
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex text-[11px] font-semibold uppercase text-gray-400 pb-1 border-b border-gray-100">
                <span className="flex-1">Item</span>
                <span className="w-12 text-center">Qty</span>
                <span className="w-24 text-right">Amount</span>
              </div>
              {invoice.items.map((item, idx) => (
                <div key={idx} className="flex text-sm text-gray-800">
                  <span className="flex-1 font-medium">{item.label}</span>
                  <span className="w-12 text-center text-gray-500">{item.qty}</span>
                  <span className="w-24 text-right font-semibold">
                    {formatMoney(item.qty * item.unitPriceCents, state.workspace.currency)}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-4 border-t border-gray-200 space-y-1.5">
              {Boolean(invoice.taxRatePct && invoice.taxRatePct > 0) && (() => {
                const sub = invoice.items.reduce(
                  (sum, it) => sum + it.qty * it.unitPriceCents,
                  0
                );
                const tax = invoice.amountCents - sub;
                return (
                  <>
                    <div className="flex justify-between text-xs text-gray-500">
                      <span>Subtotal</span>
                      <span>{formatMoney(sub, state.workspace.currency)}</span>
                    </div>
                    <div className="flex justify-between text-xs text-gray-500">
                      <span>Tax ({invoice.taxRatePct}%)</span>
                      <span>{formatMoney(tax, state.workspace.currency)}</span>
                    </div>
                  </>
                );
              })()}
              <div className="flex items-center justify-between pt-1">
                <span className="text-sm font-semibold text-gray-700">Total</span>
                <span className="text-2xl font-bold text-gray-900">
                  {formatMoney(invoice.amountCents, state.workspace.currency)}
                </span>
              </div>
            </div>

            {invoice.status === "paid" ? (
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center gap-3 text-emerald-800 text-sm font-medium">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                Thank you! This invoice has been paid in full.
              </div>
            ) : (
              <div className="space-y-3">
                {invoice.paymentUrl && !invoice.paymentUrl.startsWith("upi://") && (
                  <a
                    href={invoice.paymentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full h-11 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold flex items-center justify-center gap-2 no-print"
                  >
                    <ExternalLink className="w-4 h-4" />
                    Pay {formatMoney(invoice.amountCents, state.workspace.currency)} Online
                  </a>
                )}
                {state.workspace.upiId && (
                  <div className="p-4 rounded-2xl bg-teal-50/70 border border-teal-200 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-semibold text-teal-900">Pay via UPI</div>
                        <div className="text-sm font-mono text-teal-800 mt-0.5">
                          {state.workspace.upiId}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={copyUpi}
                        className="h-9 px-3 rounded-xl bg-white border border-teal-200 hover:bg-teal-50 text-teal-800 text-xs font-semibold flex items-center gap-1.5 no-print"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        Copy
                      </button>
                    </div>
                    {state.workspace.currency === "INR" && (
                      <a
                        href={`upi://pay?pa=${encodeURIComponent(state.workspace.upiId)}&pn=${encodeURIComponent(state.workspace.name)}&am=${(invoice.amountCents / 100).toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Invoice ${invoice.invoiceNumber}`)}`}
                        className="w-full h-11 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold flex items-center justify-center gap-2 no-print"
                      >
                        <Smartphone className="w-4 h-4" />
                        Pay {formatMoney(invoice.amountCents, state.workspace.currency)} in UPI App
                      </a>
                    )}
                  </div>
                )}
              </div>
            )}

            <p className="text-[11px] text-center text-gray-400">
              Generated with PocketDesk Micro-CRM
            </p>
          </div>
        )}
      </div>

      {toast && (
        <div className="fixed left-1/2 -translate-x-1/2 bottom-6 z-50 px-4 py-2.5 rounded-full bg-gray-900 text-white text-xs font-medium shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}

export default function PublicInvoicePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#f8f9fa] py-8 px-4">
          <div className="max-w-lg mx-auto bg-white rounded-3xl border border-gray-200 p-8 h-72 animate-pulse" />
        </div>
      }
    >
      <PublicInvoiceContent />
    </Suspense>
  );
}

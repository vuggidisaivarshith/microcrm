"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  MessageCircle,
  Plus,
  Trash2,
} from "lucide-react";
import { useCRM } from "@/lib/store";
import {
  buildWhatsAppUrl,
  formatMoney,
  formatShortDate,
  renderTemplate,
  toLocalDateInputValue,
} from "@/lib/format";
import type { Invoice, InvoiceStatus } from "@/lib/types";

interface InvoicesViewProps {
  onNewInvoice: () => void;
}

export function InvoicesView({ onNewInvoice }: InvoicesViewProps) {
  const {
    state,
    updateInvoiceStatus,
    deleteInvoice,
    getCustomer,
    getOrigin,
    logMessage,
    notify,
  } = useCRM();
  const [filter, setFilter] = useState<InvoiceStatus | "all">("all");

  const todayStr = toLocalDateInputValue();
  const collected = state.invoices
    .filter((i) => i.status === "paid")
    .reduce((sum, i) => sum + i.amountCents, 0);
  const pending = state.invoices
    .filter((i) => i.status === "sent")
    .reduce((sum, i) => sum + i.amountCents, 0);
  const overdue = state.invoices
    .filter((i) => i.status === "overdue" || (i.status === "sent" && i.dueDate < todayStr))
    .reduce((sum, i) => sum + i.amountCents, 0);

  const filtered = state.invoices.filter((i) => {
    if (filter === "all") return true;
    if (filter === "overdue") return i.status === "overdue" || (i.status === "sent" && i.dueDate < todayStr);
    return i.status === filter;
  });

  const handleCopyLink = async (inv: Invoice) => {
    const url = `${getOrigin()}/invoice/${inv.id}`;
    try {
      await navigator.clipboard.writeText(url);
      notify(`Copied link for ${inv.invoiceNumber}`);
    } catch {
      notify(url);
    }
  };

  const handleSendReminder = (inv: Invoice) => {
    const customer = getCustomer(inv.customerId);
    if (!customer) return;
    const tpl = state.templates.find((t) => t.trigger === "invoice_due");
    const url = `${getOrigin()}/invoice/${inv.id}`;
    const msg = renderTemplate(
      tpl?.body ??
        "Hi {name}, invoice {invoice} for {amount} is due ({dueDate}). View & pay: {link}",
      {
        name: customer.name.split(" ")[0],
        business: state.workspace.name,
        invoice: inv.invoiceNumber,
        amount: formatMoney(inv.amountCents, state.workspace.currency),
        dueDate: formatShortDate(inv.dueDate),
        link: url,
      }
    );
    window.open(buildWhatsAppUrl(customer.phone, msg), "_blank", "noopener,noreferrer");
    logMessage({
      customerId: customer.id,
      channel: "whatsapp",
      triggerType: "invoice_due",
      status: "sent",
      idempotencyKey: `inv-manual-${inv.id}-${Date.now()}`,
      preview: msg,
    });
    notify(`Reminder opened for ${customer.name.split(" ")[0]}`);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Money & Invoices</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Shareable links & 1-tap payment reminders
          </p>
        </div>
        <button
          type="button"
          onClick={onNewInvoice}
          className="h-10 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          Invoice
        </button>
      </div>

      {/* Money Summary Strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-white rounded-2xl p-3.5 border border-gray-200 shadow-xs">
          <div className="text-xs text-gray-500 font-medium">Collected</div>
          <div className="text-base sm:text-xl font-bold text-emerald-700 mt-1 truncate">
            {formatMoney(collected, state.workspace.currency)}
          </div>
        </div>
        <div className="bg-white rounded-2xl p-3.5 border border-gray-200 shadow-xs">
          <div className="text-xs text-gray-500 font-medium">Pending</div>
          <div className="text-base sm:text-xl font-bold text-amber-700 mt-1 truncate">
            {formatMoney(pending, state.workspace.currency)}
          </div>
        </div>
        <div className="bg-white rounded-2xl p-3.5 border border-rose-200 shadow-xs">
          <div className="text-xs text-gray-500 font-medium">Overdue</div>
          <div className="text-base sm:text-xl font-bold text-rose-600 mt-1 truncate">
            {formatMoney(overdue, state.workspace.currency)}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {(["all", "overdue", "sent", "paid", "draft"] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setFilter(s)}
            className={`h-9 px-4 rounded-full text-xs font-medium capitalize shrink-0 border transition ${
              filter === s
                ? "bg-gray-900 text-white border-gray-900"
                : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      {/* Invoices List */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center text-sm text-gray-500">
          No invoices in this filter.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((inv) => {
            const customer = getCustomer(inv.customerId);
            const isOverdue =
              inv.status === "overdue" || (inv.status === "sent" && inv.dueDate < todayStr);
            return (
              <div
                key={inv.id}
                className={`bg-white rounded-2xl border p-4 shadow-xs ${
                  isOverdue ? "border-rose-200" : "border-gray-200"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm text-gray-900">
                        {inv.invoiceNumber}
                      </span>
                      <span
                        className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full ${
                          inv.status === "paid"
                            ? "bg-emerald-50 text-emerald-700"
                            : isOverdue
                            ? "bg-rose-50 text-rose-700"
                            : inv.status === "sent"
                            ? "bg-amber-50 text-amber-700"
                            : "bg-gray-100 text-gray-600"
                        }`}
                      >
                        {isOverdue && inv.status !== "paid" ? "overdue" : inv.status}
                      </span>
                    </div>
                    <div className="text-xs text-gray-600 mt-1">
                      {customer?.name ?? "Customer"} · {inv.items[0]?.label ?? "Service"}
                    </div>
                    <div className="text-[11px] text-gray-400 mt-0.5">
                      Due {formatShortDate(inv.dueDate)}
                      {inv.paidAt ? ` · Paid ${formatShortDate(inv.paidAt)}` : ""}
                    </div>
                  </div>
                  <div className="text-base font-bold text-gray-900 shrink-0">
                    {formatMoney(inv.amountCents, state.workspace.currency)}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-gray-100">
                  {inv.status !== "paid" && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleSendReminder(inv)}
                        className="h-9 px-3 rounded-xl bg-[#25D366]/10 hover:bg-[#25D366]/20 text-[#15803d] text-xs font-semibold flex items-center gap-1.5"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        Remind
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          updateInvoiceStatus(inv.id, "paid");
                          notify(`${inv.invoiceNumber} marked paid`);
                        }}
                        className="h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Mark Paid
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => handleCopyLink(inv)}
                    className="h-9 px-3 rounded-xl border border-gray-200 hover:bg-gray-50 text-gray-700 text-xs font-medium flex items-center gap-1"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Link
                  </button>
                  <Link
                    href={`/invoice/${inv.id}`}
                    className="h-9 px-3 rounded-xl border border-gray-200 hover:bg-gray-50 text-gray-700 text-xs font-medium flex items-center gap-1"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    View
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      deleteInvoice(inv.id);
                      notify(`Deleted ${inv.invoiceNumber}`);
                    }}
                    aria-label="Delete invoice"
                    className="h-9 w-9 rounded-xl hover:bg-rose-50 text-gray-400 hover:text-rose-600 flex items-center justify-center ml-auto"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

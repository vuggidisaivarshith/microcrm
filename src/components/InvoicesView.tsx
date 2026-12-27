"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Link2,
  MessageCircle,
  Plus,
  Trash2,
  X,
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
  onNewInvoice?: () => void;
}

interface DraftLineItem {
  label: string;
  qty: string;
  price: string;
}

export function InvoicesView({}: InvoicesViewProps) {
  const {
    state,
    addInvoice,
    updateInvoice,
    updateInvoiceStatus,
    deleteInvoice,
    addExpense,
    deleteExpense,
    getCustomer,
    getOrigin,
    logMessage,
    notify,
  } = useCRM();

  const [filter, setFilter] = useState<InvoiceStatus | "all">("all");
  const [builderOpen, setBuilderOpen] = useState(false);
  const [busyLinkId, setBusyLinkId] = useState<string | null>(null);
  const [expDesc, setExpDesc] = useState("");
  const [expAmount, setExpAmount] = useState("");
  const [expCategory, setExpCategory] = useState<"rent" | "supplies" | "staff" | "utilities" | "other">("supplies");

  // Multi-item Builder State
  const activeServices = state.services.filter((s) => s.active);
  const [bCustomerId, setBCustomerId] = useState("");
  const [bDueDate, setBDueDate] = useState("");
  const [bTaxEnabled, setBTaxEnabled] = useState(false);
  const [bTaxRate, setBTaxRate] = useState("18");
  const [bItems, setBItems] = useState<DraftLineItem[]>([
    { label: "", qty: "1", price: "" },
  ]);

  const openBuilder = () => {
    setBCustomerId(state.customers[0]?.id ?? "");
    setBDueDate(toLocalDateInputValue());
    setBTaxEnabled(false);
    setBTaxRate("18");
    const firstSvc = activeServices[0];
    setBItems([
      {
        label: firstSvc?.name ?? "Service",
        qty: "1",
        price: firstSvc ? String(firstSvc.priceCents / 100) : "",
      },
    ]);
    setBuilderOpen(true);
  };

  const todayStr = toLocalDateInputValue();
  const collected = state.invoices
    .filter((i) => i.status === "paid")
    .reduce((sum, i) => sum + i.amountCents, 0);
  const pending = state.invoices
    .filter((i) => i.status === "sent" && i.dueDate >= todayStr)
    .reduce((sum, i) => sum + i.amountCents, 0);
  const overdue = state.invoices
    .filter((i) => i.status === "overdue" || (i.status === "sent" && i.dueDate < todayStr))
    .reduce((sum, i) => sum + i.amountCents, 0);
  const totalBilled = collected + pending + overdue;
  const collectedPct = totalBilled > 0 ? Math.round((collected / totalBilled) * 100) : 0;

  // Monthly revenue & repeat-client snapshot
  const nowDate = new Date();
  const thisMonthKey = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, "0")}`;
  const prevMonthDate = new Date(nowDate.getFullYear(), nowDate.getMonth() - 1, 1);
  const lastMonthKey = `${prevMonthDate.getFullYear()}-${String(prevMonthDate.getMonth() + 1).padStart(2, "0")}`;
  const thisMonthRev = state.invoices
    .filter((i) => i.status === "paid" && (i.paidAt || i.createdAt).startsWith(thisMonthKey))
    .reduce((sum, i) => sum + i.amountCents, 0);
  const lastMonthRev = state.invoices
    .filter((i) => i.status === "paid" && (i.paidAt || i.createdAt).startsWith(lastMonthKey))
    .reduce((sum, i) => sum + i.amountCents, 0);
  const repeatClients = state.customers.filter((c) => c.status === "repeat").length;
  const repeatPct =
    state.customers.length > 0
      ? Math.round((repeatClients / state.customers.length) * 100)
      : 0;

  const filtered = state.invoices.filter((i) => {
    if (filter === "all") return true;
    if (filter === "overdue")
      return i.status === "overdue" || (i.status === "sent" && i.dueDate < todayStr);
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

  const handleGeneratePaymentLink = async (inv: Invoice) => {
    const customer = getCustomer(inv.customerId);
    setBusyLinkId(inv.id);
    try {
      const res = await fetch("/api/payments/link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invoiceId: inv.id,
          invoiceNumber: inv.invoiceNumber,
          amountCents: inv.amountCents,
          currency: state.workspace.currency,
          customerName: customer?.name,
          customerPhone: customer?.phone,
          businessName: state.workspace.name,
          upiId: state.workspace.upiId,
        }),
      });
      const data = (await res.json()) as { provider?: string; url?: string | null; error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to generate link");
      if (data.url) {
        updateInvoice(inv.id, { paymentUrl: data.url });
        try {
          await navigator.clipboard.writeText(data.url);
        } catch {
          // ignore clipboard denial
        }
        notify(
          data.provider === "razorpay"
            ? "Razorpay payment link created & copied!"
            : "UPI pay link generated & copied!"
        );
      } else {
        notify("Add a UPI ID in Settings → Business (or Razorpay keys in .env.local)");
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not generate payment link");
    } finally {
      setBusyLinkId(null);
    }
  };

  const handleSendReminder = (inv: Invoice) => {
    const customer = getCustomer(inv.customerId);
    if (!customer) return;
    const tpl = state.templates.find((t) => t.trigger === "invoice_due");
    const url = inv.paymentUrl || `${getOrigin()}/invoice/${inv.id}`;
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

  const handleExportCsv = () => {
    const header = ["InvoiceNumber", "Customer", "Status", "DueDate", "TaxPct", "TotalAmount", "PaidAt"];
    const rows = state.invoices.map((inv) => {
      const customer = getCustomer(inv.customerId);
      return [
        inv.invoiceNumber,
        `"${(customer?.name ?? "Customer").replace(/"/g, '""')}"`,
        inv.status,
        inv.dueDate,
        inv.taxRatePct ?? 0,
        (inv.amountCents / 100).toFixed(2),
        inv.paidAt ? formatShortDate(inv.paidAt) : "",
      ];
    });
    const csv = [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${state.workspace.slug}-invoices.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify("Exported invoices CSV");
  };

  const builderSubtotalCents = bItems.reduce((sum, item) => {
    const q = Math.max(0, Number(item.qty) || 0);
    const p = Math.max(0, Number(item.price) || 0);
    return sum + Math.round(q * p * 100);
  }, 0);
  const builderTaxPct = bTaxEnabled ? Math.max(0, Number(bTaxRate) || 0) : 0;
  const builderTaxCents = Math.round(builderSubtotalCents * (builderTaxPct / 100));
  const builderTotalCents = builderSubtotalCents + builderTaxCents;

  const handleCreateBuilderInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    const custId = bCustomerId || state.customers[0]?.id;
    const validItems = bItems
      .filter((it) => it.label.trim() && Number(it.price) > 0 && Number(it.qty) > 0)
      .map((it) => ({
        label: it.label.trim(),
        qty: Number(it.qty),
        unitPriceCents: Math.round(Number(it.price) * 100),
      }));
    if (!custId || validItems.length === 0) return;

    const inv = addInvoice({
      customerId: custId,
      items: validItems,
      taxRatePct: builderTaxPct,
      dueDate: bDueDate || toLocalDateInputValue(),
    });
    notify(`Created ${inv.invoiceNumber}`);
    setBuilderOpen(false);
  };

  const expenses = state.expenses ?? [];
  const totalExpenses = expenses.reduce((sum, e) => sum + e.amountCents, 0);
  const roughNetProfit = collected - totalExpenses;

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(expAmount);
    if (!expDesc.trim() || !num || num <= 0) return;
    addExpense({
      category: expCategory,
      description: expDesc.trim(),
      amountCents: Math.round(num * 100),
      spentOn: toLocalDateInputValue(),
    });
    setExpDesc("");
    setExpAmount("");
    notify("Expense recorded");
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Money & Invoices</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Multi-item bills, UPI/Razorpay links & reminders
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            title="Export CSV"
            className="h-10 px-3 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-xs font-medium flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            <span className="hidden sm:inline">CSV</span>
          </button>
          <button
            type="button"
            onClick={openBuilder}
            className="h-10 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Invoice
          </button>
        </div>
      </div>

      {/* Money Summary Strip + Collection Bar */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs space-y-3">
        <div className="grid grid-cols-3 gap-3">
          <div>
            <div className="text-[11px] text-gray-500 font-medium">Collected</div>
            <div className="text-base sm:text-xl font-bold text-emerald-700 mt-0.5 truncate">
              {formatMoney(collected, state.workspace.currency)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-gray-500 font-medium">Pending</div>
            <div className="text-base sm:text-xl font-bold text-amber-700 mt-0.5 truncate">
              {formatMoney(pending, state.workspace.currency)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-gray-500 font-medium">Overdue</div>
            <div className="text-base sm:text-xl font-bold text-rose-600 mt-0.5 truncate">
              {formatMoney(overdue, state.workspace.currency)}
            </div>
          </div>
        </div>
        {totalBilled > 0 && (
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-gray-500">
              <span>Collection progress</span>
              <span className="font-semibold text-gray-700">{collectedPct}% collected</span>
            </div>
            <div className="w-full h-2 rounded-full bg-gray-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all"
                style={{ width: `${collectedPct}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* 2-Metric Growth Snapshot */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-white rounded-2xl border border-gray-200 p-3.5 shadow-xs">
          <div className="text-[11px] text-gray-500 font-medium">This Month vs Last</div>
          <div className="text-lg font-bold text-gray-900 mt-0.5">
            {formatMoney(thisMonthRev, state.workspace.currency)}
          </div>
          <div className="text-[11px] text-gray-400">
            Last month: {formatMoney(lastMonthRev, state.workspace.currency)}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-gray-200 p-3.5 shadow-xs">
          <div className="text-[11px] text-gray-500 font-medium">Repeat Clients</div>
          <div className="text-lg font-bold text-teal-700 mt-0.5">{repeatPct}%</div>
          <div className="text-[11px] text-gray-400">
            {repeatClients} of {state.customers.length} customers
          </div>
        </div>
      </div>

      {/* Simple Expenses & Rough Net Profit */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-gray-900">Expenses &amp; Net Profit</h2>
            <p className="text-[11px] text-gray-500">
              Collected ({formatMoney(collected, state.workspace.currency)}) − Expenses (
              {formatMoney(totalExpenses, state.workspace.currency)})
            </p>
          </div>
          <div
            className={`text-sm font-bold ${
              roughNetProfit >= 0 ? "text-emerald-700" : "text-rose-600"
            }`}
          >
            {formatMoney(roughNetProfit, state.workspace.currency)}
          </div>
        </div>
        <form onSubmit={handleAddExpense} className="flex flex-wrap gap-2">
          <select
            value={expCategory}
            onChange={(e) => setExpCategory(e.target.value as typeof expCategory)}
            className="h-9 px-2.5 rounded-xl border border-gray-200 bg-gray-50 text-xs"
          >
            <option value="supplies">Supplies</option>
            <option value="rent">Rent</option>
            <option value="staff">Staff</option>
            <option value="utilities">Utilities</option>
            <option value="other">Other</option>
          </select>
          <input
            value={expDesc}
            onChange={(e) => setExpDesc(e.target.value)}
            placeholder="Description (e.g. Shampoo stock)"
            className="flex-1 min-w-[140px] h-9 px-3 rounded-xl border border-gray-200 text-xs"
          />
          <input
            type="number"
            min="1"
            step="0.01"
            value={expAmount}
            onChange={(e) => setExpAmount(e.target.value)}
            placeholder="Amount"
            className="w-24 h-9 px-2.5 rounded-xl border border-gray-200 text-xs"
          />
          <button
            type="submit"
            className="h-9 px-3 rounded-xl bg-gray-900 text-white text-xs font-semibold"
          >
            + Add
          </button>
        </form>
        {expenses.length > 0 && (
          <div className="divide-y divide-gray-100">
            {expenses.slice(0, 5).map((exp) => (
              <div key={exp.id} className="py-2 flex items-center justify-between text-xs gap-2">
                <div className="min-w-0 truncate">
                  <span className="font-medium text-gray-800">{exp.description}</span>{" "}
                  <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-gray-100 text-gray-500">
                    {exp.category}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-semibold text-rose-600">
                    −{formatMoney(exp.amountCents, state.workspace.currency)}
                  </span>
                  <button
                    type="button"
                    onClick={() => deleteExpense(exp.id)}
                    aria-label="Delete expense"
                    className="text-gray-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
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
                      {inv.taxRatePct ? (
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
                          +{inv.taxRatePct}% tax
                        </span>
                      ) : null}
                    </div>
                    <div className="text-xs text-gray-600 mt-1">
                      {customer?.name ?? "Customer"} · {inv.items.length}{" "}
                      {inv.items.length === 1 ? "item" : "items"}
                      {inv.items[0]?.label ? ` (${inv.items[0].label})` : ""}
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
                        disabled={busyLinkId === inv.id}
                        onClick={() => handleGeneratePaymentLink(inv)}
                        className="h-9 px-3 rounded-xl border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs font-semibold flex items-center gap-1.5 disabled:opacity-60"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        {busyLinkId === inv.id
                          ? "Creating..."
                          : inv.paymentUrl
                          ? "Regen Pay Link"
                          : "Pay Link"}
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
                        Paid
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

      {/* Multi-Item Invoice Builder Sheet */}
      {builderOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[1px]"
          onClick={() => setBuilderOpen(false)}
        >
          <div
            className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl p-5 pb-7 max-h-[92vh] overflow-y-auto space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-900">Create Invoice</h2>
              <button
                type="button"
                onClick={() => setBuilderOpen(false)}
                className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {state.customers.length === 0 ? (
              <div className="p-4 rounded-xl bg-amber-50 text-amber-800 text-sm">
                Add a customer first before creating an invoice.
              </div>
            ) : (
              <form onSubmit={handleCreateBuilderInvoice} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Customer</label>
                    <select
                      required
                      value={bCustomerId}
                      onChange={(e) => setBCustomerId(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-gray-300 bg-white text-sm"
                    >
                      {state.customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Due Date</label>
                    <input
                      required
                      type="date"
                      value={bDueDate}
                      onChange={(e) => setBDueDate(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-gray-300 text-sm"
                    />
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-gray-700">Line Items</label>
                    <button
                      type="button"
                      onClick={() =>
                        setBItems((prev) => [...prev, { label: "", qty: "1", price: "" }])
                      }
                      className="text-xs font-semibold text-teal-700 hover:underline"
                    >
                      + Add Line
                    </button>
                  </div>
                  {bItems.map((it, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        required
                        placeholder="Item / service"
                        value={it.label}
                        onChange={(e) =>
                          setBItems((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, label: e.target.value } : row
                            )
                          )
                        }
                        className="flex-1 h-10 px-3 rounded-xl border border-gray-300 text-xs"
                      />
                      <input
                        required
                        type="number"
                        min="1"
                        step="1"
                        value={it.qty}
                        onChange={(e) =>
                          setBItems((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, qty: e.target.value } : row
                            )
                          )
                        }
                        className="w-14 h-10 px-2 rounded-xl border border-gray-300 text-xs text-center"
                        title="Quantity"
                      />
                      <input
                        required
                        type="number"
                        min="1"
                        step="0.01"
                        placeholder="Price"
                        value={it.price}
                        onChange={(e) =>
                          setBItems((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, price: e.target.value } : row
                            )
                          )
                        }
                        className="w-24 h-10 px-2.5 rounded-xl border border-gray-300 text-xs"
                      />
                      {bItems.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setBItems((prev) => prev.filter((_, i) => i !== idx))}
                          className="w-8 h-8 rounded-lg hover:bg-rose-50 text-gray-400 hover:text-rose-600 flex items-center justify-center shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                  {activeServices.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {activeServices.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() =>
                            setBItems((prev) => [
                              ...prev,
                              {
                                label: s.name,
                                qty: "1",
                                price: String(s.priceCents / 100),
                              },
                            ])
                          }
                          className="text-[11px] px-2.5 py-1 rounded-full bg-gray-100 hover:bg-teal-50 hover:text-teal-800 text-gray-700"
                        >
                          + {s.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Tax Toggle */}
                <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-gray-50 border border-gray-200">
                  <label className="flex items-center gap-2 text-xs font-medium text-gray-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bTaxEnabled}
                      onChange={(e) => setBTaxEnabled(e.target.checked)}
                      className="rounded border-gray-300 text-teal-700"
                    />
                    Include GST / Tax
                  </label>
                  {bTaxEnabled && (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min="0"
                        max="50"
                        step="0.5"
                        value={bTaxRate}
                        onChange={(e) => setBTaxRate(e.target.value)}
                        className="w-16 h-8 px-2 rounded-lg border border-gray-300 bg-white text-xs text-right"
                      />
                      <span className="text-xs text-gray-500">%</span>
                    </div>
                  )}
                </div>

                {/* Totals */}
                <div className="border-t border-gray-200 pt-3 space-y-1 text-xs">
                  <div className="flex justify-between text-gray-500">
                    <span>Subtotal</span>
                    <span>{formatMoney(builderSubtotalCents, state.workspace.currency)}</span>
                  </div>
                  {bTaxEnabled && (
                    <div className="flex justify-between text-gray-500">
                      <span>Tax ({builderTaxPct}%)</span>
                      <span>{formatMoney(builderTaxCents, state.workspace.currency)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-base font-bold text-gray-900 pt-1">
                    <span>Total</span>
                    <span>{formatMoney(builderTotalCents, state.workspace.currency)}</span>
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full h-11 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm transition"
                >
                  Create Invoice ({formatMoney(builderTotalCents, state.workspace.currency)})
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

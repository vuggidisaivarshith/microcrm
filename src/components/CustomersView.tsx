"use client";

import React, { useRef, useState } from "react";
import {
  CalendarPlus,
  Download,
  MessageCircle,
  Phone,
  ReceiptText,
  Search,
  Trash2,
  Upload,
  UserPlus,
} from "lucide-react";
import { useCRM } from "@/lib/store";
import { buildWhatsAppUrl, formatShortDate } from "@/lib/format";
import type { Customer, CustomerStatus } from "@/lib/types";

interface CustomersViewProps {
  onAddCustomer: () => void;
  onBookCustomer: (customerId: string) => void;
  onInvoiceCustomer: (customerId: string) => void;
}

const STATUS_STYLE: Record<CustomerStatus, string> = {
  lead: "bg-sky-50 text-sky-700 border-sky-200",
  booked: "bg-teal-50 text-teal-800 border-teal-200",
  done: "bg-emerald-50 text-emerald-700 border-emerald-200",
  repeat: "bg-purple-50 text-purple-700 border-purple-200",
};

export function CustomersView({
  onAddCustomer,
  onBookCustomer,
  onInvoiceCustomer,
}: CustomersViewProps) {
  const { state, addCustomer, updateCustomer, deleteCustomer, notify } = useCRM();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<CustomerStatus | "all">("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editTags, setEditTags] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Keyboard shortcut: press `/` to focus customer search
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === "/" &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement)
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const startEditCustomer = (c: Customer) => {
    setEditingId(c.id);
    setEditName(c.name);
    setEditPhone(c.phone);
    setEditTags(c.tags.join(", "));
    setEditNotes(c.notes);
  };

  const saveEditCustomer = (e: React.FormEvent, id: string) => {
    e.preventDefault();
    if (!editName.trim() || !editPhone.trim()) return;
    updateCustomer(id, {
      name: editName.trim(),
      phone: editPhone.trim(),
      tags: editTags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      notes: editNotes.trim(),
    });
    setEditingId(null);
    notify("Customer updated");
  };

  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length < 2) {
        notify("CSV needs a header row and at least 1 contact");
        return;
      }

      const splitRow = (line: string): string[] => {
        const result: string[] = [];
        let cur = "";
        let inQuotes = false;
        for (let i = 0; i < line.length; i++) {
          const ch = line[i];
          if (ch === '"' && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else if (ch === '"') {
            inQuotes = !inQuotes;
          } else if (ch === "," && !inQuotes) {
            result.push(cur.trim());
            cur = "";
          } else {
            cur += ch;
          }
        }
        result.push(cur.trim());
        return result;
      };

      const headers = splitRow(lines[0]).map((h) => h.toLowerCase());
      const nameIdx = headers.findIndex((h) => h.includes("name"));
      const phoneIdx = headers.findIndex((h) => h.includes("phone") || h.includes("mobile") || h.includes("whatsapp"));
      const tagsIdx = headers.findIndex((h) => h.includes("tag"));
      const notesIdx = headers.findIndex((h) => h.includes("note"));

      if (nameIdx === -1 || phoneIdx === -1) {
        notify("CSV must include Name and Phone columns");
        return;
      }

      const existingPhones = new Set(
        state.customers.map((c) => c.phone.replace(/\D/g, "").slice(-10))
      );
      let imported = 0;
      let skipped = 0;

      for (const rowLine of lines.slice(1)) {
        const cols = splitRow(rowLine);
        const name = cols[nameIdx]?.trim();
        const phone = cols[phoneIdx]?.trim();
        if (!name || !phone) continue;
        const norm = phone.replace(/\D/g, "").slice(-10);
        if (norm && existingPhones.has(norm)) {
          skipped++;
          continue;
        }
        if (norm) existingPhones.add(norm);
        addCustomer({
          name,
          phone,
          status: "lead",
          tags:
            tagsIdx >= 0 && cols[tagsIdx]
              ? cols[tagsIdx]
                  .split(/[;|]/)
                  .map((t) => t.trim())
                  .filter(Boolean)
              : ["Imported"],
          notes: notesIdx >= 0 ? cols[notesIdx] ?? "" : "",
        });
        imported++;
      }

      notify(
        skipped > 0
          ? `Imported ${imported} contacts (${skipped} duplicates skipped)`
          : `Imported ${imported} contacts!`
      );
    } catch {
      notify("Could not read CSV file");
    } finally {
      e.target.value = "";
    }
  };

  const q = query.trim().toLowerCase();
  const filtered = state.customers.filter((c) => {
    if (statusFilter !== "all" && c.status !== statusFilter) return false;
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.phone.toLowerCase().includes(q) ||
      c.tags.some((t) => t.toLowerCase().includes(q))
    );
  });

  const handleExportCsv = () => {
    const header = ["Name", "Phone", "Status", "Tags", "OptedOut", "LastVisit", "Notes"];
    const rows = state.customers.map((c) => [
      `"${c.name.replace(/"/g, '""')}"`,
      `"${c.phone}"`,
      c.status,
      `"${c.tags.join("; ")}"`,
      c.optedOut ? "yes" : "no",
      c.lastVisitAt ? formatShortDate(c.lastVisitAt) : "",
      `"${c.notes.replace(/"/g, '""')}"`,
    ]);
    const csv = [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${state.workspace.slug}-customers.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify("Exported customers CSV");
  };

  const handleWhatsApp = (c: Customer) => {
    const msg = `Hi ${c.name.split(" ")[0]}! Checking in from ${state.workspace.name}. How can we help you today?`;
    window.open(buildWhatsAppUrl(c.phone, msg), "_blank", "noopener,noreferrer");
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Customers</h1>
          <p className="text-xs text-gray-500 mt-0.5">{state.customers.length} total contacts</p>
        </div>
        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleImportCsv}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Import CSV"
            className="h-10 px-3 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-xs font-medium flex items-center gap-1.5"
          >
            <Upload className="w-4 h-4" />
            <span className="hidden sm:inline">Import</span>
          </button>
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
            onClick={onAddCustomer}
            className="h-10 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <UserPlus className="w-4 h-4" />
            Add
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          ref={searchInputRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name, phone, or tag... (press /)"
          className="w-full h-11 pl-10 pr-4 rounded-2xl bg-white border border-gray-200 focus:outline-none focus:ring-2 focus:ring-teal-600 text-sm"
        />
      </div>

      {/* Status Filter Pills */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {(["all", "lead", "booked", "done", "repeat"] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatusFilter(s)}
            className={`h-9 px-4 rounded-full text-xs font-medium capitalize shrink-0 border transition ${
              statusFilter === s
                ? "bg-gray-900 text-white border-gray-900"
                : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      {/* Directory List */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center text-sm text-gray-500">
          No customers match your filter.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((c) => {
            const expanded = expandedId === c.id;
            return (
              <div
                key={c.id}
                className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs"
              >
                <div
                  className="flex items-start justify-between gap-3 cursor-pointer"
                  onClick={() => setExpandedId(expanded ? null : c.id)}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm text-gray-900">{c.name}</span>
                      <span
                        className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full border ${STATUS_STYLE[c.status]}`}
                      >
                        {c.status}
                      </span>
                      {c.optedOut && (
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
                          Opted out
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-gray-500 mt-1">{c.phone}</div>
                    {c.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {c.tags.map((tag) => (
                          <span
                            key={tag}
                            className="text-[10px] px-2 py-0.5 rounded-md bg-gray-100 text-gray-600 font-medium"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="text-[11px] text-gray-400 shrink-0 text-right">
                    {c.lastVisitAt ? `Visited ${formatShortDate(c.lastVisitAt)}` : "No visits yet"}
                  </div>
                </div>

                {/* Quick 1-Tap Actions */}
                <div className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-gray-100">
                  <button
                    type="button"
                    onClick={() => handleWhatsApp(c)}
                    className="h-9 px-3 rounded-xl bg-[#25D366]/10 hover:bg-[#25D366]/20 text-[#15803d] text-xs font-semibold flex items-center gap-1.5"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    WhatsApp
                  </button>
                  <a
                    href={`tel:${c.phone.replace(/\s+/g, "")}`}
                    className="h-9 px-3 rounded-xl border border-gray-200 hover:bg-gray-50 text-gray-700 text-xs font-medium flex items-center gap-1.5"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    Call
                  </a>
                  <button
                    type="button"
                    onClick={() => onBookCustomer(c.id)}
                    className="h-9 px-3 rounded-xl border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs font-medium flex items-center gap-1.5"
                  >
                    <CalendarPlus className="w-3.5 h-3.5" />
                    Book
                  </button>
                  <button
                    type="button"
                    onClick={() => onInvoiceCustomer(c.id)}
                    className="h-9 px-3 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-medium flex items-center gap-1.5"
                  >
                    <ReceiptText className="w-3.5 h-3.5" />
                    Bill
                  </button>
                </div>

                {/* Expanded Inline Controls */}
                {expanded && (
                  <div className="mt-3 pt-3 border-t border-dashed border-gray-200 space-y-3">
                    {editingId === c.id ? (
                      <form onSubmit={(e) => saveEditCustomer(e, c.id)} className="space-y-2.5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            required
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            placeholder="Name"
                            className="h-9 px-3 rounded-lg border border-gray-300 text-xs"
                          />
                          <input
                            required
                            value={editPhone}
                            onChange={(e) => setEditPhone(e.target.value)}
                            placeholder="Phone"
                            className="h-9 px-3 rounded-lg border border-gray-300 text-xs"
                          />
                        </div>
                        <input
                          value={editTags}
                          onChange={(e) => setEditTags(e.target.value)}
                          placeholder="Tags (comma separated)"
                          className="w-full h-9 px-3 rounded-lg border border-gray-300 text-xs"
                        />
                        <textarea
                          rows={2}
                          value={editNotes}
                          onChange={(e) => setEditNotes(e.target.value)}
                          placeholder="Notes"
                          className="w-full p-2.5 rounded-lg border border-gray-300 text-xs"
                        />
                        <div className="flex gap-2">
                          <button
                            type="submit"
                            className="h-8 px-3 rounded-lg bg-teal-700 text-white text-xs font-semibold"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="h-8 px-3 rounded-lg border border-gray-200 text-xs font-medium text-gray-600"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs text-gray-600">
                          {c.notes || "No notes yet."}
                        </p>
                        <button
                          type="button"
                          onClick={() => startEditCustomer(c)}
                          className="text-xs font-semibold text-teal-700 hover:underline shrink-0"
                        >
                          Edit
                        </button>
                      </div>
                    )}
                    <div>
                      <div className="text-[11px] font-medium text-gray-500 mb-1.5">
                        Update status
                      </div>
                      <div className="flex gap-1.5 flex-wrap">
                        {(["lead", "booked", "done", "repeat"] as CustomerStatus[]).map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => {
                              updateCustomer(c.id, { status: s });
                              notify(`Moved ${c.name} to ${s}`);
                            }}
                            className={`h-8 px-3 rounded-lg text-xs font-medium capitalize border transition ${
                              c.status === s
                                ? "bg-teal-700 text-white border-teal-700"
                                : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
                            }`}
                          >
                            {s}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <label className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={c.optedOut}
                          onChange={(e) => {
                            updateCustomer(c.id, { optedOut: e.target.checked });
                            notify(
                              e.target.checked
                                ? `${c.name} opted out of reminders`
                                : `${c.name} opted back in`
                            );
                          }}
                          className="rounded border-gray-300 text-teal-700 focus:ring-teal-600"
                        />
                        Opted out of automated reminders
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          deleteCustomer(c.id);
                          notify(`Deleted ${c.name}`);
                        }}
                        className="text-xs text-rose-600 hover:underline flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

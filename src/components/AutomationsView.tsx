"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Download,
  Eye,
  LogIn,
  MessageSquare,
  Moon,
  Play,
  Plus,
  RotateCcw,
  Store,
  Trash2,
  Wand2,
} from "lucide-react";
import { useCRM } from "@/lib/store";
import { formatMoney, formatShortDate, formatTime, getLabels, renderTemplate, slugify } from "@/lib/format";
import type { MessageChannel, Workspace } from "@/lib/types";

interface AutomationsViewProps {
  onOpenOnboarding?: () => void;
}

export function AutomationsView({ onOpenOnboarding }: AutomationsViewProps) {
  const {
    state,
    updateTemplate,
    updateWorkspace,
    addService,
    toggleService,
    deleteService,
    resetSampleData,
    clearAllData,
    getCustomer,
    notify,
  } = useCRM();

  const [section, setSection] = useState<"templates" | "services" | "business" | "logs">(
    "templates"
  );
  const [svcName, setSvcName] = useState("");
  const [svcDuration, setSvcDuration] = useState("45");
  const [svcPrice, setSvcPrice] = useState("500");
  const [logFilter, setLogFilter] = useState<"all" | "sent" | "skipped" | "failed">("all");
  const [testingRun, setTestingRun] = useState(false);

  const handleTestAutomationRun = async () => {
    setTestingRun(true);
    try {
      const res = await fetch("/api/automations/run", { method: "POST" });
      const data = (await res.json()) as {
        mode?: string;
        sent?: number;
        skipped?: number;
        note?: string;
      };
      notify(
        data.mode === "cloud_api"
          ? `Automation run: ${data.sent ?? 0} sent, ${data.skipped ?? 0} skipped`
          : "Dry-run OK (connect .env.local for live cron sends)"
      );
    } catch {
      notify("Could not reach automation runner");
    } finally {
      setTestingRun(false);
    }
  };

  const sampleVars = {
    name: state.customers[0]?.name.split(" ")[0] || "Priya",
    business: state.workspace.name,
    service: state.services[0]?.name || "Appointment",
    date: "tomorrow",
    time: "4:30 PM",
    invoice: state.invoices[0]?.invoiceNumber || "INV-101",
    amount: formatMoney(state.services[0]?.priceCents || 120000, state.workspace.currency),
    dueDate: "today",
    link: `https://pocketdesk.app/book/${state.workspace.slug}`,
  };

  const handleAddService = (e: React.FormEvent) => {
    e.preventDefault();
    if (!svcName.trim()) return;
    addService({
      name: svcName,
      durationMin: Number(svcDuration) || 30,
      priceCents: Math.round((Number(svcPrice) || 0) * 100),
    });
    setSvcName("");
    notify("Service added");
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Automations & Settings</h1>
        <p className="text-xs text-gray-500 mt-0.5">
          Configure WhatsApp templates, quiet hours, services, and booking page
        </p>
      </div>

      {/* Sub-navigation */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {(
          [
            ["templates", "Templates"],
            ["services", "Services"],
            ["business", "Business"],
            ["logs", `Log (${state.messageLogs.length})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSection(id)}
            className={`h-9 px-4 rounded-full text-xs font-medium shrink-0 border transition ${
              section === id
                ? "bg-gray-900 text-white border-gray-900"
                : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {section === "templates" && (
        <div className="space-y-4">
          {/* Quiet Hours Card */}
          <div className="bg-indigo-50/70 border border-indigo-200/70 rounded-2xl p-4 space-y-3">
            <div className="flex items-center gap-2 text-indigo-900 font-semibold text-sm">
              <Moon className="w-4 h-4 text-indigo-600" />
              Quiet Hours Protection
            </div>
            <p className="text-xs text-indigo-800/80">
              Automated reminders never fire during quiet hours so you never disturb customers at night.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-indigo-900 mb-1">Start</label>
                <input
                  type="time"
                  value={state.workspace.quietHoursStart}
                  onChange={(e) => updateWorkspace({ quietHoursStart: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl bg-white border border-indigo-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-indigo-900 mb-1">End</label>
                <input
                  type="time"
                  value={state.workspace.quietHoursEnd}
                  onChange={(e) => updateWorkspace({ quietHoursEnd: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl bg-white border border-indigo-200 text-xs"
                />
              </div>
            </div>
          </div>

          {/* Template Cards */}
          <div className="flex justify-end">
            <button
              type="button"
              disabled={testingRun}
              onClick={handleTestAutomationRun}
              className="h-9 px-3.5 rounded-xl bg-white border border-gray-200 hover:bg-gray-50 text-xs font-semibold text-gray-800 flex items-center gap-1.5 disabled:opacity-60"
            >
              <Play className="w-3.5 h-3.5 text-teal-700" />
              {testingRun ? "Running..." : "Test Cron Runner"}
            </button>
          </div>

          {state.templates.map((tpl) => (
            <div
              key={tpl.id}
              className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-semibold text-sm text-gray-900">{tpl.label}</div>
                  <div className="text-xs text-gray-500 mt-0.5">{tpl.description}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <select
                    value={tpl.channel}
                    onChange={(e) =>
                      updateTemplate(tpl.id, { channel: e.target.value as MessageChannel })
                    }
                    className="h-7 px-2 rounded-lg border border-gray-200 bg-gray-50 text-[11px] font-medium text-gray-700"
                  >
                    <option value="whatsapp">WhatsApp</option>
                    <option value="sms">SMS</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      updateTemplate(tpl.id, { enabled: !tpl.enabled });
                      notify(`${tpl.label} ${tpl.enabled ? "paused" : "enabled"}`);
                    }}
                    aria-pressed={tpl.enabled}
                    className={`w-12 h-7 rounded-full transition relative shrink-0 ${
                      tpl.enabled ? "bg-teal-700" : "bg-gray-300"
                    }`}
                  >
                    <span
                      className={`absolute top-1 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                        tpl.enabled ? "left-6" : "left-1"
                      }`}
                    />
                  </button>
                </div>
              </div>
              <textarea
                rows={3}
                value={tpl.body}
                onChange={(e) => updateTemplate(tpl.id, { body: e.target.value })}
                className="w-full p-3 rounded-xl bg-gray-50 border border-gray-200 focus:outline-none focus:ring-2 focus:ring-teal-600 text-xs text-gray-800 leading-relaxed"
              />
              <div className="flex flex-wrap gap-1.5 text-[10px] text-gray-500 items-center">
                <span>Insert:</span>
                {["{name}", "{business}", "{service}", "{date}", "{time}", "{amount}", "{link}"].map(
                  (v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() =>
                        updateTemplate(tpl.id, { body: `${tpl.body}${tpl.body.endsWith(" ") ? "" : " "}${v}` })
                      }
                      className="px-1.5 py-0.5 rounded bg-gray-100 hover:bg-teal-50 hover:text-teal-800 text-gray-700 font-mono transition"
                    >
                      {v}
                    </button>
                  )
                )}
              </div>
              <div className="flex flex-wrap gap-2 items-center pt-1">
                <input
                  value={tpl.metaTemplateName || ""}
                  onChange={(e) => updateTemplate(tpl.id, { metaTemplateName: e.target.value })}
                  placeholder="Meta approved template name (e.g. booking_reminder_v1)"
                  className="flex-1 min-w-[200px] h-8 px-2.5 rounded-lg border border-gray-200 bg-white text-[11px] font-mono text-gray-700"
                />
              </div>
              <div className="rounded-xl bg-emerald-50/60 border border-emerald-100 p-2.5 text-[11px] text-emerald-950">
                <div className="flex items-center gap-1 font-semibold text-emerald-800 mb-0.5">
                  <Eye className="w-3 h-3" />
                  Live preview ({tpl.channel.toUpperCase()})
                </div>
                {renderTemplate(tpl.body, sampleVars)}
              </div>
            </div>
          ))}
        </div>
      )}

      {section === "services" && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddService}
            className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3"
          >
            <div className="text-sm font-semibold text-gray-900">Add Service</div>
            <input
              required
              value={svcName}
              onChange={(e) => setSvcName(e.target.value)}
              placeholder="Service name (e.g. Beard Trim)"
              className="w-full h-10 px-3 rounded-xl border border-gray-300 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-gray-500 mb-1">Duration (min)</label>
                <input
                  type="number"
                  min="10"
                  step="5"
                  value={svcDuration}
                  onChange={(e) => setSvcDuration(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-gray-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] text-gray-500 mb-1">
                  Price ({state.workspace.currency})
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={svcPrice}
                  onChange={(e) => setSvcPrice(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-gray-300 text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              className="h-10 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Add Service
            </button>
          </form>

          <div className="space-y-2.5">
            {state.services.map((s) => (
              <div
                key={s.id}
                className="bg-white rounded-2xl border border-gray-200 p-3.5 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="font-semibold text-sm text-gray-900">{s.name}</div>
                  <div className="text-xs text-gray-500">
                    {s.durationMin} min · {formatMoney(s.priceCents, state.workspace.currency)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleService(s.id)}
                    className={`h-8 px-3 rounded-lg text-xs font-medium border ${
                      s.active
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-gray-100 text-gray-500 border-gray-200"
                    }`}
                  >
                    {s.active ? "Active" : "Hidden"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      deleteService(s.id);
                      notify("Service deleted");
                    }}
                    aria-label="Delete service"
                    className="w-8 h-8 rounded-lg hover:bg-rose-50 text-gray-400 hover:text-rose-600 flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {section === "business" && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-gray-900">
              <Store className="w-4 h-4 text-teal-700" />
              Business Profile
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Business Name</label>
              <input
                value={state.workspace.name}
                onChange={(e) =>
                  updateWorkspace({
                    name: e.target.value,
                    slug: slugify(e.target.value),
                  })
                }
                className="w-full h-10 px-3 rounded-xl border border-gray-300 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Currency</label>
                <select
                  value={state.workspace.currency}
                  onChange={(e) =>
                    updateWorkspace({ currency: e.target.value as Workspace["currency"] })
                  }
                  className="w-full h-10 px-3 rounded-xl border border-gray-300 bg-white text-sm"
                >
                  <option value="INR">INR (₹)</option>
                  <option value="USD">USD ($)</option>
                  <option value="GBP">GBP (£)</option>
                  <option value="EUR">EUR (€)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Phone</label>
                <input
                  value={state.workspace.phone}
                  onChange={(e) => updateWorkspace({ phone: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl border border-gray-300 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                UPI ID / Payment Handle
              </label>
              <input
                value={state.workspace.upiId}
                onChange={(e) => updateWorkspace({ upiId: e.target.value })}
                placeholder="yourbusiness@upi"
                className="w-full h-10 px-3 rounded-xl border border-gray-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Google Review URL
              </label>
              <input
                value={state.workspace.googleReviewUrl}
                onChange={(e) => updateWorkspace({ googleReviewUrl: e.target.value })}
                placeholder="https://g.page/r/..."
                className="w-full h-10 px-3 rounded-xl border border-gray-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Working Hours</label>
              <input
                value={state.workspace.workingHours}
                onChange={(e) => updateWorkspace({ workingHours: e.target.value })}
                placeholder="09:00 - 20:00"
                className="w-full h-10 px-3 rounded-xl border border-gray-300 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Business GSTIN (optional)
                </label>
                <input
                  value={state.workspace.businessGstin || ""}
                  onChange={(e) => updateWorkspace({ businessGstin: e.target.value.toUpperCase() })}
                  placeholder="22AAAAA0000A1Z5"
                  className="w-full h-10 px-3 rounded-xl border border-gray-300 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Booking Deposit ({state.workspace.currency})
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={state.workspace.depositAmountCents ? state.workspace.depositAmountCents / 100 : ""}
                  onChange={(e) =>
                    updateWorkspace({
                      depositAmountCents: Math.max(0, Math.round((Number(e.target.value) || 0) * 100)),
                    })
                  }
                  placeholder="0 (optional)"
                  className="w-full h-10 px-3 rounded-xl border border-gray-300 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Team / Staff Members (comma separated)
              </label>
              <input
                value={(state.workspace.staffMembers ?? []).join(", ")}
                onChange={(e) =>
                  updateWorkspace({
                    staffMembers: e.target.value
                      .split(",")
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
                placeholder="e.g. Asha, Riya, Vikram"
                className="w-full h-10 px-3 rounded-xl border border-gray-300 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1.5">
                Custom Labels (fit any industry)
              </label>
              <div className="grid grid-cols-3 gap-2">
                <input
                  value={getLabels(state.workspace).customerSingular}
                  onChange={(e) =>
                    updateWorkspace({
                      labels: {
                        ...getLabels(state.workspace),
                        customerSingular: e.target.value,
                        customerPlural: e.target.value ? `${e.target.value}s` : "Customers",
                      },
                    })
                  }
                  placeholder="Client / Patient"
                  className="h-9 px-2.5 rounded-lg border border-gray-300 text-xs"
                  title="Customer singular label"
                />
                <input
                  value={getLabels(state.workspace).bookingSingular}
                  onChange={(e) =>
                    updateWorkspace({
                      labels: {
                        ...getLabels(state.workspace),
                        bookingSingular: e.target.value,
                        bookingPlural: e.target.value ? `${e.target.value}s` : "Bookings",
                      },
                    })
                  }
                  placeholder="Booking / Job"
                  className="h-9 px-2.5 rounded-lg border border-gray-300 text-xs"
                  title="Booking singular label"
                />
                <input
                  value={getLabels(state.workspace).staffSingular}
                  onChange={(e) =>
                    updateWorkspace({
                      labels: {
                        ...getLabels(state.workspace),
                        staffSingular: e.target.value,
                      },
                    })
                  }
                  placeholder="Staff / Doctor"
                  className="h-9 px-2.5 rounded-lg border border-gray-300 text-xs"
                  title="Staff singular label"
                />
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-gray-200 p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-gray-900">Full Workspace Backup</div>
              <div className="text-xs text-gray-500">
                Download all customers, bookings, invoices, expenses &amp; templates as JSON.
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const blob = new Blob([JSON.stringify(state, null, 2)], {
                  type: "application/json",
                });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = `${state.workspace.slug}-backup.json`;
                a.click();
                URL.revokeObjectURL(url);
                notify("Exported full workspace backup (JSON)");
              }}
              className="h-9 px-3.5 rounded-xl border border-gray-200 hover:bg-gray-50 text-gray-800 text-xs font-semibold flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Export JSON
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-gray-200 p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-gray-900">Onboarding Wizard</div>
              <div className="text-xs text-gray-500">
                Switch preset for Salon, Clinic, Home Services, or Tutor.
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenOnboarding}
              className="h-9 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <Wand2 className="w-3.5 h-3.5" />
              Run Wizard
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-gray-200 p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-gray-900">Cloud Account (Supabase)</div>
              <div className="text-xs text-gray-500">
                Sign in or create a multi-business account once env keys are set.
              </div>
            </div>
            <Link
              href="/login"
              className="h-9 px-3.5 rounded-xl border border-gray-200 hover:bg-gray-50 text-gray-800 text-xs font-semibold flex items-center gap-1.5"
            >
              <LogIn className="w-3.5 h-3.5" />
              Account
            </Link>
          </div>

          <div className="bg-white rounded-2xl border border-gray-200 p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-gray-900">Demo Data</div>
              <div className="text-xs text-gray-500">
                Restore realistic sample data or start with a clean slate.
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={resetSampleData}
                className="h-9 px-3 rounded-xl border border-gray-200 hover:bg-gray-50 text-xs font-medium flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Sample
              </button>
              <button
                type="button"
                onClick={clearAllData}
                className="h-9 px-3 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-medium"
              >
                Clear All
              </button>
            </div>
          </div>
        </div>
      )}

      {section === "logs" && (
        <div className="space-y-3">
          <div className="flex gap-2 overflow-x-auto pb-1">
            {(["all", "sent", "skipped", "failed"] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setLogFilter(status)}
                className={`h-8 px-3.5 rounded-full text-xs font-medium capitalize border transition ${
                  logFilter === status
                    ? "bg-gray-900 text-white border-gray-900"
                    : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"
                }`}
              >
                {status}
              </button>
            ))}
          </div>
          {state.messageLogs.filter((l) => logFilter === "all" || l.status === logFilter).length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center text-sm text-gray-500">
              No messages in this filter.
            </div>
          ) : (
            state.messageLogs
              .filter((l) => logFilter === "all" || l.status === logFilter)
              .map((log) => {
                const customer = getCustomer(log.customerId);
                return (
                  <div
                    key={log.id}
                    className="bg-white rounded-2xl border border-gray-200 p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-gray-900 flex-wrap">
                        <MessageSquare className="w-3.5 h-3.5 text-[#16a34a]" />
                        {customer?.name ?? "Customer"}
                        <span className="text-[10px] font-medium uppercase px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
                          {log.triggerType.replace(/_/g, " ")}
                        </span>
                        <span
                          className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full ${
                            log.status === "sent"
                              ? "bg-emerald-50 text-emerald-700"
                              : log.status === "failed"
                              ? "bg-rose-50 text-rose-700"
                              : "bg-amber-50 text-amber-700"
                          }`}
                        >
                          {log.status}
                        </span>
                        {log.status === "failed" && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const res = await fetch("/api/whatsapp/send", {
                                  method: "POST",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({
                                    to: customer?.phone || "",
                                    message: log.preview,
                                    idempotencyKey: `retry-${log.id}-${Date.now()}`,
                                  }),
                                });
                                notify(res.ok ? "Retry sent!" : "Retry failed — check API keys");
                              } catch {
                                notify("Could not retry message");
                              }
                            }}
                            className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200 hover:bg-teal-100"
                          >
                            Retry
                          </button>
                        )}
                      </div>
                      <span className="text-[11px] text-gray-400 shrink-0">
                        {formatShortDate(log.sentAt)}, {formatTime(log.sentAt)}
                      </span>
                    </div>
                    <p className="text-xs text-gray-600 line-clamp-2">{log.preview}</p>
                  </div>
                );
              })
          )}
        </div>
      )}
    </div>
  );
}

"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  Home,
  Link2,
  LogIn,
  Moon,
  Plus,
  ReceiptText,
  Settings2,
  Sun,
  Users,
  Sparkles,
} from "lucide-react";
import { useCRM } from "@/lib/store";
import { TodayView } from "./TodayView";
import { BookingsView } from "./BookingsView";
import { CustomersView } from "./CustomersView";
import { InvoicesView } from "./InvoicesView";
import { AutomationsView } from "./AutomationsView";
import { QuickAddModal, type QuickAddMode } from "./QuickAddModal";
import { OnboardingModal } from "./OnboardingModal";
import { PwaManager } from "./PwaManager";

export type AppTab = "today" | "bookings" | "customers" | "invoices" | "automations";

const NAV_ITEMS: { id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "today", label: "Today", icon: Home },
  { id: "bookings", label: "Bookings", icon: CalendarDays },
  { id: "customers", label: "Customers", icon: Users },
  { id: "invoices", label: "Money", icon: ReceiptText },
];

export function AppShell() {
  const { state, hydrated, dataSource, toast, toastAction, notify, followUps, getOrigin } = useCRM();
  const [tab, setTab] = useState<AppTab>("today");
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddMode, setQuickAddMode] = useState<QuickAddMode>("menu");
  const [presetCustomerId, setPresetCustomerId] = useState<string | undefined>(undefined);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);

  // Hydrate dark mode preference
  React.useEffect(() => {
    const saved = window.localStorage.getItem("pocketdesk_theme");
    const isDark = saved === "dark";
    setDarkMode(isDark);
    document.documentElement.classList.toggle("dark", isDark);
  }, []);

  const toggleDarkMode = () => {
    setDarkMode((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle("dark", next);
      window.localStorage.setItem("pocketdesk_theme", next ? "dark" : "light");
      return next;
    });
  };

  // Keyboard shortcut: press `N` to open Quick Add
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        (e.key === "n" || e.key === "N") &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement) &&
        !(e.target instanceof HTMLSelectElement)
      ) {
        e.preventDefault();
        setQuickAddMode("menu");
        setQuickAddOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const openQuickAdd = (mode: QuickAddMode = "menu", customerId?: string) => {
    setQuickAddMode(mode);
    setPresetCustomerId(customerId);
    setQuickAddOpen(true);
  };

  const pendingCount = followUps.filter((f) => !f.alreadySent && !f.optedOut).length;

  const copyBookingLink = async () => {
    const url = `${getOrigin()}/book/${state.workspace.slug}`;
    try {
      await navigator.clipboard.writeText(url);
      notify("Public booking link copied!");
    } catch {
      notify(url);
    }
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#f8f9fa]">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:flex-col md:w-64 md:fixed md:inset-y-0 bg-white border-r border-gray-200 px-4 py-6 z-20">
        <div className="flex items-center gap-2.5 px-2 mb-8">
          <div className="w-9 h-9 rounded-xl bg-teal-700 text-white flex items-center justify-center shadow-xs">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold text-gray-900 truncate">PocketDesk</div>
            <div className="text-[11px] text-gray-500 truncate">{state.workspace.name}</div>
          </div>
        </div>

        <nav className="space-y-1 flex-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                  active
                    ? "bg-teal-50 text-teal-800"
                    : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-5 h-5" />
                  {label}
                </span>
                {id === "today" && pendingCount > 0 && (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-teal-700 text-white">
                    {pendingCount}
                  </span>
                )}
              </button>
            );
          })}

          <div className="pt-4 mt-4 border-t border-gray-100">
            <button
              type="button"
              onClick={() => setTab("automations")}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                tab === "automations"
                  ? "bg-teal-50 text-teal-800"
                  : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
              }`}
            >
              <Settings2 className="w-5 h-5" />
              Automations & Settings
            </button>
          </div>
        </nav>

        <div className="space-y-2 pt-4 border-t border-gray-100">
          <button
            type="button"
            onClick={() => openQuickAdd("menu")}
            className="w-full h-11 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold flex items-center justify-center gap-2 transition shadow-xs"
          >
            <Plus className="w-4 h-4" />
            Quick Add
          </button>
          <button
            type="button"
            onClick={copyBookingLink}
            className="w-full h-10 rounded-xl border border-gray-200 hover:bg-gray-50 text-gray-700 text-xs font-medium flex items-center justify-center gap-1.5 transition"
          >
            <Link2 className="w-3.5 h-3.5" />
            Copy Booking Link
          </button>
          <div className="flex items-center justify-between gap-2 px-1">
            <Link
              href="/login"
              className="flex-1 h-9 rounded-xl text-gray-500 hover:bg-gray-50 hover:text-gray-900 text-xs font-medium flex items-center gap-1.5 px-2 transition"
            >
              <LogIn className="w-3.5 h-3.5" />
              {dataSource === "supabase" ? "Cloud Synced" : "Cloud Sign In"}
            </Link>
            <button
              type="button"
              onClick={toggleDarkMode}
              title={darkMode ? "Switch to light mode" : "Switch to dark mode"}
              className="w-9 h-9 rounded-xl border border-gray-200 hover:bg-gray-50 flex items-center justify-center text-gray-600"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
          <a
            href={`https://github.com/vuggidisaivarshith/microcrm/issues/new?title=${encodeURIComponent(`Feedback from ${state.workspace.name}`)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full h-8 rounded-lg text-[11px] text-gray-400 hover:text-teal-700 hover:bg-gray-50 flex items-center justify-center transition"
          >
            Report Issue / Request Feature
          </a>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:pl-64 flex flex-col min-h-screen">
        {/* Mobile Header */}
        <header className="sticky top-0 z-20 bg-white/90 backdrop-blur-md border-b border-gray-200/80 md:hidden px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-teal-700 text-white flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-gray-900 truncate">
                {state.workspace.name}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label="Toggle dark mode"
              className="w-9 h-9 rounded-full hover:bg-gray-100 flex items-center justify-center text-gray-600"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={copyBookingLink}
              aria-label="Copy booking link"
              className="w-9 h-9 rounded-full hover:bg-gray-100 flex items-center justify-center text-gray-600"
            >
              <Link2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setTab("automations")}
              aria-label="Automations and settings"
              className={`w-9 h-9 rounded-full flex items-center justify-center ${
                tab === "automations"
                  ? "bg-teal-50 text-teal-700"
                  : "hover:bg-gray-100 text-gray-600"
              }`}
            >
              <Settings2 className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 w-full max-w-3xl mx-auto px-4 pt-5 pb-28 md:py-8 md:px-8">
          <PwaManager />
          {!hydrated ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-8 w-44 bg-gray-200 rounded-lg" />
              <div className="grid grid-cols-3 gap-3">
                <div className="h-24 bg-gray-200 rounded-2xl" />
                <div className="h-24 bg-gray-200 rounded-2xl" />
                <div className="h-24 bg-gray-200 rounded-2xl" />
              </div>
              <div className="h-36 bg-gray-200 rounded-2xl" />
            </div>
          ) : (
            <>
              {tab === "today" && <TodayView onNavigate={setTab} />}
              {tab === "bookings" && <BookingsView onNewBooking={() => openQuickAdd("booking")} />}
              {tab === "customers" && (
                <CustomersView
                  onAddCustomer={() => openQuickAdd("customer")}
                  onBookCustomer={(id) => openQuickAdd("booking", id)}
                  onInvoiceCustomer={(id) => openQuickAdd("invoice", id)}
                />
              )}
              {tab === "invoices" && (
                <InvoicesView onNewInvoice={() => openQuickAdd("invoice")} />
              )}
              {tab === "automations" && (
                <AutomationsView onOpenOnboarding={() => setOnboardingOpen(true)} />
              )}
            </>
          )}
        </main>
      </div>

      {/* Floating Quick-Add Button (Mobile) */}
      <button
        type="button"
        onClick={() => openQuickAdd("menu")}
        aria-label="Quick Add"
        className="md:hidden fixed right-4 bottom-20 z-30 w-14 h-14 rounded-full bg-teal-700 hover:bg-teal-800 text-white shadow-lg shadow-teal-900/20 flex items-center justify-center transition active:scale-95"
      >
        <Plus className="w-6 h-6" />
      </button>

      {/* Mobile Bottom Navigation (4 tabs max for thumb comfort) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-20 bg-white border-t border-gray-200 px-2 pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-4 h-16">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition ${
                  active ? "text-teal-700" : "text-gray-500"
                }`}
              >
                <Icon className="w-5 h-5" />
                <span>{label}</span>
                {id === "today" && pendingCount > 0 && (
                  <span className="absolute top-2 right-[28%] w-2 h-2 rounded-full bg-rose-500" />
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Quick Add Slide-up Sheet */}
      <QuickAddModal
        open={quickAddOpen}
        initialMode={quickAddMode}
        presetCustomerId={presetCustomerId}
        onClose={() => setQuickAddOpen(false)}
      />

      {/* Vertical Onboarding Wizard */}
      <OnboardingModal
        open={onboardingOpen}
        onClose={() => setOnboardingOpen(false)}
      />

      {/* Toast Notification with Optional Undo Action */}
      {toast && (
        <div className="fixed left-1/2 -translate-x-1/2 bottom-24 md:bottom-6 z-50 px-4 py-2.5 rounded-full bg-gray-900 text-white text-xs font-medium shadow-lg flex items-center gap-3 whitespace-nowrap">
          <span>{toast}</span>
          {toastAction && (
            <button
              type="button"
              onClick={toastAction.onClick}
              className="text-teal-300 hover:text-teal-200 font-bold underline underline-offset-2"
            >
              {toastAction.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

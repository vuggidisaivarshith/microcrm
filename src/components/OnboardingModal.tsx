"use client";

import React, { useState } from "react";
import {
  Briefcase,
  CheckCircle2,
  GraduationCap,
  Scissors,
  Sparkles,
  Stethoscope,
  X,
} from "lucide-react";
import { useCRM } from "@/lib/store";
import { VERTICAL_PRESETS } from "@/lib/verticals";
import type { Workspace } from "@/lib/types";

interface OnboardingModalProps {
  open: boolean;
  onClose: () => void;
}

const ICONS: Record<Workspace["businessType"], React.ComponentType<{ className?: string }>> = {
  salon: Scissors,
  clinic: Stethoscope,
  home_services: Briefcase,
  tutor: GraduationCap,
  other: Sparkles,
};

export function OnboardingModal({ open, onClose }: OnboardingModalProps) {
  const { state, applyVerticalPreset } = useCRM();
  const [step, setStep] = useState<1 | 2>(1);
  const [selectedType, setSelectedType] = useState<Workspace["businessType"]>(
    state.workspace.businessType === "other" ? "salon" : state.workspace.businessType
  );
  const [businessName, setBusinessName] = useState(state.workspace.name);
  const [phone, setPhone] = useState(state.workspace.phone);
  const [currency, setCurrency] = useState<Workspace["currency"]>(state.workspace.currency);
  const [workingHours, setWorkingHours] = useState(state.workspace.workingHours);

  if (!open) return null;

  const activePreset = VERTICAL_PRESETS.find((v) => v.id === selectedType) ?? VERTICAL_PRESETS[0];

  const handleFinish = (e: React.FormEvent) => {
    e.preventDefault();
    applyVerticalPreset({
      businessType: selectedType,
      businessName,
      phone,
      currency,
      workingHours,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl p-5 sm:p-6 pb-7 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-teal-700">
              Setup · Step {step} of 2
            </span>
            <h2 className="text-xl font-bold text-gray-900 mt-0.5">
              {step === 1 ? "Pick your business type" : "Customize your workspace"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close setup wizard"
            className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-600"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {step === 1 ? (
          <div className="space-y-3">
            <p className="text-xs text-gray-500">
              We&apos;ll load tailored services and WhatsApp reminder templates automatically.
            </p>
            <div className="grid sm:grid-cols-2 gap-2.5">
              {VERTICAL_PRESETS.map((preset) => {
                const Icon = ICONS[preset.id];
                const active = selectedType === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setSelectedType(preset.id);
                      setWorkingHours(preset.defaultHours);
                      if (!businessName.trim()) setBusinessName(preset.sampleName);
                    }}
                    className={`p-4 rounded-2xl border text-left transition ${
                      active
                        ? "border-teal-700 bg-teal-50/70 ring-1 ring-teal-700"
                        : "border-gray-200 hover:border-gray-300"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                          active ? "bg-teal-700 text-white" : "bg-gray-100 text-gray-600"
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      {active && <CheckCircle2 className="w-4 h-4 text-teal-700" />}
                    </div>
                    <div className="font-semibold text-sm text-gray-900">{preset.label}</div>
                    <div className="text-[11px] text-gray-500 mt-0.5 leading-snug">
                      {preset.tagline}
                    </div>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setStep(2)}
              className="w-full h-11 mt-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm transition"
            >
              Continue with {activePreset.label}
            </button>
          </div>
        ) : (
          <form onSubmit={handleFinish} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Business Name</label>
              <input
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder={activePreset.sampleName}
                className="w-full h-11 px-3 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Business Phone
                </label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98201 55410"
                  className="w-full h-11 px-3 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Currency</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as Workspace["currency"])}
                  className="w-full h-11 px-3 rounded-xl border border-gray-300 bg-white text-sm"
                >
                  <option value="INR">INR (₹)</option>
                  <option value="USD">USD ($)</option>
                  <option value="GBP">GBP (£)</option>
                  <option value="EUR">EUR (€)</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Working Hours (24h format)
              </label>
              <input
                value={workingHours}
                onChange={(e) => setWorkingHours(e.target.value)}
                placeholder="09:00 - 20:00"
                className="w-full h-11 px-3 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
            <div className="p-3 rounded-xl bg-teal-50 border border-teal-100 text-xs text-teal-900">
              <span className="font-semibold">Includes:</span> {activePreset.services.length}{" "}
              ready-to-use services &amp; tailored WhatsApp templates for {activePreset.label}.
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="h-11 px-4 rounded-xl border border-gray-200 hover:bg-gray-50 text-xs font-semibold text-gray-700"
              >
                Back
              </button>
              <button
                type="submit"
                className="flex-1 h-11 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm transition"
              >
                Apply Preset &amp; Start
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

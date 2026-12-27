import type { RecurrenceCadence, Workspace, WorkspaceLabels } from "./types";

const CURRENCY_LOCALE: Record<Workspace["currency"], string> = {
  INR: "en-IN",
  USD: "en-US",
  GBP: "en-GB",
  EUR: "de-DE",
};

export function formatMoney(amountCents: number, currency: Workspace["currency"] = "INR"): string {
  const value = amountCents / 100;
  try {
    return new Intl.NumberFormat(CURRENCY_LOCALE[currency] || "en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: value % 1 === 0 ? 0 : 2,
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(0)}`;
  }
}

export function normalizePhoneForWhatsApp(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  // Assume India (+91) if 10-digit local number provided without country code
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const clean = normalizePhoneForWhatsApp(phone);
  return `https://wa.me/${clean}?text=${encodeURIComponent(message)}`;
}

export function buildSmsUrl(phone: string, message: string): string {
  const clean = phone.replace(/\s+/g, "");
  return `sms:${clean}?body=${encodeURIComponent(message)}`;
}

export function renderTemplate(
  template: string,
  vars: Record<string, string | undefined>
): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => {
    const val = vars[key];
    return val !== undefined && val !== "" ? val : match;
  });
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export function formatDateWithDay(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
}

export function formatTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function toLocalDateInputValue(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function toLocalDateTimeInputValue(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function isWithinQuietHours(
  startHHMM: string,
  endHHMM: string,
  now: Date = new Date(),
  timezone?: string
): boolean {
  const [sh, sm] = startHHMM.split(":").map(Number);
  const [eh, em] = endHHMM.split(":").map(Number);

  let hours = now.getHours();
  let minutes = now.getMinutes();

  if (timezone) {
    try {
      const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: timezone,
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).formatToParts(now);
      hours = Number(parts.find((p) => p.type === "hour")?.value ?? hours);
      minutes = Number(parts.find((p) => p.type === "minute")?.value ?? minutes);
      if (hours === 24) hours = 0;
    } catch {
      // Fallback to local clock if timezone identifier is invalid
    }
  }

  const cur = hours * 60 + minutes;
  const start = (sh || 0) * 60 + (sm || 0);
  const end = (eh || 0) * 60 + (em || 0);
  if (start === end) return false;
  if (start < end) return cur >= start && cur < end;
  // Overnight quiet window (e.g., 21:00 to 08:00)
  return cur >= start || cur < end;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "my-business";
}

export function parseWorkingHours(workingHours: string): { startMin: number; endMin: number } {
  const match = workingHours.match(/(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})/);
  if (!match) return { startMin: 9 * 60, endMin: 20 * 60 };
  const startMin = Number(match[1]) * 60 + Number(match[2]);
  const endMin = Number(match[3]) * 60 + Number(match[4]);
  if (endMin <= startMin) return { startMin: 9 * 60, endMin: 20 * 60 };
  return { startMin, endMin };
}

export interface TimeSlot {
  iso: string;
  label: string;
  available: boolean;
}

export function generateAvailableSlots(
  date: Date,
  durationMin: number,
  workingHours: string,
  existingBookings: { startAt: string; endAt: string; status: string }[],
  stepMin = 30
): TimeSlot[] {
  const { startMin, endMin } = parseWorkingHours(workingHours);
  const slots: TimeSlot[] = [];
  const nowMs = Date.now();

  for (let m = startMin; m + durationMin <= endMin; m += stepMin) {
    const slotStart = new Date(date);
    slotStart.setHours(Math.floor(m / 60), m % 60, 0, 0);
    const slotEnd = new Date(slotStart.getTime() + durationMin * 60000);

    // Hide past slots (with 15-min buffer)
    if (slotStart.getTime() < nowMs + 15 * 60000) continue;

    const overlaps = existingBookings.some((bk) => {
      if (bk.status === "cancelled") return false;
      const bStart = new Date(bk.startAt).getTime();
      const bEnd = new Date(bk.endAt).getTime();
      return slotStart.getTime() < bEnd && slotEnd.getTime() > bStart;
    });

    slots.push({
      iso: slotStart.toISOString(),
      label: slotStart.toLocaleTimeString("en-IN", {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      }),
      available: !overlaps,
    });
  }

  return slots;
}

export function hasBookingOverlap(
  startAtIso: string,
  durationMin: number,
  existingBookings: {
    id: string;
    startAt: string;
    endAt: string;
    status: string;
    staffName?: string;
  }[],
  ignoreBookingId?: string,
  staffName?: string
): boolean {
  const startMs = new Date(startAtIso).getTime();
  const endMs = startMs + durationMin * 60000;
  const normalizedStaff = staffName?.trim().toLowerCase() || "";
  return existingBookings.some((bk) => {
    if (bk.status === "cancelled" || bk.id === ignoreBookingId) return false;
    // Different staff members can work simultaneously with zero conflict
    if (normalizedStaff && bk.staffName && bk.staffName.trim().toLowerCase() !== normalizedStaff) {
      return false;
    }
    const bStart = new Date(bk.startAt).getTime();
    const bEnd = new Date(bk.endAt).getTime();
    return startMs < bEnd && endMs > bStart;
  });
}

export function getWeekDays(anchor: Date): Date[] {
  const start = new Date(anchor);
  start.setHours(0, 0, 0, 0);
  const day = start.getDay(); // 0 = Sun
  const diffToMon = day === 0 ? -6 : 1 - day;
  start.setDate(start.getDate() + diffToMon);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return d;
  });
}

const FALLBACK_LABELS: WorkspaceLabels = {
  customerSingular: "Customer",
  customerPlural: "Customers",
  bookingSingular: "Booking",
  bookingPlural: "Bookings",
  staffSingular: "Staff",
};

export function getLabels(workspace?: Partial<Workspace>): WorkspaceLabels {
  return {
    customerSingular: workspace?.labels?.customerSingular?.trim() || FALLBACK_LABELS.customerSingular,
    customerPlural: workspace?.labels?.customerPlural?.trim() || FALLBACK_LABELS.customerPlural,
    bookingSingular: workspace?.labels?.bookingSingular?.trim() || FALLBACK_LABELS.bookingSingular,
    bookingPlural: workspace?.labels?.bookingPlural?.trim() || FALLBACK_LABELS.bookingPlural,
    staffSingular: workspace?.labels?.staffSingular?.trim() || FALLBACK_LABELS.staffSingular,
  };
}

export function generateRescheduleToken(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36).slice(-4);
  return `mng-${ts}${rand}`;
}

export function isWithinRescheduleCutoff(
  startAtIso: string,
  cutoffHours = 2,
  now: Date = new Date()
): boolean {
  const diffMs = new Date(startAtIso).getTime() - now.getTime();
  return diffMs < cutoffHours * 3600 * 1000;
}

export function generateRecurringDates(
  startAtIso: string,
  cadence: RecurrenceCadence = "none"
): string[] {
  const base = new Date(startAtIso);
  if (cadence === "none") return [base.toISOString()];

  const count = cadence === "monthly" ? 3 : 4;
  return Array.from({ length: count }, (_, idx) => {
    const dt = new Date(base);
    if (cadence === "weekly") dt.setDate(base.getDate() + idx * 7);
    else if (cadence === "biweekly") dt.setDate(base.getDate() + idx * 14);
    else if (cadence === "monthly") dt.setMonth(base.getMonth() + idx);
    return dt.toISOString();
  });
}


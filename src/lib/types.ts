export type CustomerStatus = "lead" | "booked" | "done" | "repeat";

export type BookingStatus = "confirmed" | "completed" | "cancelled" | "no_show";

export type InvoiceStatus = "draft" | "sent" | "paid" | "overdue";

export type TemplateTrigger =
  | "booking_confirmation"
  | "reminder_24h"
  | "post_visit_review"
  | "invoice_due"
  | "win_back_30d"
  | "no_show_recovery";

export type MessageChannel = "whatsapp" | "sms";

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  businessType: "salon" | "clinic" | "home_services" | "tutor" | "other";
  phone: string;
  currency: "INR" | "USD" | "GBP" | "EUR";
  timezone: string;
  upiId: string;
  googleReviewUrl: string;
  quietHoursStart: string; // "21:00"
  quietHoursEnd: string;   // "08:00"
  workingHours: string;    // "09:00 - 20:00"
}

export interface Service {
  id: string;
  workspaceId: string;
  name: string;
  durationMin: number;
  priceCents: number;
  active: boolean;
}

export interface Customer {
  id: string;
  workspaceId: string;
  name: string;
  phone: string;
  status: CustomerStatus;
  tags: string[];
  notes: string;
  optedOut: boolean;
  lastVisitAt: string | null;
  createdAt: string;
}

export interface Booking {
  id: string;
  workspaceId: string;
  customerId: string;
  serviceId: string;
  startAt: string;
  endAt: string;
  status: BookingStatus;
  notes: string;
  source: "owner" | "public_link";
  createdAt: string;
}

export interface InvoiceItem {
  label: string;
  qty: number;
  unitPriceCents: number;
}

export interface Invoice {
  id: string;
  workspaceId: string;
  customerId: string;
  bookingId: string | null;
  invoiceNumber: string;
  items: InvoiceItem[];
  taxRatePct?: number;
  amountCents: number;
  status: InvoiceStatus;
  dueDate: string; // YYYY-MM-DD
  paymentUrl?: string | null;
  createdAt: string;
  paidAt: string | null;
}

export interface MessageTemplate {
  id: string;
  trigger: TemplateTrigger;
  label: string;
  description: string;
  channel: MessageChannel;
  enabled: boolean;
  body: string;
}

export interface MessageLog {
  id: string;
  workspaceId: string;
  customerId: string;
  channel: MessageChannel;
  triggerType: TemplateTrigger | "manual";
  status: "sent" | "skipped" | "failed";
  idempotencyKey: string;
  preview: string;
  sentAt: string;
}

export interface FollowUpItem {
  id: string; // idempotency key
  customerId: string;
  customerName: string;
  customerPhone: string;
  trigger: TemplateTrigger;
  triggerLabel: string;
  priority: "high" | "medium" | "low";
  reason: string;
  message: string;
  optedOut: boolean;
  alreadySent: boolean;
  bookingId?: string;
  invoiceId?: string;
}

export interface CRMState {
  workspace: Workspace;
  services: Service[];
  customers: Customer[];
  bookings: Booking[];
  invoices: Invoice[];
  templates: MessageTemplate[];
  messageLogs: MessageLog[];
}

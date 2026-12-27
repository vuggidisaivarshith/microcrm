import type { CRMState } from "./types";
import { toLocalDateInputValue } from "./format";

function hoursFromNow(h: number): string {
  return new Date(Date.now() + h * 3600 * 1000).toISOString();
}

function daysFromNow(d: number, hour = 11, min = 0): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + d);
  dt.setHours(hour, min, 0, 0);
  return dt.toISOString();
}

function dateOffset(days: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + days);
  return toLocalDateInputValue(dt);
}

export function createSeedState(): CRMState {
  const workspaceId = "ws-glow-studio";
  const now = new Date();
  const todayAt = (hour: number, min = 0) => {
    const dt = new Date(now);
    dt.setHours(hour, min, 0, 0);
    return dt.toISOString();
  };

  return {
    workspace: {
      id: workspaceId,
      name: "Glow Studio Salon",
      slug: "glow-studio",
      businessType: "salon",
      phone: "+91 98201 55410",
      currency: "INR",
      timezone: "Asia/Kolkata",
      upiId: "glowstudio@upi",
      googleReviewUrl: "https://g.page/r/glow-studio/review",
      quietHoursStart: "21:00",
      quietHoursEnd: "08:00",
      workingHours: "09:30 - 20:30",
    },
    services: [
      {
        id: "svc-haircut",
        workspaceId,
        name: "Haircut & Styling",
        durationMin: 45,
        priceCents: 60000,
        active: true,
      },
      {
        id: "svc-facial",
        workspaceId,
        name: "Hydra Glow Facial",
        durationMin: 60,
        priceCents: 180000,
        active: true,
      },
      {
        id: "svc-color",
        workspaceId,
        name: "Root Touch-up & Spa",
        durationMin: 90,
        priceCents: 240000,
        active: true,
      },
      {
        id: "svc-mani",
        workspaceId,
        name: "Gel Manicure",
        durationMin: 45,
        priceCents: 95000,
        active: true,
      },
    ],
    customers: [
      {
        id: "cust-priya",
        workspaceId,
        name: "Priya Sharma",
        phone: "+91 98765 43210",
        status: "booked",
        tags: ["VIP", "Regular"],
        notes: "Prefers afternoon slots and ammonia-free color.",
        optedOut: false,
        lastVisitAt: daysFromNow(-18),
        createdAt: daysFromNow(-90),
      },
      {
        id: "cust-rohan",
        workspaceId,
        name: "Rohan Mehta",
        phone: "+91 98220 11223",
        status: "repeat",
        tags: ["Regular"],
        notes: "Comes in every 4 weeks for haircut.",
        optedOut: false,
        lastVisitAt: daysFromNow(-34),
        createdAt: daysFromNow(-120),
      },
      {
        id: "cust-ananya",
        workspaceId,
        name: "Ananya Verma",
        phone: "+91 97111 88990",
        status: "done",
        tags: ["New"],
        notes: "Asked about bridal package for next month.",
        optedOut: false,
        lastVisitAt: hoursFromNow(-3),
        createdAt: daysFromNow(-12),
      },
      {
        id: "cust-karan",
        workspaceId,
        name: "Karan Nair",
        phone: "+91 99001 66778",
        status: "booked",
        tags: ["Corporate"],
        notes: "Invoice pending from last week's spa session.",
        optedOut: false,
        lastVisitAt: daysFromNow(-5),
        createdAt: daysFromNow(-45),
      },
      {
        id: "cust-meera",
        workspaceId,
        name: "Meera Iyer",
        phone: "+91 98450 22334",
        status: "lead",
        tags: ["Instagram"],
        notes: "Inquired about Hydra Glow Facial price on WhatsApp.",
        optedOut: false,
        lastVisitAt: null,
        createdAt: daysFromNow(-2),
      },
      {
        id: "cust-dev",
        workspaceId,
        name: "Dev Patel",
        phone: "+91 98989 44556",
        status: "done",
        tags: ["No Promo"],
        notes: "Walk-in client. Requested no promotional texts.",
        optedOut: true,
        lastVisitAt: daysFromNow(-40),
        createdAt: daysFromNow(-60),
      },
    ],
    bookings: [
      {
        id: "bk-1",
        workspaceId,
        customerId: "cust-ananya",
        serviceId: "svc-facial",
        startAt: todayAt(11, 0),
        endAt: todayAt(12, 0),
        status: "completed",
        notes: "Loved the serum finish.",
        source: "owner",
        createdAt: daysFromNow(-2),
      },
      {
        id: "bk-2",
        workspaceId,
        customerId: "cust-priya",
        serviceId: "svc-color",
        startAt: todayAt(16, 30),
        endAt: todayAt(18, 0),
        status: "confirmed",
        notes: "Prepare warm brown shade.",
        source: "public_link",
        createdAt: daysFromNow(-1),
      },
      {
        id: "bk-3",
        workspaceId,
        customerId: "cust-karan",
        serviceId: "svc-haircut",
        startAt: daysFromNow(1, 12, 0),
        endAt: daysFromNow(1, 12, 45),
        status: "confirmed",
        notes: "Quick trim before travel.",
        source: "owner",
        createdAt: hoursFromNow(-6),
      },
      {
        id: "bk-4",
        workspaceId,
        customerId: "cust-meera",
        serviceId: "svc-mani",
        startAt: daysFromNow(1, 15, 0),
        endAt: daysFromNow(1, 15, 45),
        status: "confirmed",
        notes: "First visit from booking link.",
        source: "public_link",
        createdAt: hoursFromNow(-4),
      },
    ],
    invoices: [
      {
        id: "inv-101",
        workspaceId,
        customerId: "cust-karan",
        bookingId: null,
        invoiceNumber: "INV-101",
        items: [{ label: "Root Touch-up & Spa", qty: 1, unitPriceCents: 240000 }],
        amountCents: 240000,
        status: "overdue",
        dueDate: dateOffset(-3),
        createdAt: daysFromNow(-6),
        paidAt: null,
      },
      {
        id: "inv-102",
        workspaceId,
        customerId: "cust-ananya",
        bookingId: "bk-1",
        invoiceNumber: "INV-102",
        items: [{ label: "Hydra Glow Facial", qty: 1, unitPriceCents: 180000 }],
        amountCents: 180000,
        status: "sent",
        dueDate: dateOffset(0),
        createdAt: hoursFromNow(-2),
        paidAt: null,
      },
      {
        id: "inv-103",
        workspaceId,
        customerId: "cust-priya",
        bookingId: null,
        invoiceNumber: "INV-103",
        items: [
          { label: "Haircut & Styling", qty: 1, unitPriceCents: 60000 },
          { label: "Gel Manicure", qty: 1, unitPriceCents: 95000 },
        ],
        amountCents: 155000,
        status: "paid",
        dueDate: dateOffset(-18),
        createdAt: daysFromNow(-18),
        paidAt: daysFromNow(-18),
      },
    ],
    templates: [
      {
        id: "tpl-confirm",
        trigger: "booking_confirmation",
        label: "Booking Confirmation",
        description: "Sent immediately when a slot is booked.",
        channel: "whatsapp",
        enabled: true,
        body: "Hi {name}! Your {service} at {business} is confirmed for {date} at {time}. Reply here if you need to reschedule.",
      },
      {
        id: "tpl-24h",
        trigger: "reminder_24h",
        label: "24h / Same-Day Reminder",
        description: "Reduces no-shows before upcoming appointments.",
        channel: "whatsapp",
        enabled: true,
        body: "Reminder: Hi {name}, we look forward to seeing you at {business} for {service} on {date} at {time}.",
      },
      {
        id: "tpl-review",
        trigger: "post_visit_review",
        label: "Post-Visit Review Request",
        description: "Collect 5-star Google reviews after a completed visit.",
        channel: "whatsapp",
        enabled: true,
        body: "Thank you for visiting {business}, {name}! If you loved your {service}, a quick review means a lot to us: {link}",
      },
      {
        id: "tpl-invoice",
        trigger: "invoice_due",
        label: "Invoice Due / Overdue Nudge",
        description: "Friendly payment reminder with shareable invoice link.",
        channel: "whatsapp",
        enabled: true,
        body: "Hi {name}, a friendly reminder from {business}: invoice {invoice} for {amount} is due ({dueDate}). View & pay here: {link}",
      },
      {
        id: "tpl-winback",
        trigger: "win_back_30d",
        label: "30-Day Win-Back Nudge",
        description: "Bring repeat clients back who haven't visited in 30+ days.",
        channel: "whatsapp",
        enabled: true,
        body: "Hi {name}, we miss you at {business}! It's been a month since your last visit. Book your next slot in 10 seconds: {link}",
      },
      {
        id: "tpl-noshow",
        trigger: "no_show_recovery",
        label: "No-Show Recovery",
        description: "Polite message sent after a missed appointment to rebook.",
        channel: "whatsapp",
        enabled: true,
        body: "Hi {name}, sorry we missed you for your {service} at {business} today! No worries—pick a new time here whenever you're ready: {link}",
      },
    ],
    messageLogs: [
      {
        id: "log-1",
        workspaceId,
        customerId: "cust-priya",
        channel: "whatsapp",
        triggerType: "booking_confirmation",
        status: "sent",
        idempotencyKey: "confirm-bk-2",
        preview: "Hi Priya Sharma! Your Root Touch-up & Spa at Glow Studio Salon is confirmed...",
        sentAt: daysFromNow(-1),
      },
    ],
  };
}

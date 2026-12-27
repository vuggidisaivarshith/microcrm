# PocketDesk — Lightweight Micro-CRM for Local Businesses

A clean, mobile-first Micro-CRM PWA focused on **automated WhatsApp/SMS follow-ups, booking schedules, and invoice reminders**. Built for salons, clinics, home service pros, and tutors who find enterprise CRMs bloated and expensive.

## Features

- **Today's Action Feed:** Live follow-up queue (upcoming reminders, overdue invoices, post-visit reviews, 30-day win-backs) with 1-tap WhatsApp/SMS sending and quiet-hours protection.
- **Bookings & Self-Booking Link:** Interactive Day/Week/List agenda, overlap conflict detection, reschedule/rebook sheet, and a slot-aware public booking page at `/book/[slug]`.
- **Phone-First Customers:** Instant search, status pills (`Lead` → `Booked` → `Done` → `Repeat`), opt-out toggle, CSV export, and **CSV import** with duplicate detection.
- **Money & Payment Links:** Multi-item invoice builder with optional GST/tax, collection progress bar, printable `/invoice/[id]` page, UPI deep-link button, and Razorpay payment link integration.
- **Automations & Templates:** Editable WhatsApp/SMS templates with clickable variable chips, live preview, delivery log filters, and a cron-ready `/api/automations/run` endpoint.
- **Vertical Onboarding Wizard:** 2-step setup presets for **Salon & Spa**, **Clinic & Dental**, **Home Services**, and **Tutor & Coach**.
- **PWA & Offline Shell:** Installable web app manifest, service worker (`public/sw.js`), and install prompt banner.

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. It runs immediately in local demo mode with sample data persisted in `localStorage`.

## Production Setup (Optional)

1. Copy `.env.example` to `.env.local` and fill in your credentials.
2. Run `supabase/schema.sql` in the **Supabase SQL Editor** for multi-business Auth & RLS.
3. Point webhooks to:
   - WhatsApp Business Cloud API: `/api/webhooks/whatsapp`
   - Razorpay / Stripe: `/api/webhooks/payments`
4. Deploy to **Vercel** — `vercel.json` automatically configures the scheduled cron job for `/api/automations/run`.

## API Routes

| Route | Purpose |
| :--- | :--- |
| `POST /api/whatsapp/send` | Sends via Meta Cloud API (graceful `wa.me` fallback) |
| `GET / POST /api/webhooks/whatsapp` | Verification handshake & `STOP` opt-out handling |
| `POST /api/payments/link` | Creates Razorpay payment link (UPI deep-link fallback) |
| `POST /api/webhooks/payments` | Marks invoices `paid` from Razorpay/Stripe webhooks |
| `POST /api/automations/run` | Cron-ready queue runner with quiet-hours & idempotency |

import test from "node:test";
import assert from "node:assert/strict";
import {
  generateAvailableSlots,
  hasBookingOverlap,
  isWithinQuietHours,
  normalizePhoneForWhatsApp,
  parseWorkingHours,
  renderTemplate,
  slugify,
} from "../format.ts";

test("normalizePhoneForWhatsApp prefixes 10-digit numbers with 91", () => {
  assert.equal(normalizePhoneForWhatsApp("9876543210"), "919876543210");
  assert.equal(normalizePhoneForWhatsApp("+91 98765-43210"), "919876543210");
  assert.equal(normalizePhoneForWhatsApp("+1 415 555 0100"), "14155550100");
});

test("renderTemplate replaces variables and leaves unknown placeholders intact", () => {
  const out = renderTemplate("Hi {name}, see you at {business} on {missing}.", {
    name: "Priya",
    business: "Glow Studio",
  });
  assert.equal(out, "Hi Priya, see you at Glow Studio on {missing}.");
});

test("isWithinQuietHours handles overnight windows correctly", () => {
  const lateNight = new Date("2026-12-27T22:30:00");
  const earlyMorning = new Date("2026-12-27T06:45:00");
  const daytime = new Date("2026-12-27T14:00:00");

  assert.equal(isWithinQuietHours("21:00", "08:00", lateNight), true);
  assert.equal(isWithinQuietHours("21:00", "08:00", earlyMorning), true);
  assert.equal(isWithinQuietHours("21:00", "08:00", daytime), false);
});

test("parseWorkingHours parses range or falls back to 09:00-20:00", () => {
  assert.deepEqual(parseWorkingHours("09:30 - 18:30"), { startMin: 570, endMin: 1110 });
  assert.deepEqual(parseWorkingHours("invalid"), { startMin: 540, endMin: 1200 });
});

test("hasBookingOverlap detects overlapping slots and ignores cancelled/self", () => {
  const existing = [
    {
      id: "bk-1",
      startAt: "2026-12-28T10:00:00.000Z",
      endAt: "2026-12-28T11:00:00.000Z",
      status: "confirmed",
    },
    {
      id: "bk-2",
      startAt: "2026-12-28T12:00:00.000Z",
      endAt: "2026-12-28T13:00:00.000Z",
      status: "cancelled",
    },
  ];
  assert.equal(hasBookingOverlap("2026-12-28T10:30:00.000Z", 30, existing), true);
  assert.equal(hasBookingOverlap("2026-12-28T11:00:00.000Z", 30, existing), false);
  assert.equal(hasBookingOverlap("2026-12-28T12:15:00.000Z", 30, existing), false);
  assert.equal(hasBookingOverlap("2026-12-28T10:30:00.000Z", 30, existing, "bk-1"), false);
});

test("generateAvailableSlots blocks overlapping slots for future dates", () => {
  const futureDay = new Date();
  futureDay.setDate(futureDay.getDate() + 3);
  futureDay.setHours(0, 0, 0, 0);

  const busyStart = new Date(futureDay);
  busyStart.setHours(10, 0, 0, 0);
  const busyEnd = new Date(futureDay);
  busyEnd.setHours(11, 0, 0, 0);

  const slots = generateAvailableSlots(futureDay, 30, "09:00 - 12:00", [
    { startAt: busyStart.toISOString(), endAt: busyEnd.toISOString(), status: "confirmed" },
  ]);
  const unavailable = slots.filter((s) => !s.available);
  assert.equal(unavailable.length, 2); // 10:00 and 10:30 blocked
});

test("slugify cleans business names", () => {
  assert.equal(slugify("Glow Studio & Spa!"), "glow-studio-spa");
});

test("isWithinQuietHours evaluates against explicit workspace timezone", () => {
  // 16:00 UTC is 21:30 IST (quiet hours in Asia/Kolkata: 21:00-08:00)
  const utcAfternoon = new Date("2026-12-27T16:00:00.000Z");
  assert.equal(isWithinQuietHours("21:00", "08:00", utcAfternoon, "Asia/Kolkata"), true);
  assert.equal(isWithinQuietHours("21:00", "08:00", utcAfternoon, "UTC"), false);
});

test("hasBookingOverlap allows simultaneous bookings for different staff members", () => {
  const existing = [
    {
      id: "bk-1",
      startAt: "2026-12-28T10:00:00.000Z",
      endAt: "2026-12-28T11:00:00.000Z",
      status: "confirmed",
      staffName: "Asha",
    },
  ];
  assert.equal(
    hasBookingOverlap("2026-12-28T10:15:00.000Z", 30, existing, undefined, "Riya"),
    false
  );
  assert.equal(
    hasBookingOverlap("2026-12-28T10:15:00.000Z", 30, existing, undefined, "Asha"),
    true
  );
});

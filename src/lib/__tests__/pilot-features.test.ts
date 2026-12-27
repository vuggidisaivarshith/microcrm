import test from "node:test";
import assert from "node:assert/strict";
import {
  generateRecurringDates,
  generateRescheduleToken,
  getLabels,
  isWithinRescheduleCutoff,
} from "../format.ts";

test("getLabels returns universal defaults and respects custom business labels", () => {
  const defaults = getLabels(undefined);
  assert.equal(defaults.customerSingular, "Customer");
  assert.equal(defaults.bookingPlural, "Bookings");

  const clinic = getLabels({
    labels: {
      customerSingular: "Patient",
      customerPlural: "Patients",
      bookingSingular: "Appointment",
      bookingPlural: "Appointments",
      staffSingular: "Doctor",
    },
  });
  assert.equal(clinic.customerSingular, "Patient");
  assert.equal(clinic.staffSingular, "Doctor");
});

test("generateRecurringDates generates accurate weekly, biweekly, and monthly series", () => {
  const base = "2026-12-27T10:00:00.000Z";
  assert.equal(generateRecurringDates(base, "none").length, 1);

  const weekly = generateRecurringDates(base, "weekly");
  assert.equal(weekly.length, 4);
  assert.equal(
    new Date(weekly[1]).getTime() - new Date(weekly[0]).getTime(),
    7 * 24 * 3600 * 1000
  );

  const biweekly = generateRecurringDates(base, "biweekly");
  assert.equal(biweekly.length, 4);
  assert.equal(
    new Date(biweekly[1]).getTime() - new Date(biweekly[0]).getTime(),
    14 * 24 * 3600 * 1000
  );

  const monthly = generateRecurringDates(base, "monthly");
  assert.equal(monthly.length, 3);
  assert.equal(new Date(monthly[1]).getMonth(), 0); // January
});

test("generateRescheduleToken produces unique URL-safe tokens", () => {
  const a = generateRescheduleToken();
  const b = generateRescheduleToken();
  assert.match(a, /^mng-[a-z0-9]+$/);
  assert.notEqual(a, b);
});

test("isWithinRescheduleCutoff blocks changes inside the cutoff window", () => {
  const now = new Date("2026-12-27T10:00:00.000Z");
  assert.equal(isWithinRescheduleCutoff("2026-12-27T11:30:00.000Z", 2, now), true);
  assert.equal(isWithinRescheduleCutoff("2026-12-27T13:00:00.000Z", 2, now), false);
});

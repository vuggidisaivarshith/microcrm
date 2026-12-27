import crypto from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { parseCsvContacts } from "../csv.ts";
import { verifyRazorpaySignature, verifyStripeSignature } from "../webhooks.ts";

test("parseCsvContacts handles quoted commas, tags, and duplicate phones", () => {
  const csv = [
    "Name,Phone,Tags,Notes",
    '"Sharma, Priya",+91 98765 43210,"VIP; Regular","Prefers morning slots, tea"',
    'Duplicate User,9876543210,New,"Should be skipped"',
    'Rohan Mehta,+91 98220 11223,Walk-in,"Needs trim"',
  ].join("\n");

  const res = parseCsvContacts(csv, []);
  assert.equal(res.error, undefined);
  assert.equal(res.contacts.length, 2);
  assert.equal(res.skippedDuplicates, 1);
  assert.equal(res.contacts[0].name, "Sharma, Priya");
  assert.deepEqual(res.contacts[0].tags, ["VIP", "Regular"]);
  assert.equal(res.contacts[0].notes, "Prefers morning slots, tea");
});

test("parseCsvContacts returns clear error when required columns are missing", () => {
  const res = parseCsvContacts("Email,City\na@b.com,Mumbai");
  assert.match(res.error ?? "", /Name and Phone/);
  assert.equal(res.contacts.length, 0);
});

test("verifyRazorpaySignature accepts valid HMAC and rejects tampered payload", () => {
  const secret = "rzp_test_secret";
  const body = JSON.stringify({ event: "payment_link.paid", id: "plink_123" });
  const validSig = crypto.createHmac("sha256", secret).update(body).digest("hex");

  assert.equal(verifyRazorpaySignature(body, validSig, secret), true);
  assert.equal(verifyRazorpaySignature(body + "x", validSig, secret), false);
  assert.equal(verifyRazorpaySignature(body, "bad_sig", secret), false);
});

test("verifyStripeSignature accepts valid t/v1 signature and rejects tampered payload", () => {
  const secret = "whsec_test_123";
  const body = JSON.stringify({ type: "checkout.session.completed" });
  const timestamp = "1700000000";
  const v1 = crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${body}`, "utf8")
    .digest("hex");
  const header = `t=${timestamp},v1=${v1}`;

  assert.equal(verifyStripeSignature(body, header, secret), true);
  assert.equal(verifyStripeSignature(body + "!", header, secret), false);
  assert.equal(verifyStripeSignature(body, `t=${timestamp},v1=deadbeef`, secret), false);
});

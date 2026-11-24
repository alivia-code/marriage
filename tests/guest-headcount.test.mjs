import assert from "node:assert/strict";
import test from "node:test";
import { activeHeadcountsByEvent, allowedHeadcountSchema, isProtectedRsvp, resolveRsvpHeadcount } from "../src/modules/guests/domain/headcount.ts";

test("invitation allowances accept positive whole numbers above five", () => {
  assert.equal(allowedHeadcountSchema.parse(12), 12);
  assert.equal(allowedHeadcountSchema.parse(Number.MAX_SAFE_INTEGER), Number.MAX_SAFE_INTEGER);
  for (const invalid of [0, -1, 1.5, NaN, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(allowedHeadcountSchema.safeParse(invalid).success, false);
  }
});

test("RSVP headcounts follow the allowance and keep legacy answers usable", () => {
  assert.equal(resolveRsvpHeadcount("ACCEPTED", 7, 10), 7);
  assert.equal(resolveRsvpHeadcount("ACCEPTED", 10, 10), 10);
  assert.equal(resolveRsvpHeadcount("ACCEPTED", undefined, 1), 1);
  assert.equal(resolveRsvpHeadcount("DECLINED", undefined, 1), 0);
  assert.equal(resolveRsvpHeadcount("DECLINED", 2, 10), null);
  for (const invalid of [0, 10.5, 11]) assert.equal(resolveRsvpHeadcount("ACCEPTED", invalid, 10), null);
  assert.equal(resolveRsvpHeadcount("ACCEPTED", 7, 1), null);
});

test("RSVP protection applies only while another active link covers the same guest and event", () => {
  const smaller = { guestIds: ["g1"], eventIds: ["ceremony", "dinner"], guestAllowances: [{ guestId: "g1", headcount: 2 }] };
  const larger = { guestIds: ["g1", "g2"], eventIds: ["ceremony"], guestAllowances: [{ guestId: "g1", headcount: 10 }] };
  const active = activeHeadcountsByEvent([larger, smaller]);
  assert.equal(active.get("ceremony").get("g1"), 10);
  assert.equal(active.get("ceremony").get("g2"), 1);
  assert.equal(active.get("dinner").get("g1"), 2);

  assert.equal(isProtectedRsvp(8, 2, active.get("ceremony").get("g1")), true);
  assert.equal(isProtectedRsvp(8, 10, active.get("ceremony").get("g1")), false);
  assert.equal(isProtectedRsvp(2, 2, active.get("ceremony").get("g1")), false);
  assert.equal(isProtectedRsvp(8, 2, active.get("dinner").get("g1")), false);

  const afterRevocation = activeHeadcountsByEvent([smaller]).get("ceremony").get("g1");
  assert.equal(resolveRsvpHeadcount("ACCEPTED", 8, afterRevocation), null);
  assert.equal(isProtectedRsvp(8, 2, afterRevocation), false);
  assert.equal(resolveRsvpHeadcount("ACCEPTED", 2, afterRevocation), 2);
});

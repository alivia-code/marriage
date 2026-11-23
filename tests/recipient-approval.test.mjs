import test from "node:test";
import assert from "node:assert/strict";
import { recipientApproval } from "../src/modules/invitations/recipient-approval.ts";

const first = { guestId: "1", email: "first@example.test" };
const second = { guestId: "2", email: "second@example.test" };

test("approval normalizes, sorts, and deduplicates addresses without depending on query order", () => {
  const extra = { guestId: "3", email: first.email };
  const approved = recipientApproval([first, second, extra]);
  assert.deepEqual(approved.emails, [first.email, second.email]);
  assert.deepEqual(approved, recipientApproval([extra, second, { ...first, email: " FIRST@EXAMPLE.TEST ", revision: 0 }]));
});

test("approval changes when an address is added, replaced or cleared, or a guest is archived", () => {
  const approved = recipientApproval([first, second]).fingerprint;
  for (const recipients of [
    [first, { ...second, email: "new@example.test" }],
    [first, { ...second, email: "" }],
    [first, second, { guestId: "3", email: "third@example.test" }],
    [first],
  ]) assert.notEqual(recipientApproval(recipients).fingerprint, approved);
});

test("approval tracks each guest and address revision even when the deliverable addresses match", () => {
  const approved = recipientApproval([first, second]);
  for (const recipients of [
    [{ ...first, email: second.email }, { ...second, email: first.email }],
    [{ ...first, revision: 2 }, second],
  ]) {
    const changed = recipientApproval(recipients);
    assert.deepEqual(changed.emails, approved.emails);
    assert.notEqual(changed.fingerprint, approved.fingerprint);
  }
});

import assert from "node:assert/strict";
import test from "node:test";
import { guestContactSchema } from "../src/modules/guests/domain/guest-contact.ts";

test("guest contact validation requires both email and an international mobile number", () => {
  const valid = { email: "guest@example.test", phoneNumber: "+919876543210" };
  assert.deepEqual(guestContactSchema.parse(valid), valid);
  for (const partial of [
    { email: valid.email }, { phoneNumber: valid.phoneNumber },
    { ...valid, email: "guest" }, { ...valid, email: " " },
    { ...valid, phoneNumber: "9876543210" }, { ...valid, phoneNumber: "" },
  ]) assert.equal(guestContactSchema.safeParse(partial).success, false);
});

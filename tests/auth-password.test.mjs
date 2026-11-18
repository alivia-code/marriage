import test from "node:test";
import assert from "node:assert/strict";
import argon2 from "argon2";

test("passwords are hashed with Argon2id and verify only against the original", async () => {
  const hash = await argon2.hash("correct horse battery staple", { type: argon2.argon2id });
  assert.notEqual(hash, "correct horse battery staple");
  assert.match(hash, /^\$argon2id\$/);
  assert.equal(await argon2.verify(hash, "correct horse battery staple"), true);
  assert.equal(await argon2.verify(hash, "wrong password"), false);
});

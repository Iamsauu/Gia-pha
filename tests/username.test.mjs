import assert from "node:assert/strict";
import test from "node:test";
import { emailFor, usernameOf } from "../src/lib/username.js";

test("a username becomes an address and back; a real email is kept", () => {
  assert.equal(emailFor(" QuanTri "), "quantri@gia-pha.local");
  assert.equal(usernameOf("quantri@gia-pha.local"), "quantri");
  assert.equal(emailFor("a@example.com"), "a@example.com");
  assert.equal(usernameOf("a@example.com"), "a@example.com");
});

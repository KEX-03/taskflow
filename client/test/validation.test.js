import { test } from "node:test";
import assert from "node:assert/strict";
import { validateSignup, validateLogin } from "../src/utils/validation.js";

const validSignup = {
  name: "Jane Doe",
  email: "jane@example.com",
  password: "StrongPass123!",
  confirmPassword: "StrongPass123!",
};

test("validateSignup accepts email with leading or trailing whitespace", () => {
  assert.deepEqual(validateSignup({ ...validSignup, email: "  jane@example.com  " }), {});
});

test("validateSignup treats whitespace-only email as required", () => {
  const errors = validateSignup({ ...validSignup, email: "   " });
  assert.equal(errors.email, "Email is required.");
});

test("validateLogin accepts email with leading or trailing whitespace", () => {
  assert.deepEqual(validateLogin({ email: "  jane@example.com  ", password: "StrongPass123!" }), {});
});

test("validateLogin treats whitespace-only email as required", () => {
  const errors = validateLogin({ email: "   ", password: "StrongPass123!" });
  assert.equal(errors.email, "Email is required.");
});
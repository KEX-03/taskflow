const test = require("node:test");
const assert = require("node:assert/strict");
const User = require("../src/models/User");
const { signup } = require("../src/controllers/authController");

const mockRes = () => {
  const res = { statusCode: 200, body: null };
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (payload) => {
    res.body = payload;
    return res;
  };
  return res;
};

test("signup trims leading and trailing whitespace from email before validation and persistence", async (t) => {
  let queriedEmail = null;
  let createdUserPayload = null;

  t.mock.method(User, "findOne", async (query) => {
    queriedEmail = query.email;
    return null;
  });

  t.mock.method(User, "create", async (payload) => {
    createdUserPayload = payload;
    return { _id: "507f1f77bcf86cd799439011", name: payload.name, email: payload.email.toLowerCase() };
  });

  process.env.JWT_SECRET = process.env.JWT_SECRET || "test_secret_key_for_unit_tests";

  const req = {
    body: {
      name: "  Jane Doe  ",
      email: "  Jane@Example.com  ",
      password: "StrongPass123!",
    },
  };
  const res = mockRes();

  await signup(req, res);

  assert.equal(res.statusCode, 201);
  assert.equal(res.body.success, true);
  assert.equal(queriedEmail, "jane@example.com");
  assert.equal(createdUserPayload.email, "Jane@Example.com");
  assert.equal(createdUserPayload.name, "Jane Doe");
});

test("signup rejects whitespace-only email with 400", async () => {
  const req = {
    body: {
      name: "Jane Doe",
      email: "     ",
      password: "StrongPass123!",
    },
  };
  const res = mockRes();

  await signup(req, res);

  assert.equal(res.statusCode, 400);
  assert.equal(res.body.success, false);
  assert.equal(res.body.message, "Provide a valid email.");
});
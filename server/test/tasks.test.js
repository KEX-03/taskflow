process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test_jwt_secret_key_for_testing_tasks_api_only";

const test = require("node:test");
const { before, after } = test;
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");

const app = require("../src/app");
const User = require("../src/models/User");
const Task = require("../src/models/Task");

const TEST_MONGO_URI = process.env.TEST_MONGO_URI || "mongodb://localhost:27017/taskflow_test";

// Safety check: refuse to run unless the database name ends in _test
const dbNameMatch = TEST_MONGO_URI.match(/\/([a-zA-Z0-9_-]+)(?:\?.*)?$/);
const dbName = dbNameMatch ? dbNameMatch[1] : "";
if (!dbName || !dbName.endsWith("_test")) {
  throw new Error(`Refusing to run tests: test database name must end in "_test", got "${dbName}".`);
}

let server;
let baseUrl;
let user1;
let user2;
let user1Token;
let user2Token;

before(async () => {
  await mongoose.connect(TEST_MONGO_URI, { serverSelectionTimeoutMS: 5000 });

  if (!mongoose.connection.name.endsWith("_test")) {
    throw new Error(`Refusing to run tests: connected database "${mongoose.connection.name}" must end in "_test".`);
  }

  await User.deleteMany({});
  await Task.deleteMany({});

  user1 = await User.create({
    name: "User One",
    email: "user1@example.com",
    password: "StrongPass123!",
  });

  user2 = await User.create({
    name: "User Two",
    email: "user2@example.com",
    password: "StrongPass123!",
  });

  user1Token = jwt.sign({ id: user1._id }, process.env.JWT_SECRET);
  user2Token = jwt.sign({ id: user2._id }, process.env.JWT_SECRET);

  await new Promise((resolve) => {
    server = app.listen(0, () => {
      baseUrl = `http://localhost:${server.address().port}`;
      resolve();
    });
  });
});

after(async () => {
  if (mongoose.connection.readyState === 1 && mongoose.connection.name.endsWith("_test")) {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("GET /api/v1/tasks without a token returns 401", async () => {
  const res = await fetch(`${baseUrl}/api/v1/tasks`);
  assert.equal(res.status, 401);
  const data = await res.json();
  assert.equal(data.success, false);
});

test("creating a task returns 201 with default priority and status", async () => {
  const res = await fetch(`${baseUrl}/api/v1/tasks`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${user1Token}`,
    },
    body: JSON.stringify({ title: "My first task" }),
  });

  assert.equal(res.status, 201);
  const data = await res.json();
  assert.equal(data.success, true);
  assert.equal(data.task.title, "My first task");
  assert.equal(data.task.priority, "medium");
  assert.equal(data.task.status, "todo");
  assert.equal(data.task.description, "");
  assert.equal(data.task.dueDate, null);
});

test("creating a task with a due date returns the saved date", async () => {
  const res = await fetch(`${baseUrl}/api/v1/tasks`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${user1Token}`,
    },
    body: JSON.stringify({
      title: "Task with due date",
      dueDate: "2026-10-31",
    }),
  });

  assert.equal(res.status, 201);

  const data = await res.json();
  assert.equal(data.success, true);
  assert.equal(data.task.dueDate, "2026-10-31T00:00:00.000Z");
});

test("creating a task with an invalid due date returns 400", async () => {
  const invalidDates = ["tomorrow", "2026-02-30"];

  for (const dueDate of invalidDates) {
    const res = await fetch(`${baseUrl}/api/v1/tasks`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${user1Token}`,
      },
      body: JSON.stringify({
        title: "Invalid due date task",
        dueDate,
      }),
    });

    assert.equal(res.status, 400);
    const data = await res.json();
    assert.equal(data.success, false);
    assert.match(data.message, /dueDate/i);
  }
});

test("updating a task due date supports setting, clearing, and omission", async () => {
  const task = await Task.create({
    title: "Due date update test",
    owner: user1._id,
    dueDate: new Date("2026-10-31T00:00:00.000Z"),
  });

  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${user1Token}`,
  };

  // 1. Update the due date
  const updateRes = await fetch(`${baseUrl}/api/v1/tasks/${task._id}`, {
    method: "PUT",
    headers,
    body: JSON.stringify({ dueDate: "2026-11-15" }),
  });

  assert.equal(updateRes.status, 200);
  const updatedData = await updateRes.json();
  assert.equal(updatedData.task.dueDate, "2026-11-15T00:00:00.000Z");

  // 2. Omit dueDate: existing date should remain unchanged
  const omitRes = await fetch(`${baseUrl}/api/v1/tasks/${task._id}`, {
    method: "PUT",
    headers,
    body: JSON.stringify({ title: "Still the same due date" }),
  });

  assert.equal(omitRes.status, 200);
  const omitData = await omitRes.json();
  assert.equal(omitData.task.dueDate, "2026-11-15T00:00:00.000Z");

  // 3. Send null: clear the due date
  const clearRes = await fetch(`${baseUrl}/api/v1/tasks/${task._id}`, {
    method: "PUT",
    headers,
    body: JSON.stringify({ dueDate: null }),
  });

  assert.equal(clearRes.status, 200);
  const clearData = await clearRes.json();
  assert.equal(clearData.task.dueDate, null);
});

test("updating a task with an invalid due date returns 400", async () => {
  const task = await Task.create({
    title: "Invalid due date update test",
    owner: user1._id,
    dueDate: new Date("2026-10-31T00:00:00.000Z"),
  });

  for (const dueDate of ["tomorrow", "2026-02-30"]) {
    const res = await fetch(`${baseUrl}/api/v1/tasks/${task._id}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${user1Token}`,
      },
      body: JSON.stringify({ dueDate }),
    });

    assert.equal(res.status, 400);
    const data = await res.json();
    assert.equal(data.success, false);
    assert.match(data.message, /dueDate/i);
  }
});

test("creating a task with an empty title returns 400", async () => {
  const res = await fetch(`${baseUrl}/api/v1/tasks`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${user1Token}`,
    },
    body: JSON.stringify({ title: "   " }),
  });

  assert.equal(res.status, 400);
  const data = await res.json();
  assert.equal(data.success, false);
  assert.equal(data.message, "Title is required.");
});

test("listing tasks returns only your own tasks", async () => {
  await Task.deleteMany({});

  await Task.create({ title: "User 1 Only Task", owner: user1._id });
  await Task.create({ title: "User 2 Only Task", owner: user2._id });

  const res1 = await fetch(`${baseUrl}/api/v1/tasks`, {
    headers: { Authorization: `Bearer ${user1Token}` },
  });
  assert.equal(res1.status, 200);
  const data1 = await res1.json();
  assert.equal(data1.tasks.length, 1);
  assert.equal(data1.tasks[0].title, "User 1 Only Task");

  const res2 = await fetch(`${baseUrl}/api/v1/tasks`, {
    headers: { Authorization: `Bearer ${user2Token}` },
  });
  assert.equal(res2.status, 200);
  const data2 = await res2.json();
  assert.equal(data2.tasks.length, 1);
  assert.equal(data2.tasks[0].title, "User 2 Only Task");
});

test("?status= and ?search= filter correctly", async () => {
  await Task.deleteMany({ owner: user1._id });

  await Task.create([
    { title: "Fix search bug", status: "in-progress", owner: user1._id },
    { title: "Write documentation", status: "todo", owner: user1._id },
    { title: "Deploy app to production", status: "done", owner: user1._id },
  ]);

  const statusRes = await fetch(`${baseUrl}/api/v1/tasks?status=in-progress`, {
    headers: { Authorization: `Bearer ${user1Token}` },
  });
  assert.equal(statusRes.status, 200);
  const statusData = await statusRes.json();
  assert.equal(statusData.tasks.length, 1);
  assert.equal(statusData.tasks[0].title, "Fix search bug");

  const searchRes = await fetch(`${baseUrl}/api/v1/tasks?search=documentation`, {
    headers: { Authorization: `Bearer ${user1Token}` },
  });
  assert.equal(searchRes.status, 200);
  const searchData = await searchRes.json();
  assert.equal(searchData.tasks.length, 1);
  assert.equal(searchData.tasks[0].title, "Write documentation");
});

test("?sort=priority returns tasks ordered by priority, then newest", async () => {
  await Task.deleteMany({ owner: user1._id });

  await Task.create([
    {
      title: "Low priority task",
      priority: "low",
      owner: user1._id,
      createdAt: new Date("2026-12-15")
    },
    {
      title: "Older high priority task",
      priority: "high",
      owner: user1._id,
      createdAt: new Date("2026-12-12")
    },
    {
      title: "Medium priority task",
      priority: "medium",
      owner: user1._id,
      createdAt: new Date("2026-12-14")
    },
    {
      title: "Newer high priority task",
      priority: "high",
      owner: user1._id,
      createdAt: new Date("2026-12-13")
    }
  ]);

  const res = await fetch(`${baseUrl}/api/v1/tasks?sort=priority`, {
    headers: { Authorization: `Bearer ${user1Token}` },
  });

  assert.equal(res.status, 200);

  const data = await res.json();

  assert.equal(data.success, true);
  assert.equal(data.tasks.length, 4);

  assert.deepEqual(
    data.tasks.map((task) => task.title),
    [
      "Newer high priority task",
      "Older high priority task",
      "Medium priority task",
      "Low priority task"
    ]
  );
});

test("tasks support newest, oldest, title and default sorting", async () => {
  await Task.deleteMany({ owner: user1._id });

  await Task.create([
    {
      title: "Banana",
      owner: user1._id,
      createdAt: new Date("2026-12-12"),
    },
    {
      title: "Apple",
      owner: user1._id,
      createdAt: new Date("2026-12-13"),
    },
    {
      title: "Cherry",
      owner: user1._id,
      createdAt: new Date("2026-12-14"),
    },
  ]);

  const cases = [
    {
      query: "?sort=newest",
      expected: ["Cherry", "Apple", "Banana"],
    },
    {
      query: "?sort=oldest",
      expected: ["Banana", "Apple", "Cherry"],
    },
    {
      query: "?sort=title",
      expected: ["Apple", "Banana", "Cherry"],
    },
    {
      query: "?sort=banana",
      expected: ["Cherry", "Apple", "Banana"],
    },
    {
      query: "",
      expected: ["Cherry", "Apple", "Banana"],
    },
  ];

  for (const { query, expected } of cases) {
    const res = await fetch(`${baseUrl}/api/v1/tasks${query}`, {
      headers: { Authorization: `Bearer ${user1Token}` },
    });

    assert.equal(res.status, 200);

    const data = await res.json();

    assert.equal(data.success, true);

    assert.deepEqual(
      data.tasks.map((task) => task.title),
      expected,
      `Unexpected task order for ${query || "default sorting"}`
    );
  }
});

test("sorting works with filters, search and pagination", async () => {
  await Task.deleteMany({ owner: user1._id });

  await Task.create([
    {
      title: "Project Alpha",
      priority: "low",
      status: "todo",
      tags: ["work"],
      owner: user1._id,
    },
    {
      title: "Project Beta",
      priority: "high",
      status: "todo",
      tags: ["work"],
      owner: user1._id,
    },
    {
      title: "Project Gamma",
      priority: "medium",
      status: "todo",
      tags: ["work"],
      owner: user1._id,
    },
    {
      title: "Project Delta",
      priority: "high",
      status: "done",
      tags: ["work"],
      owner: user1._id,
    },
    {
      title: "Personal Task",
      priority: "high",
      status: "todo",
      owner: user1._id,
    },
    {
      title: "Project Other User",
      priority: "high",
      status: "todo",
      tags: ["work"],
      owner: user2._id,
    },
  ]);

  const query =
    "search=Project&status=todo&tag=work&sort=priority&limit=2";

  // First page
  const res1 = await fetch(
    `${baseUrl}/api/v1/tasks?${query}&page=1`,
    {
      headers: { Authorization: `Bearer ${user1Token}` },
    }
  );

  assert.equal(res1.status, 200);

  const data1 = await res1.json();

  assert.equal(data1.success, true);
  assert.equal(data1.meta.total, 3);
  assert.equal(data1.meta.pages, 2);

  assert.deepEqual(
    data1.tasks.map((task) => task.title),
    ["Project Beta", "Project Gamma"]
  );

  // Second page
  const res2 = await fetch(
    `${baseUrl}/api/v1/tasks?${query}&page=2`,
    {
      headers: { Authorization: `Bearer ${user1Token}` },
    }
  );

  assert.equal(res2.status, 200);

  const data2 = await res2.json();

  assert.equal(data2.success, true);

  assert.deepEqual(
    data2.tasks.map((task) => task.title),
    ["Project Alpha"]
  );
});

test("sorting uses a stable tie-breaker across pages", async () => {
  await Task.deleteMany({ owner: user1._id });

  const createdAt = new Date("2026-12-15");

  const tasks = await Task.create(
    Array.from({ length: 5 }, () => ({
      title: "Same title",
      priority: "high",
      owner: user1._id,
      createdAt,
    }))
  );

  const ids = tasks.map((task) => task._id.toString()).sort();

  for (const sort of ["newest", "oldest", "priority", "title"]) {
    const receivedIds = [];

    for (let page = 1; page <= 3; page++) {
      const res = await fetch(
        `${baseUrl}/api/v1/tasks?sort=${sort}&page=${page}&limit=2`,
        {
          headers: { Authorization: `Bearer ${user1Token}` },
        }
      );

      assert.equal(res.status, 200);

      const data = await res.json();

      assert.equal(data.success, true);
      assert.equal(data.meta.total, 5);
      assert.equal(data.meta.pages, 3);

      receivedIds.push(
        ...data.tasks.map((task) => task._id)
      );
    }

    const expected =
      sort === "newest" || sort === "priority"
        ? [...ids].reverse()
        : ids;

    assert.equal(new Set(receivedIds).size, 5);

    assert.deepEqual(
      receivedIds,
      expected,
      `Unexpected pagination order for ${sort}`
    );
  }
});

test("tag filtering uses consistent collation across all sorting modes", async () => {
  await Task.deleteMany({ owner: user1._id });

  await Task.create([
    {
      title: "Alpha",
      tags: ["caf\u00e9"],
      owner: user1._id,
    },
    {
      title: "Beta",
      tags: ["cafe\u0301"],
      owner: user1._id,
    },
    {
      title: "Gamma",
      tags: ["work"],
      owner: user1._id,
    },
  ]);

  const tag = encodeURIComponent("caf\u00e9");

  for (const sort of ["newest", "oldest", "priority", "title"]) {
    const receivedTitles = [];

    for (let page = 1; page <= 2; page++) {
      const res = await fetch(
        `${baseUrl}/api/v1/tasks?tag=${tag}&sort=${sort}&page=${page}&limit=1`,
        {
          headers: {
            Authorization: `Bearer ${user1Token}`,
          },
        }
      );

      assert.equal(res.status, 200);

      const data = await res.json();

      assert.equal(data.success, true);
      assert.equal(data.meta.total, 2);
      assert.equal(data.meta.pages, 2);
      assert.equal(data.tasks.length, 1);

      receivedTitles.push(data.tasks[0].title);
    }

    if (sort === "title") {
      assert.deepEqual(receivedTitles, ["Alpha", "Beta"]);
    }

    assert.deepEqual(
      [...receivedTitles].sort(),
      ["Alpha", "Beta"],
      `Unexpected tag filtering results for ${sort}`
    );
  }
});

test("updating with an invalid priority returns 400, and a valid update returns 200", async () => {
  const task = await Task.create({ title: "Update Test Task", owner: user1._id });

  const invalidRes = await fetch(`${baseUrl}/api/v1/tasks/${task._id}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${user1Token}`,
    },
    body: JSON.stringify({ priority: "urgent" }),
  });
  assert.equal(invalidRes.status, 400);
  const invalidData = await invalidRes.json();
  assert.equal(invalidData.success, false);
  assert.equal(invalidData.message, "Invalid priority.");

  const validRes = await fetch(`${baseUrl}/api/v1/tasks/${task._id}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${user1Token}`,
    },
    body: JSON.stringify({ priority: "high", status: "done", title: "Updated Title" }),
  });
  assert.equal(validRes.status, 200);
  const validData = await validRes.json();
  assert.equal(validData.success, true);
  assert.equal(validData.task.priority, "high");
  assert.equal(validData.task.status, "done");
  assert.equal(validData.task.title, "Updated Title");
});

test("an invalid id returns 404 Task not found. for GET, PUT and DELETE", async () => {
  const badId = "not-an-id";

  const getRes = await fetch(`${baseUrl}/api/v1/tasks/${badId}`, {
    headers: { Authorization: `Bearer ${user1Token}` },
  });
  assert.equal(getRes.status, 404);
  const getData = await getRes.json();
  assert.equal(getData.success, false);
  assert.equal(getData.message, "Task not found.");

  const putRes = await fetch(`${baseUrl}/api/v1/tasks/${badId}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${user1Token}`,
    },
    body: JSON.stringify({ title: "Something" }),
  });
  assert.equal(putRes.status, 404);
  const putData = await putRes.json();
  assert.equal(putData.success, false);
  assert.equal(putData.message, "Task not found.");

  const deleteRes = await fetch(`${baseUrl}/api/v1/tasks/${badId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${user1Token}` },
  });
  assert.equal(deleteRes.status, 404);
  const deleteData = await deleteRes.json();
  assert.equal(deleteData.success, false);
  assert.equal(deleteData.message, "Task not found.");
});

test("another user's task id returns 404 for GET, PUT and DELETE", async () => {
  const user2Task = await Task.create({ title: "User 2 Secret Task", owner: user2._id });

  const getRes = await fetch(`${baseUrl}/api/v1/tasks/${user2Task._id}`, {
    headers: { Authorization: `Bearer ${user1Token}` },
  });
  assert.equal(getRes.status, 404);
  const getData = await getRes.json();
  assert.equal(getData.success, false);
  assert.equal(getData.message, "Task not found.");

  const putRes = await fetch(`${baseUrl}/api/v1/tasks/${user2Task._id}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${user1Token}`,
    },
    body: JSON.stringify({ title: "Hacked" }),
  });
  assert.equal(putRes.status, 404);
  const putData = await putRes.json();
  assert.equal(putData.success, false);
  assert.equal(putData.message, "Task not found.");

  const deleteRes = await fetch(`${baseUrl}/api/v1/tasks/${user2Task._id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${user1Token}` },
  });
  assert.equal(deleteRes.status, 404);
  const deleteData = await deleteRes.json();
  assert.equal(deleteData.success, false);
  assert.equal(deleteData.message, "Task not found.");
});

test("deleting a task, then GET on it returns 404", async () => {
  const task = await Task.create({ title: "Task to Delete", owner: user1._id });

  const deleteRes = await fetch(`${baseUrl}/api/v1/tasks/${task._id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${user1Token}` },
  });
  assert.equal(deleteRes.status, 200);
  const deleteData = await deleteRes.json();
  assert.equal(deleteData.success, true);
  assert.equal(deleteData.message, "Task deleted.");

  const getRes = await fetch(`${baseUrl}/api/v1/tasks/${task._id}`, {
    headers: { Authorization: `Bearer ${user1Token}` },
  });
  assert.equal(getRes.status, 404);
  const getData = await getRes.json();
  assert.equal(getData.success, false);
  assert.equal(getData.message, "Task not found.");
});

import test from "node:test";
import assert from "node:assert/strict";
process.env.DB_FILE = ":memory:";
process.env.SEED = "0";
const { server } = await import("./server.js");
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
test.after(() => server.close());
const issue = {
  title: "Stale total",
  area: "Billing",
  severity: "Medium",
  owner: "QA",
  steps: "Apply code",
  expected: "Updated amount",
  actual: "No change",
};
async function request(body, id, status = 200) {
  const res = await fetch(
    "http://127.0.0.1:" +
      server.address().port +
      "/api/issues" +
      (id ? "/" + id : ""),
    {
      method: body ? (id ? "PATCH" : "POST") : "GET",
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    },
  );
  assert.equal(res.status, status);
  return res.json();
}
test("reject missing evidence and unknown severity", async () => {
  await request({ ...issue, steps: "" }, null, 400);
  await request({ ...issue, severity: "Bad" }, null, 400);
});
test("block skipping verification and preserve event history", async () => {
  let i = await request(issue);
  await request({ ...i, status: "Closed" }, i.id, 422);
  for (const status of ["In progress", "Retest", "Closed", "Open"]) {
    if (status === "Closed" || status === "Open")
      await request({ ...i, status }, i.id, 422);
    i = await request({ ...i, status, note: "test evidence" }, i.id);
    assert.equal(i.status, status);
  }
  const result = await request(null, i.id);
  assert.equal(result.events.length, 5);
  assert.equal(result.events[0].change, "Closed → Open");
});
test("parallel edits cannot overwrite each other", async () => {
  const i = await request(issue);
  await request({ ...i, owner: "New owner" }, i.id);
  await request({ ...i, owner: "Stale owner" }, i.id, 409);
  assert.equal((await request(null, i.id)).owner, "New owner");
});
test("missing issue returns 404", async () => {
  await request(null, 999, 404);
});

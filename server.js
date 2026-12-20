import { web, database, transaction, check, field } from "./http.js";
const db = database(process.env.DB_FILE || "traceboard.sqlite");
db.exec(`CREATE TABLE IF NOT EXISTS issues(
 id INTEGER PRIMARY KEY,title TEXT NOT NULL,area TEXT NOT NULL,severity TEXT NOT NULL,
 owner TEXT NOT NULL,steps TEXT,expected TEXT,actual TEXT,status TEXT NOT NULL,
 revision INTEGER DEFAULT 1,updated TEXT DEFAULT CURRENT_TIMESTAMP);
 CREATE TABLE IF NOT EXISTS events(
 id INTEGER PRIMARY KEY,issue INTEGER REFERENCES issues(id),change TEXT,note TEXT,stamp TEXT DEFAULT CURRENT_TIMESTAMP
 );`);
const statuses = ["Open", "In progress", "Retest", "Closed"];
const levels = ["Critical", "High", "Medium", "Low"];
const allowed = {
  Open: ["In progress"],
  "In progress": ["Retest", "Open"],
  Retest: ["Closed", "In progress"],
  Closed: ["Open"],
};
const log = db.prepare("INSERT INTO events(issue,change,note) VALUES(?,?,?)");
const get = db.prepare("SELECT * FROM issues WHERE id=?");
function values(b) {
  check(levels.includes(b.severity), "Select a severity");
  return [
    field(b.title, 120),
    field(b.area, 32),
    b.severity,
    field(b.owner, 40),
    field(b.steps, 1800),
    field(b.expected, 900),
    field(b.actual, 900),
  ];
}
function create(b, status = "Open") {
  const id = db
    .prepare(
      "INSERT INTO issues(title,area,severity,owner,steps,expected,actual,status) VALUES(?,?,?,?,?,?,?,?)",
    )
    .run(...values(b), status).lastInsertRowid;
  log.run(id, "Created · " + status, "");
  return get.get(id);
}
const samples = [
  [
    "Export drops the final day of a date range",
    "Reports",
    "High",
    "Sara Malik",
    "Select 1–7 May and export the report.",
    "All seven days appear in the CSV.",
    "The file ends on 6 May.",
    1,
  ],
  [
    "Checkout submits twice on slow networks",
    "Checkout",
    "Critical",
    "Omar Khan",
    "Throttle to slow 3G. Tap Place order twice.",
    "One order is created.",
    "Two confirmation IDs are returned.",
    0,
  ],
  [
    "Search loses filters after opening a product",
    "Catalog",
    "Medium",
    "Mina Ali",
    "Filter by size, open a result, then go back.",
    "Size filter stays selected.",
    "All products return.",
    2,
  ],
  [
    "Password reset email link opens a blank page",
    "Accounts",
    "High",
    "Riya Shah",
    "Request a reset and open the email link on Android.",
    "The reset form loads.",
    "The page stays blank.",
    1,
  ],
  [
    "Shipping label wraps on narrow screens",
    "Checkout",
    "Low",
    "Omar Khan",
    "Open delivery options at 360 px width.",
    "Price aligns with the delivery method.",
    "The currency moves to its own line.",
    3,
  ],
  [
    "Inventory count stays stale after a return",
    "Inventory",
    "High",
    "Sara Malik",
    "Return one unit, then open stock overview.",
    "Available stock increases by one.",
    "Stock only changes after a full reload.",
    0,
  ],
  [
    "Sorting by price ignores discounted items",
    "Catalog",
    "Medium",
    "Mina Ali",
    "Choose lowest price first in Sale.",
    "Items sort by the displayed price.",
    "Sort uses the original price.",
    1,
  ],
  [
    "Keyboard focus escapes the address modal",
    "Accounts",
    "Medium",
    "Riya Shah",
    "Open Add address and press Tab repeatedly.",
    "Focus cycles through dialog fields.",
    "Focus reaches the page behind the dialog.",
    2,
  ],
  [
    "Order history shows UTC instead of local time",
    "Accounts",
    "Low",
    "Riya Shah",
    "Open an order from a device in Karachi.",
    "Order time matches the local receipt.",
    "The timestamp is five hours behind.",
    3,
  ],
  [
    "Discount persists after removing a coupon",
    "Checkout",
    "High",
    "Omar Khan",
    "Apply a coupon, remove it and inspect the total.",
    "The original total returns.",
    "The summary keeps the discount.",
    0,
  ],
];
if (
  process.env.SEED !== "0" &&
  !db.prepare("SELECT id FROM issues LIMIT 1").get()
)
  transaction(db, () => {
    for (const [
      title,
      area,
      severity,
      owner,
      steps,
      expected,
      actual,
      state,
    ] of samples)
      create(
        { title, area, severity, owner, steps, expected, actual },
        statuses[state],
      );
  });
export const server = web((route, b) => {
  if (route === "GET issues")
    return {
      issues: db
        .prepare("SELECT * FROM issues ORDER BY updated DESC,id DESC")
        .all(),
      allowed,
      statuses,
      levels,
    };
  if (route === "POST issues") return transaction(db, () => create(b));
  const match = route.match(/^(GET|PATCH) issues\/(\d+)$/);
  if (!match) return;
  const id = Number(match[2]);
  return transaction(db, () => {
    const old = get.get(id);
    check(old, "Issue not found", 404);
    if (match[1] === "GET")
      return {
        ...old,
        events: db
          .prepare("SELECT * FROM events WHERE issue=? ORDER BY id DESC")
          .all(id),
      };
    check(
      old.revision === b.revision,
      "This issue changed in another tab. Reopen it to load the latest revision.",
      409,
    );
    let note = b.note ? field(b.note, 900) : "";
    const status = b.status;
    check(
      status === old.status || allowed[old.status].includes(status),
      "Invalid status transition",
      422,
    );
    if (status !== old.status && ["Closed", "Retest"].includes(old.status))
      check(note, "Add a verification or reopening note.", 422);
    const args = values(b);
    const changed = [
      "title",
      "area",
      "severity",
      "owner",
      "steps",
      "expected",
      "actual",
    ].filter((k, i) => old[k] !== args[i]);
    const summary = [];
    if (status !== old.status) summary.push(old.status + " → " + status);
    if (changed.length) summary.push("Edited " + changed.join(", "));
    check(summary.length || note, "Make a change or write a note.");
    db.prepare(
      "UPDATE issues SET title=?,area=?,severity=?,owner=?,steps=?,expected=?,actual=?,status=?,revision=revision+1,updated=CURRENT_TIMESTAMP WHERE id=?",
    ).run(...args, status, id);
    log.run(id, summary.join(" · ") || "Note added", note);
    return get.get(id);
  });
});
if (import.meta.main)
  server.listen(Number(process.env.PORT || 3100), "127.0.0.1", () =>
    console.log("Traceboard http://127.0.0.1:" + server.address().port),
  );

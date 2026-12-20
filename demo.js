const statuses = ["Open", "In progress", "Retest", "Closed"];
const levels = ["Critical", "High", "Medium", "Low"];
const allowed = {
  Open: ["In progress"],
  "In progress": ["Retest", "Open"],
  Retest: ["Closed", "In progress"],
  Closed: ["Open"],
};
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

const storageKey = "traceboard.demo.v1";
const stamp = () => new Date().toISOString().slice(0, 19).replace("T", " ");
function create(id, fields, status = "Open") {
  const updated = stamp();
  return {
    ...fields,
    id,
    status,
    revision: 1,
    updated,
    events: [{ stamp: updated, change: "Created · " + status, note: "" }],
  };
}
function seed() {
  return samples
    .map(
      ([title, area, severity, owner, steps, expected, actual, state], index) =>
        create(
          index + 1,
          { title, area, severity, owner, steps, expected, actual },
          statuses[state],
        ),
    )
    .reverse();
}
export function request(path, body) {
  const issues = JSON.parse(localStorage.getItem(storageKey)) || seed();
  const id = Number(path.slice(1));
  const current = issues.find((i) => i.id === id);
  if (!body) {
    if (!localStorage.getItem(storageKey))
      localStorage.setItem(storageKey, JSON.stringify(issues));
    if (!path) return { issues, statuses, allowed, levels };
    if (!current) throw Error("Issue not found");
    return current;
  }
  const fields = {};
  for (const k of [
    "title",
    "area",
    "severity",
    "owner",
    "steps",
    "expected",
    "actual",
  ]) {
    fields[k] = body[k]?.trim();
    if (!fields[k]) throw Error("Fill out all required fields.");
  }
  if (!levels.includes(fields.severity)) throw Error("Select a severity.");
  let issue;
  if (!path) {
    issue = create(
      issues.reduce((max, i) => Math.max(max, i.id), 0) + 1,
      fields,
    );
  } else {
    if (!current || current.revision !== body.revision)
      throw Error("Issue changed in another tab. Reopen it to refresh.");
    const { status } = body;
    const note = body.note?.trim() || "";
    const summary = [];
    if (current.status !== status) {
      if (!allowed[current.status].includes(status))
        throw Error("Invalid transition.");
      if (["Closed", "Retest"].includes(current.status) && !note)
        throw Error("Add a verification or reopening note.");
      summary.push(current.status + " → " + status);
    }
    const changed = Object.keys(fields).filter((k) => fields[k] !== current[k]);
    if (changed.length) summary.push("Edited " + changed.join(", "));
    if (!summary.length && !note) throw Error("Make a change or write a note.");
    const updated = stamp();
    issue = {
      ...fields,
      id,
      status,
      updated,
      revision: current.revision + 1,
      events: [
        { stamp: updated, change: summary.join(" · ") || "Note added", note },
        ...current.events,
      ],
    };
    issues.splice(issues.indexOf(current), 1);
  }
  issues.unshift(issue);
  localStorage.setItem(storageKey, JSON.stringify(issues));
  return issue;
}

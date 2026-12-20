// Pages hosts static files. Keep the Node API for full-stack installations.
const demo = location.hostname.endsWith(".github.io")
  ? await import("./demo.js")
  : null;
const $ = (id) => document.getElementById(id);
const esc = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const code = (id) => "QA-" + String(id).padStart(3, "0");
const palette = ["#7c8199", "#7156ed", "#df9026", "#18a788"];
let data,
  visible = [],
  view = localStorage.getItem("traceboard.view") === "list" ? "list" : "board";
const dialog = document.querySelector("dialog");
if (demo)
  document.querySelector(".local").textContent = "Demo · Saved in this browser";
async function api(path = "", body) {
  if (demo) return demo.request(path, body);
  const response = await fetch("/api/issues" + path, {
    method: body ? (path ? "PATCH" : "POST") : "GET",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.error);
  return result;
}
function options(values, selected) {
  return values
    .map(
      (v) =>
        `<option ${v === selected ? "selected" : ""} value="${esc(v)}">${esc(v)}</option>`,
    )
    .join("");
}
async function load() {
  data = await api();
  const owners = [...new Set(data.issues.map((i) => i.owner))].sort();
  $("severity").innerHTML =
    '<option value="">All severities</option>' +
    options(data.levels, $("severity").value);
  $("owner").innerHTML =
    '<option value="">All assignees</option>' +
    options(owners, $("owner").value);
  stats();
  render();
}
function stats() {
  const all = data.issues,
    total = all.length,
    active = all.filter((i) => i.status !== "Closed");
  const metrics = [
    ["Active issues", active.length, "#6d52e8"],
    [
      "Critical open",
      active.filter((i) => i.severity === "Critical").length,
      "#e24a62",
    ],
    [
      "Awaiting retest",
      active.filter((i) => i.status === "Retest").length,
      "#de8a18",
    ],
    ["Closed", total - active.length, "#12997d"],
  ];
  $("stats").innerHTML = metrics
    .map(
      ([title, n, color]) =>
        `<div>${title}<strong>${n}</strong><svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="18" fill="none" stroke="${color}22" stroke-width="5"/><circle cx="22" cy="22" r="18" fill="none" stroke="${color}" stroke-width="5" transform="rotate(-90 22 22)" pathLength="100" stroke-dasharray="${(n * 100) / (total || 1)} 100"/></svg></div>`,
    )
    .join("");
}
function card(i) {
  const badge = `<span class="badge ${i.severity}">${i.severity}</span>`;
  const id = `<span class="code">${code(i.id)}</span>`;
  const title = `<strong>${esc(i.title)}</strong>`;
  const initials = i.owner
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  if (view === "list")
    return `<button class="item" data-id="${i.id}">${id}${title}<span class="hide">${esc(i.area)}</span><span class="hide">${esc(i.owner)}</span>${badge}<span class="state" style="--c:${palette[data.statuses.indexOf(i.status)]}">${i.status}</span></button>`;
  return `<button class="card" data-id="${i.id}"><span class="line">${id}${badge}</span>${title}<span class="area">${esc(i.area)}</span><span class="meta"><span class="avatar">${esc(initials)}</span><span>${esc(i.owner)}</span></span></button>`;
}
function render() {
  const query = $("search").value.trim().toLowerCase();
  visible = data.issues.filter(
    (i) =>
      (!$("severity").value || i.severity === $("severity").value) &&
      (!$("owner").value || i.owner === $("owner").value) &&
      [code(i.id), i.title, i.area].some((v) =>
        v.toLowerCase().includes(query),
      ),
  );
  $("count").textContent =
    "Showing " + visible.length + " of " + data.issues.length + " issues";
  $("reset").hidden =
    visible.length === data.issues.length &&
    !query &&
    !$("owner").value &&
    !$("severity").value;
  $("export").disabled = !visible.length;
  for (const mode of ["board", "list"])
    $(mode).setAttribute("aria-pressed", mode === view);
  $("issues").className = view;
  $("issues").innerHTML =
    view === "list"
      ? visible.map(card).join("") || '<p class="empty">No issues to show</p>'
      : data.statuses
          .map((s, n) => {
            const group = visible.filter((i) => i.status === s);
            return `<div class="lane" style="--c:${palette[n]}"><h3>${s}<span>${group.length}</span></h3>${group.map(card).join("") || '<p class="empty">No issues</p>'}</div>`;
          })
          .join("");
}
function reset() {
  for (const id of ["search", "severity", "owner"]) $(id).value = "";
  render();
}
$("reset").onclick = reset;
for (const id of ["search", "severity", "owner"])
  $(id).oninput = () => {
    if (data) render();
  };
for (const id of ["board", "list"])
  $(id).onclick = () => {
    view = id;
    localStorage.setItem("traceboard.view", view);
    if (data) render();
  };
$("issues").onclick = async (e) => {
  const id = e.target.closest("[data-id]")?.dataset.id;
  if (id) edit(await api("/" + id));
};
$("new").onclick = () => {
  if (data) edit({});
};
$("close").onclick = () => dialog.close();
function edit(i) {
  const existing = !!i.id;
  $("heading").textContent = existing
    ? code(i.id) + " · " + i.status
    : "New issue";
  const input = (name, label, max, full = false) =>
    `<label class="${full ? "full" : ""}">${label}<input name="${name}" maxlength="${max}" value="${esc(i[name] || "")}" required></label>`;
  const area = (name, label, max = 900) =>
    `<label class="full">${label}<textarea name="${name}" maxlength="${max}" ${name === "note" ? "" : "required"}>${esc(i[name] || "")}</textarea></label>`;
  $("editor").innerHTML =
    `<form>${input("title", "Issue title", 120, true)}${input("area", "Area", 32)}${input("owner", "Assignee", 40)}
 <label>Severity<select name="severity">${options(data.levels, i.severity || "Medium")}</select></label>
 <label>Status<select name="status">${options(existing ? [i.status, ...data.allowed[i.status]] : ["Open"], i.status)}</select></label>
 ${area("steps", "Steps to reproduce", 1800)}${area("expected", "Expected result")}${area("actual", "Actual result")}
 ${existing ? area("note", "Test note") : ""}
 ${existing && ["Retest", "Closed"].includes(i.status) ? '<p class="full hint">Add a note when changing this status to record your test result or reason for reopening.</p>' : ""}
 <p id="formError" class="full" role="alert"></p>
 <button class="primary full">${existing ? "Save changes" : "Create issue"}</button></form>` +
    (existing
      ? '<div class="events"><h3>Activity</h3>' +
        i.events
          .map(
            (v) =>
              `<p><time>${new Date(v.stamp.replace(" ", "T") + "Z").toLocaleString()}</time><b>${esc(v.change)}</b>${v.note ? "<br>" + esc(v.note) : ""}</p>`,
          )
          .join("") +
        "</div>"
      : "");
  const form = dialog.querySelector("form");
  form.onsubmit = async (e) => {
    e.preventDefault();
    const b = Object.fromEntries(new FormData(form));
    b.revision = i.revision;
    const submit = form.querySelector("button");
    submit.disabled = true;
    try {
      await api(existing ? "/" + i.id : "", b);
      dialog.close();
      if (!existing) reset();
      await load();
    } catch (error) {
      $(dialog.open ? "formError" : "error").textContent = error.message;
    } finally {
      submit.disabled = false;
    }
  };
  dialog.showModal();
  dialog.scrollTop = 0;
}
$("export").onclick = () => {
  const keys = [
    "id",
    "title",
    "area",
    "severity",
    "status",
    "owner",
    "steps",
    "expected",
    "actual",
    "updated",
  ];
  const quote = (value) => {
    let s = String(value);
    if (/^[\s]*[=+@-]|^[\t\r\n]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  const lines = [
    keys.join(","),
    ...visible.map((i) =>
      keys.map((k) => quote(k === "id" ? code(i.id) : i[k])).join(","),
    ),
  ];
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob(["\uFEFF" + lines.join("\r\n")], {
      type: "text/csv;charset=utf-8",
    }),
  );
  link.download = "traceboard-issues.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
window.addEventListener("unhandledrejection", (e) => {
  $("error").textContent = e.reason.message;
});
load();

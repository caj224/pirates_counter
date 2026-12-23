// Data model (localStorage "pilates-counter"):
// { classes: { "YYYY-MM-DD": count }, goalCount, goalDate, earlier }
// Dates on or before today are attended classes; later dates are booked classes.
const KEY = "pilates-counter";
const DAY_MS = 86400000;
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DOW_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const $ = (id) => document.getElementById(id);
const pad = (n) => String(n).padStart(2, "0");
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const todayIso = () => iso(new Date());
const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / DAY_MS);
const fmt = (s, opts = { weekday: "short", month: "short", day: "numeric", year: "numeric" }) =>
  parse(s).toLocaleDateString(undefined, opts);
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : word.endsWith("s") ? "es" : "s"}`;

function defaultGoalDate() {
  const now = new Date();
  let d = new Date(now.getFullYear(), 3, 21);
  if (iso(d) < iso(now)) d = new Date(now.getFullYear() + 1, 3, 21);
  return iso(d);
}

function load() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  return {
    classes: s.classes && typeof s.classes === "object" ? s.classes : {},
    goalCount: Number(s.goalCount) > 0 ? Number(s.goalCount) : 100,
    goalDate: s.goalDate || defaultGoalDate(),
    earlier: Number(s.earlier) >= 0 ? Number(s.earlier) : 0,
  };
}
let state = load();
function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} }

function setCount(date, n) {
  const before = totals().done;
  if (n > 0) state.classes[date] = n; else delete state.classes[date];
  save(); renderAll();
  celebrateIfReached(before);
}

// Pop up when a change takes you from under the goal to the goal or past it.
function celebrateIfReached(before) {
  const goal = state.goalCount;
  if (before < goal && totals().done >= goal) {
    $("celebrate-text").textContent = `DIT! You've hit ${goal} classes!`;
    $("celebrate").showModal();
  }
}

// ---------- derived numbers ----------
function totals() {
  const t = todayIso();
  let attended = 0, booked = 0;
  for (const [d, n] of Object.entries(state.classes)) {
    if (d <= t) attended += n;
    else if (d <= state.goalDate) booked += n;
  }
  return { attended, booked, done: attended + state.earlier };
}

// ---------- Today tab ----------
function renderToday() {
  const t = todayIso();
  const { done, booked } = totals();
  const goal = state.goalCount;
  $("done").textContent = done;
  $("goal-label").textContent = goal;
  $("bar-fill").style.width = Math.min(100, (done / goal) * 100) + "%";
  $("bar-booked").style.width = Math.min(100 - Math.min(100, (done / goal) * 100), (booked / goal) * 100) + "%";

  const remaining = goal - done;
  const goalText = fmt(state.goalDate, { month: "long", day: "numeric" });
  let pace = "", detail = "";
  if (remaining <= 0) {
    pace = `🎉 Goal reached! ${done} classes.`;
  } else if (state.goalDate < t) {
    pace = `The goal date has passed. ${plural(remaining, "class")} short.`;
    detail = "Pick a new goal date below.";
  } else {
    // Days you can still go: today counts unless you've already logged a class today.
    const startOffset = state.classes[t] ? 1 : 0;
    const daysLeft = daysBetween(t, state.goalDate) + 1 - startOffset;
    if (daysLeft <= 0) {
      pace = `${plural(remaining, "class")} to go, and today is the goal date.`;
    } else {
      const perWeek = (remaining / daysLeft) * 7;
      const shown = perWeek >= 10 ? Math.round(perWeek) : perWeek.toFixed(1).replace(/\.0$/, "");
      pace = `Go <strong>${shown}</strong>× a week`;
      const every = daysLeft / remaining;
      const everyText = every >= 1.05
        ? `about every ${every.toFixed(1).replace(/\.0$/, "")} days`
        : remaining > daysLeft ? `more than once a day` : `every day`;
      detail = `${plural(remaining, "class")} in ${plural(daysLeft, "day")} (${everyText}) to hit ${goal} by ${goalText}.`;
      if (booked) detail += ` ${plural(booked, "class")} already booked, leaving ${plural(Math.max(0, remaining - booked), "class")} to book.`;
      const recent = recentPerWeek();
      if (recent !== null) {
        detail += recent >= perWeek
          ? ` You're averaging ${recent.toFixed(1)}/week lately: on track.`
          : ` You're averaging ${recent.toFixed(1)}/week lately: pick it up a little.`;
      }
    }
  }
  $("pace").innerHTML = pace;
  $("pace-detail").textContent = detail;

  if (!$("log-date").value) $("log-date").value = t;
  const d = $("log-date").value;
  const n = state.classes[d] || 0;
  const future = d > t;
  $("log-label").textContent = future ? (n ? "Book another" : "Mark as booked") : n ? "Went again" : "I went to class";
  $("log-minus").disabled = !n;
  const when = d === t ? "Today" : fmt(d);
  $("status").textContent = n ? `${when}: ${plural(n, "class")} ${future ? "booked" : "logged"}.` : "";

  $("goal-count").value = state.goalCount;
  $("goal-date").value = state.goalDate;
  $("earlier").value = state.earlier;
  $("reset-goal").hidden = state.goalCount === 100 && state.goalDate === defaultGoalDate();
}

// Classes per week over the last 28 days (only once you've been logging that long).
function recentPerWeek() {
  const t = todayIso();
  const dates = Object.keys(state.classes).filter((d) => d <= t).sort();
  if (!dates.length || daysBetween(dates[0], t) < 13) return null;
  const span = Math.min(28, daysBetween(dates[0], t) + 1);
  let n = 0;
  for (const d of dates) if (daysBetween(d, t) < span) n += state.classes[d];
  return (n / span) * 7;
}

$("log-plus").onclick = () => { const d = $("log-date").value || todayIso(); setCount(d, (state.classes[d] || 0) + 1); };
$("log-minus").onclick = () => { const d = $("log-date").value || todayIso(); setCount(d, (state.classes[d] || 0) - 1); };
$("log-date").onchange = renderToday;
$("goal-count").onchange = (e) => { const v = parseInt(e.target.value, 10); if (v > 0) state.goalCount = v; save(); renderAll(); };
$("goal-date").onchange = (e) => { if (e.target.value) state.goalDate = e.target.value; save(); renderAll(); };
$("earlier").onchange = (e) => { const before = totals().done; const v = parseInt(e.target.value, 10); state.earlier = v >= 0 ? v : 0; save(); renderAll(); celebrateIfReached(before); };
$("celebrate-close").onclick = () => $("celebrate").close();
$("reset-goal").onclick = () => { state.goalCount = 100; state.goalDate = defaultGoalDate(); save(); renderAll(); };

// ---------- History tab ----------
let viewMonth = (() => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), 1); })();
let editing = null;

function renderCalendar() {
  const t = todayIso();
  const y = viewMonth.getFullYear(), m = viewMonth.getMonth();
  $("month-title").textContent = viewMonth.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const cal = $("calendar");
  cal.innerHTML = DOW.map((d) => `<div class="dow">${d[0]}</div>`).join("");
  for (let i = 0; i < new Date(y, m, 1).getDay(); i++) cal.insertAdjacentHTML("beforeend", "<div></div>");
  const days = new Date(y, m + 1, 0).getDate();
  let attended = 0, booked = 0;
  for (let day = 1; day <= days; day++) {
    const d = iso(new Date(y, m, day));
    const n = state.classes[d] || 0;
    const cls = ["day"];
    if (n) { cls.push(d <= t ? "attended" : "booked"); d <= t ? (attended += n) : (booked += n); }
    if (d === t) cls.push("today");
    if (d === state.goalDate) cls.push("goal");
    if (d === editing) cls.push("editing");
    const b = document.createElement("button");
    b.type = "button"; b.className = cls.join(" ");
    b.innerHTML = `${day}${n > 1 ? `<span class="n">×${n}</span>` : ""}`;
    b.setAttribute("aria-label", `${fmt(d)}: ${n ? plural(n, "class") + (d > t ? " booked" : "") : "no class"}`);
    b.onclick = () => { editing = editing === d ? null : d; renderHistory(); };
    cal.appendChild(b);
  }
  const parts = [];
  if (attended) parts.push(`${plural(attended, "class")} attended`);
  if (booked) parts.push(`${booked} booked`);
  $("month-summary").textContent = parts.length ? parts.join(", ") + " this month." : "No classes this month.";
}

function renderEditor() {
  const ed = $("editor");
  if (!editing) { ed.hidden = true; return; }
  ed.hidden = false;
  const n = state.classes[editing] || 0;
  const future = editing > todayIso();
  $("editor-title").textContent = fmt(editing, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  $("ed-count").textContent = n;
  $("ed-minus").disabled = !n;
  $("editor-hint").textContent = future ? "Future date: classes here count as booked." : "Classes attended on this day.";
}
$("ed-plus").onclick = () => setCount(editing, (state.classes[editing] || 0) + 1);
$("ed-minus").onclick = () => setCount(editing, (state.classes[editing] || 0) - 1);
$("prev-month").onclick = () => { viewMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1); renderCalendar(); };
$("next-month").onclick = () => { viewMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1); renderCalendar(); };

function renderList() {
  const t = todayIso();
  const entries = Object.entries(state.classes).sort(([a], [b]) => (a < b ? 1 : -1));
  // Number attended classes in order, starting after the "earlier" ones.
  let k = state.earlier;
  const number = {};
  for (const [d, n] of [...entries].reverse()) if (d <= t) { number[d] = [k + 1, k + n]; k += n; }
  $("class-list").innerHTML = entries.length
    ? entries.map(([d, n]) => {
        const future = d > t;
        const label = future ? `booked${n > 1 ? ` ×${n}` : ""}` : number[d][0] === number[d][1] ? `#${number[d][0]}` : `#${number[d][0]}–${number[d][1]}`;
        return `<li${future ? ' class="future"' : ""}><span>${fmt(d)}</span><span class="num">${label}</span></li>`;
      }).join("")
    : `<li class="muted">No classes logged yet.</li>`;
}

function renderHistory() { renderCalendar(); renderEditor(); renderList(); }

// ---------- Stats tab ----------
function renderStats() {
  const t = todayIso();
  const past = Object.entries(state.classes).filter(([d]) => d <= t).sort(([a], [b]) => (a < b ? -1 : 1));
  const logged = past.reduce((s, [, n]) => s + n, 0);
  const now = new Date();
  const monthPrefix = t.slice(0, 7);
  const weekStart = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)));
  const thisMonth = past.filter(([d]) => d.startsWith(monthPrefix)).reduce((s, [, n]) => s + n, 0);
  const thisWeek = past.filter(([d]) => d >= weekStart).reduce((s, [, n]) => s + n, 0);

  let avg = "–", longestGap = "–", streak = 0, favorite = "–";
  if (past.length) {
    const weeks = Math.max(1, (daysBetween(past[0][0], t) + 1) / 7);
    avg = (logged / weeks).toFixed(1);
    let gap = 0;
    for (let i = 1; i < past.length; i++) gap = Math.max(gap, daysBetween(past[i - 1][0], past[i][0]) - 1);
    longestGap = past.length > 1 ? plural(gap, "day") : "–";
    // Week streak: consecutive Mon–Sun weeks with a class, counting back from this week
    // (this week doesn't break the streak if you haven't gone yet).
    const weekKey = (s) => { const d = parse(s); return iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7))); };
    const active = new Set(past.map(([d]) => weekKey(d)));
    let w = parse(weekStart);
    if (!active.has(iso(w))) w = new Date(w.getFullYear(), w.getMonth(), w.getDate() - 7);
    while (active.has(iso(w))) { streak++; w = new Date(w.getFullYear(), w.getMonth(), w.getDate() - 7); }
  }

  const dow = Array(7).fill(0);
  for (const [d, n] of past) dow[parse(d).getDay()] += n;
  if (logged) favorite = DOW_LONG[dow.indexOf(Math.max(...dow))];

  const tiles = [
    [totals().done, "total classes"],
    [thisWeek, "this week"],
    [thisMonth, "this month"],
    [avg, "per week (avg)"],
    [streak, "week streak"],
    [favorite === "–" ? favorite : favorite.slice(0, 3), "favorite day"],
    [longestGap, "longest break"],
  ];
  $("tiles").innerHTML = tiles.map(([v, l]) => `<div class="tile"><strong>${v}</strong><span>${l}</span></div>`).join("");

  // Monday-first day-of-week chart
  const order = [1, 2, 3, 4, 5, 6, 0];
  $("dow-chart").innerHTML = bars(order.map((i) => [DOW[i], dow[i]]));

  // Last 12 months
  const months = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = iso(d).slice(0, 7);
    months.push([d.toLocaleDateString(undefined, { month: "short" }), past.filter(([x]) => x.startsWith(key)).reduce((s, [, n]) => s + n, 0)]);
  }
  $("month-chart").innerHTML = bars(months);
}

function bars(rows) {
  const max = Math.max(1, ...rows.map(([, v]) => v));
  const top = Math.max(...rows.map(([, v]) => v));
  return rows.map(([label, v]) =>
    `<div class="r${v && v === top ? " top" : ""}"><span>${label}</span><div class="track"><div class="fill" style="width:${(v / max) * 100}%"></div></div><span class="v">${v}</span></div>`
  ).join("");
}

$("export").onclick = () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `pilates-backup-${todayIso()}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
};
$("import").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!data.classes || typeof data.classes !== "object") throw new Error();
    localStorage.setItem(KEY, JSON.stringify(data));
    state = load();
    renderAll();
  } catch {
    $("export").textContent = "Import failed";
    setTimeout(() => ($("export").textContent = "Export"), 2000);
  }
  e.target.value = "";
};

// ---------- tabs ----------
document.querySelectorAll(".tab").forEach((tab) => {
  tab.onclick = () => {
    document.querySelectorAll(".tab").forEach((t) => t.setAttribute("aria-selected", String(t === tab)));
    document.querySelectorAll("[role=tabpanel]").forEach((p) => (p.hidden = p.id !== `panel-${tab.dataset.tab}`));
  };
});

function renderAll() { renderToday(); renderHistory(); renderStats(); }
renderAll();

// Refresh when the app comes back to the foreground on a new day.
let lastDay = todayIso();
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && todayIso() !== lastDay) { lastDay = todayIso(); $("log-date").value = lastDay; renderAll(); }
});

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");

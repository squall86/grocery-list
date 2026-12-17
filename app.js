// Grocery list: the checklist PriceCheck sends to the phone. The list arrives after the '#' in a scanned
// link (never sent to any server), is kept in this phone's local storage, and works offline.
"use strict";

const LIST = "gl.list", TICKS = "gl.ticks", TAB = "gl.tab";
const $ = (s) => document.querySelector(s);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") e.className = v; else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : String(k));
  return e;   // text always goes in as text, never as HTML: a link's contents can't run code here
}

function merge(part) {
  let list = load(LIST, null);
  if (!list || list.id !== part.id) {   // a new send replaces the old list and its ticks
    list = { id: part.id, days: part.days, total: part.total, of: part.part[1], parts: {} };
    save(TICKS, {});
    localStorage.removeItem(TAB);
  }
  list.parts[part.part[0]] = part.stores;
  save(LIST, list);
}

async function readHash() {
  const data = location.hash.slice(1);
  if (!data) return;
  history.replaceState(null, "", location.pathname + location.search);   // keep the list out of the address bar
  try { merge(await decode(data)); notice(""); }
  catch { notice("That code didn't come through. Scan it again."); }
}

let undo = null, undoTimer = 0;

function setTick(line, state) {
  const ticks = load(TICKS, {});
  const before = ticks[line.key] ?? null;
  if (state) ticks[line.key] = state; else delete ticks[line.key];
  save(TICKS, ticks);
  if (state) {
    undo = () => { const t = load(TICKS, {}); if (before) t[line.key] = before; else delete t[line.key]; save(TICKS, t); render(); };
    $("#undo-text").textContent = state === "got" ? `Got ${line.name}` : `${line.name}: not here`;
    $("#undo").hidden = false;
    clearTimeout(undoTimer);
    undoTimer = setTimeout(() => { $("#undo").hidden = true; undo = null; }, 5000);
  }
  render();
}

function showUses(line) {
  $("#sheet-name").textContent = line.name;
  $("#sheet-need").textContent = [line.amount && `Need ${line.amount}`, line.title].filter(Boolean).join(" · ");
  $("#sheet-uses").replaceChildren(...(line.uses?.length
    ? line.uses.map(([dinner, amt]) => el("li", {}, dinner, el("span", {}, amt || "")))
    : [el("li", {}, "Not tied to a dinner")]));
  $("#sheet").showModal();
}

function row(line, store, state) {
  const walmart = store.k === "walmart";
  const side = el("div", { class: "side" });
  if (walmart && !state && line.place && line.place !== "?") {   // aisles come from Walmart's weekly re-check
    side.append(el("span", { class: "aisle" }, line.place));
  }
  if (!state) side.append(el("button", { class: "nothere", onclick: () => setTick(line, "not") }, "Not here"));
  if (state === "not") side.append(el("button", { class: "nothere", onclick: () => setTick(line, null) }, "Put back"));
  const alt = state === "not" ? el("div", { class: "alt" }, line.others?.length
    ? "Elsewhere: " + line.others.map(([s, p]) => `${s} ${p}`).join(" · ")
    : "Not priced anywhere else") : null;
  return el("li", { class: "line" + (state ? " " + state : "") },
    el("button", { class: "tick", "aria-label": (state === "got" ? "Untick " : "Got ") + line.name,
      onclick: () => setTick(line, state === "got" ? null : "got") }),
    el("div", { class: "body" },
      el("button", { class: "name", onclick: () => showUses(line) }, line.name), " ",
      el("span", { class: "amt" }, line.amount || ""),
      line.buy > 1 ? el("span", { class: "buy" }, `Buy ${line.buy}`) : null,
      (line.title || line.price) ? el("div", { class: "what" }, line.title || "",
        line.price ? [line.title ? " · " : "", el("b", {}, line.price)] : null) : null,
      alt),
    side);
}

function render() {
  const list = load(LIST, null);
  if (!list) {
    $("#days").textContent = "";
    $("#progress").hidden = true;
    $("#money").textContent = "";
    $("#tabs").replaceChildren();
    $("#list").replaceChildren(el("div", { class: "empty" }, "Scan a code from PriceCheck to load your list."));
    return;
  }
  const ticks = load(TICKS, {});
  const all = stores(list);
  let tab = localStorage.getItem(TAB);
  if (!all.some((s) => s.k === tab)) tab = all[0]?.k;
  const lines = all.flatMap((s) => s.lines);
  const done = lines.filter((l) => ticks[l.key]).length;
  const spent = lines.filter((l) => ticks[l.key] === "got").reduce((a, l) => a + dollars(l.price), 0);

  $("#days").textContent = dayText(list.days);
  $("#progress").hidden = false;
  $("#bar").style.width = lines.length ? `${(100 * done) / lines.length}%` : "0";
  $("#count").textContent = `${done} of ${lines.length} done`;
  $("#money").replaceChildren("In the cart ", el("b", {}, fmt(spent)), ` of about ${fmt((list.total || 0) / 100)}`);

  const got = Object.keys(list.parts).length;
  if (got < list.of && !$("#notice").dataset.error) {
    $("#notice").hidden = false;
    $("#notice").textContent = `Scanned ${got} of ${list.of} codes. Scan the rest to finish the list.`;
  } else if (!$("#notice").dataset.error) {
    $("#notice").hidden = true;
  }

  $("#tabs").replaceChildren(...all.map((s) => {
    const left = s.lines.filter((l) => !ticks[l.key]).length;
    return el("button", { role: "tab", "aria-selected": String(s.k === tab),
      onclick: () => { localStorage.setItem(TAB, s.k); render(); scrollTo(0, 0); } },
      s.n, el("small", {}, left ? `${left} left` : "✓"));
  }));

  const store = all.find((s) => s.k === tab);
  const out = [];
  if (!store) {
    out.push(el("div", { class: "empty" }, "Nothing on this list."));
  } else {
    const todo = store.lines.filter((l) => !ticks[l.key]);
    if (store.k === "walmart") {
      out.push(el("ul", {}, todo.map((l) => row(l, store, null))));
    } else {
      let section = null, ul = null;
      for (const l of todo) {
        if (l.section !== section) {
          section = l.section;
          out.push(el("h2", {}, section || "Other"), ul = el("ul"));
        }
        ul.append(row(l, store, null));
      }
    }
    if (!todo.length) out.push(el("div", { class: "empty" }, "All done here."));
    const not = store.lines.filter((l) => ticks[l.key] === "not");
    if (not.length) out.push(el("h2", {}, "Not here"), el("ul", {}, not.map((l) => row(l, store, "not"))));
    const gotLines = store.lines.filter((l) => ticks[l.key] === "got");
    if (gotLines.length) out.push(el("h2", {}, "Got it"), el("ul", {}, gotLines.map((l) => row(l, store, "got"))));
  }
  out.push(el("div", { class: "actions" }, el("button", { onclick: () => {
    if (confirm("Clear every tick and start this list over?")) { save(TICKS, {}); render(); }
  } }, "Start over")));
  $("#list").replaceChildren(...out);
}

function notice(text) {
  const n = $("#notice");
  if (text) { n.textContent = text; n.hidden = false; n.dataset.error = "1"; }
  else { delete n.dataset.error; }
}

// ---- keep the screen on while shopping -----------------------------------------------------------
let wake = null;
async function keepAwake() {
  try { if ("wakeLock" in navigator && document.visibilityState === "visible") wake = await navigator.wakeLock.request("screen"); }
  catch { /* not allowed or not supported: the phone just dims as usual */ }
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") keepAwake(); });

$("#undo-go").addEventListener("click", () => {
  clearTimeout(undoTimer);
  $("#undo").hidden = true;
  if (undo) { const u = undo; undo = null; u(); }
});
addEventListener("hashchange", async () => { await readHash(); render(); });
addEventListener("storage", render);   // another tab of this page changed the list

(async () => {
  await readHash();
  render();
  keepAwake();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
})();

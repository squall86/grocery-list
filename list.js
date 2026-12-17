// The checklist's logic that needs no page: reading a scanned code, joining its parts, adding up prices.
// Loaded before app.js; tests run it in Node.
"use strict";

// ---- reading a scanned link ---------------------------------------------------------------------
async function decode(s) {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (s.length % 4)) % 4);
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  const part = JSON.parse(await new Response(stream).text());   // Response.text() reads UTF-8
  if (part.v !== 1 || !part.id || !Array.isArray(part.part) || !Array.isArray(part.stores)) throw new Error("bad part");
  return part;
}

// ---- the list as shown ---------------------------------------------------------------------------
function stores(list) {   // parts in order, lines of a store split across parts joined back together
  const out = [];
  for (const n of Object.keys(list.parts).map(Number).sort((a, b) => a - b)) {
    for (const s of list.parts[n]) {
      let store = out.find((x) => x.k === s.k);
      if (!store) out.push(store = { k: s.k, n: s.n, lines: [] });
      for (const r of s.l) {
        if (store.lines.some((l) => l.name === r[0])) continue;
        const [name, amount, buy, title, price, place, section, uses, others] = r;
        store.lines.push({ key: s.k + "|" + name, name, amount, buy, title, price, place, section, uses, others });
      }
    }
  }
  return out;
}

const dollars = (price) => {   // "$3.18" and "about $9.98" count; "$4.37/lb" can't (no weight yet)
  if (!price || price.includes("/")) return 0;
  const m = /\$(\d+(?:\.\d+)?)/.exec(price);
  return m ? Number(m[1]) : 0;
};
const fmt = (d) => "$" + d.toFixed(2);

function dayText(days) {
  if (!days?.length) return "";
  const names = days.map((iso) => {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "short" }) + " " + d;
  });
  return `Dinners for ${names.join(" · ")}`;
}

if (typeof module !== "undefined") module.exports = { decode, stores, dollars, fmt, dayText };

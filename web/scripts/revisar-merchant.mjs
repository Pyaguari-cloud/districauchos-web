// Revisa /google-merchant.xml como lo haría Google: campos, límites, fotos, y que precio y disponibilidad sean iguales en la ficha.
// Uso: node scripts/revisar-merchant.mjs [http://localhost:3000] [cuántas fichas abrir, 0 = todas] [origen de las fotos]
const base = process.argv[2] ?? "https://districauchosvch.com", max = Number(process.argv[3] ?? 40), fotos = process.argv[4] ?? base;
const un = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, "&");
const res = await fetch(`${base}/google-merchant.xml`), xml = await res.text();
const malos = [], mal = (id, t) => malos.push(`${id}: ${t}`);
if (!res.ok || !/xml/.test(res.headers.get("content-type"))) mal("listado", `respuesta ${res.status}`);
const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => Object.fromEntries([...m[1].matchAll(/<g:(\w+)>([\s\S]*?)<\/g:\1>/g)].map((x) => [x[1], un(x[2])])));
if (/&(?!amp;|lt;|gt;|quot;)/.test(xml)) mal("listado", "XML con & suelto");
if (/costo|proveedor|ubicaci|stock_|quantity/i.test(xml.replace(/in_stock|out_of_stock/g, ""))) mal("listado", "aparece un dato privado");
const ids = new Set();
for (const i of items) {
  if (ids.has(i.id)) mal(i.id, "id repetido"); ids.add(i.id);
  for (const k of ["id", "title", "description", "link", "image_link", "availability", "price", "condition"]) if (!i[k]) mal(i.id, `falta ${k}`);
  if (i.id.length > 50 || i.title.length > 150 || i.description.length > 5000) mal(i.id, "texto muy largo");
  if (!/^\d+\.\d\d USD$/.test(i.price) || !(parseFloat(i.price) > 0)) mal(i.id, `precio ${i.price}`);
  if (!["in_stock", "out_of_stock"].includes(i.availability)) mal(i.id, i.availability);
}
const lista = max ? items.filter((_, n) => n % Math.max(1, Math.floor(items.length / max)) === 0) : items;
let vistas = 0;
async function revisar(i) {
  const u = new URL(i.link), r = await fetch(base + u.pathname), html = await r.text();
  if (!r.ok) return mal(i.id, `la ficha responde ${r.status}`);
  const p = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1])).find((x) => x["@type"] === "Product");
  if (!p?.offers) return mal(i.id, "la ficha no tiene precio para Google");
  if (`${p.offers.price} USD` !== i.price) mal(i.id, `precio ficha ${p.offers.price} / listado ${i.price}`);
  if (p.offers.availability.endsWith("/InStock") !== (i.availability === "in_stock")) mal(i.id, "disponibilidad distinta");
  if (p.image !== i.image_link || p.offers.url !== i.link || p.mpn !== i.mpn || p.brand?.name !== i.brand) mal(i.id, "foto, enlace, mpn o marca distinta");
  const grande = html.match(/text-4xl font-bold">\$([\d,.]+)</)?.[1]?.replace(",", "");
  if (grande !== p.offers.price) mal(i.id, `el precio grande de la página es ${grande}`);
  if (fotos !== "no") { const f = new URL(i.image_link), x = await fetch(fotos + f.pathname + f.search, { method: "HEAD" }); if (!x.ok || !/image/.test(x.headers.get("content-type"))) mal(i.id, `la foto responde ${x.status}`); }
  vistas++;
}
const cola = [...lista]; await Promise.all(Array.from({ length: 6 }, async () => { while (cola.length) { const i = cola.shift(); await revisar(i).catch((e) => mal(i.id, e.message)); } }));
console.log(`${items.length} productos (${items.filter((i) => i.availability === "in_stock").length} disponibles, ${items.filter((i) => i.brand).length} con marca), ${(xml.length / 1024).toFixed(0)} KB; ${vistas} fichas comparadas`);
console.log(malos.length ? `${malos.length} PROBLEMAS\n${malos.slice(0, 30).join("\n")}` : "TODO BIEN");
process.exit(malos.length ? 1 : 0);

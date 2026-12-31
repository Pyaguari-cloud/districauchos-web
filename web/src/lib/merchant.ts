import type { MerchantItem } from "./api";
import { displayTitle, partRef, sentenceCase } from "./format";

/**
 * Listado de productos para Google Merchant Center (RSS 2.0). Reglas: support.google.com/merchants/answer/7052112.
 * El precio y la disponibilidad deben ser los mismos que muestra la ficha. Nunca sale costo, cantidad ni ubicación.
 */
/** En mayúsculas: pedido del cliente, 2026-12-31. */
export const OWN_BRAND = "IMPORTADORA VCH";
/** Categoría de Google 899 = Vehicles & Parts > Vehicle Parts & Accessories > Motor Vehicle Parts. */
const GOOGLE_CATEGORY = "899";

const unique = (list: string[]) => [...new Map(list.map((x) => [x.toLowerCase(), x])).values()];

/** Corta en una palabra completa. */
function cut(text: string, max: number) {
  if (text.length <= max) return text;
  const part = text.slice(0, max);
  return part.slice(0, Math.max(part.lastIndexOf(" "), max - 30)).trim();
}

export function merchantDescription(i: { oem: string; description: string; title: string; vehicles: string[] }) {
  const ref = partRef(i.oem);
  const names = unique([i.title, ...i.description.split(" | ")].map(displayTitle).filter(Boolean));
  return cut(
    `${names.join(". ")}. ${ref.label === "OEM" ? `Reemplaza al código OEM ${ref.value}. ` : ""}${
      i.vehicles.length ? `Para ${i.vehicles.slice(0, 12).join(", ")}. ` : ""}Repuesto nuevo.`,
    5000,
  );
}

export function merchantTitle(i: Pick<MerchantItem, "oem" | "title">) {
  const ref = partRef(i.oem);
  const title = displayTitle(i.title);
  const has = title.toUpperCase().includes(ref.value.toUpperCase());
  const tail = ref.label === "OEM" && !has ? ` - OEM ${ref.value}` : "";
  return cut(title, 150 - tail.length) + tail;
}

const xml = (s: string) =>
  s
    // Caracteres de control: dañan el XML completo.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function merchantXml(items: MerchantItem[], site: string) {
  const entries = items.map((i) => {
    const fields: [string, string][] = [
      // El OEM es la clave de la ficha: no cambia aunque cambie el título o la opción principal.
      ["id", i.oem.replace(/\s+/g, "-").slice(0, 50)],
      ["title", merchantTitle(i)],
      ["description", merchantDescription(i)],
      ["link", `${site}/repuesto/${i.slug}`],
      ["image_link", new URL(i.image, site).href],
      ["availability", i.available ? "in_stock" : "out_of_stock"],
      ["price", `${i.pvp.toFixed(2)} USD`],
      ["condition", "new"],
      ["google_product_category", GOOGLE_CATEGORY],
    ];
    if (i.category) fields.push(["product_type", [i.category, i.subcategory].filter(Boolean).map((c) => sentenceCase(c!)).join(" > ")]);
    // De los demás no sabemos el fabricante: no se inventa la marca.
    if (i.isVch) fields.push(["brand", OWN_BRAND], ["mpn", i.code.slice(0, 70)]);
    return `<item>\n${fields.map(([k, v]) => `<g:${k}>${xml(v)}</g:${k}>`).join("\n")}\n</item>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
<channel>
<title>Districauchos VCH</title>
<link>${xml(site)}</link>
<description>Repuestos de caucho automotriz en Ecuador</description>
${entries.join("\n")}
</channel>
</rss>
`;
}

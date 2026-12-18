import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { AddToCart } from "@/components/AddToCart";
import { Availability } from "@/components/Availability";
import { DeliveryPromise } from "@/components/DeliveryPromise";
import { PartImage } from "@/components/PartImage";
import { VehicleFit } from "@/components/VehicleFit";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { getItem, type Vehicle } from "@/lib/api";
import { rowsFromYears, yearsText } from "@/lib/compat-match";
import { displayTitle, money, partRef, sentenceCase, vehicleLabel } from "@/lib/format";
import { merchantDescription, OWN_BRAND } from "@/lib/merchant";
import { quoteOneLink } from "@/lib/whatsapp";

const SITE_URL = process.env.SITE_URL ?? "https://districauchosvch.com";

type Props = { params: Promise<{ slug: string }> };

// Una sola llamada a la API por request aunque la usen metadata y página.
const load = cache(getItem);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const item = await load((await params).slug);
  if (!item) return { title: "Repuesto no encontrado", robots: { index: false } };
  const title = displayTitle(item.title);
  const ref = partRef(item.oem, item.variants[0]?.code);
  const vehicles = uniqueVehicles(item.vehicles).slice(0, 4).join(", ");
  const description = `${title}. ${ref.label} ${ref.value}${vehicles ? `. Compatible con ${vehicles}` : ""}. ${
    item.available ? "Disponible" : "Consulta disponibilidad"
  } en Districauchos, Quito. Cotiza por WhatsApp.`;
  return {
    title: `${title} (${ref.label} ${ref.value})`,
    description,
    alternates: { canonical: `/repuesto/${item.slug}` },
    openGraph: { title, description, url: `/repuesto/${item.slug}`, ...(item.image ? { images: [item.image] } : {}) },
  };
}

export default async function ItemPage({ params }: Props) {
  const item = await load((await params).slug);
  if (!item) notFound();

  const title = displayTitle(item.title);
  const vehicles = groupVehicles(item.vehicles);
  const compat = rowsFromYears(item.years);
  // La principal es la primera variante (disponible y más barata), la misma que usa la cotización.
  const main = item.variants[0];
  const ref = partRef(item.oem, main?.code);
  const wa = quoteOneLink({ oem: item.oem, code: main?.code, title, price: main?.pvp ?? item.pvpMin });
  const otherNames = item.description
    .split(" | ")
    .map(displayTitle)
    .filter((d) => d.toLowerCase() !== title.toLowerCase());

  // JSON-LD Product para Google. Precio y disponibilidad de la opción principal: deben coincidir con lo que se ve
  // en la página y con /google-merchant.xml, o Google rechaza el producto. Nunca la cantidad en stock.
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: title,
    description: merchantDescription({ ...item, vehicles: uniqueVehicles(item.vehicles) }),
    sku: main?.code ?? ref.value,
    category: item.category ?? undefined,
    // Marca y mpn solo de lo que es nuestro: el OEM es del fabricante del carro, no de esta pieza (va en la descripción).
    ...(item.isVch && main ? { brand: { "@type": "Brand", name: OWN_BRAND }, mpn: main.code } : {}),
    ...(main && main.pvp > 0 ? {
      offers: {
        "@type": "Offer",
        url: `${SITE_URL}/repuesto/${item.slug}`,
        price: main.pvp.toFixed(2),
        priceCurrency: "USD",
        availability: `https://schema.org/${main.available ? "InStock" : "OutOfStock"}`,
        itemCondition: "https://schema.org/NewCondition",
        seller: { "@type": "Organization", name: "Districauchos" },
      },
    } : {}),
    // Google pide URL absoluta.
    ...(item.image ? { image: new URL(item.image, SITE_URL).href } : {}),
  };

  return (
    <article className="flex flex-col gap-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      <nav aria-label="Ruta" className="text-sm text-muted">
        <ol className="flex flex-wrap gap-1">
          <li><Link href="/" className="underline underline-offset-2">Inicio</Link> /</li>
          {item.category && (
            <li>
              <Link href={`/buscar?categoria=${encodeURIComponent(item.category)}`} className="underline underline-offset-2">
                {sentenceCase(item.category)}
              </Link>{" "}
              /
            </li>
          )}
          <li aria-current="page" className="line-clamp-1">{ref.label} {ref.value}</li>
        </ol>
      </nav>

      <div className="grid gap-6 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <PartImage image={item.image} category={item.category} title={title} large />

        <div className="flex flex-col gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold leading-tight">{title}</h1>
            <p className="mt-1 text-muted">
              {ref.label === "OEM" ? "Código OEM" : "Código"}{" "}
              <span className="font-mono font-semibold text-brand-ink">{ref.value}</span>
              {item.oemAliases.length > 0 && <> · también {item.oemAliases.join(", ")}</>}
            </p>
          </div>

          <Availability available={item.available} stock={main?.stock ?? item.stock} />
          <VehicleFit vehicles={item.vehicles} compat={compat} />

          <div className="rounded-xl border border-line bg-white p-4">
            <p className="text-sm font-semibold uppercase tracking-wide text-muted">Precio público</p>
            <p className="font-display text-4xl font-bold">{money(main?.pvp ?? item.pvpMin)}</p>
            <p className="text-sm text-muted">IVA incluido</p>
            {item.pvpMin !== item.pvpMax && (
              <p className="text-sm text-muted">Hay opciones entre {money(item.pvpMin)} y {money(item.pvpMax)}, más abajo.</p>
            )}
            {item.mayorMin !== null && (
              <p className="mt-2 flex flex-wrap items-center gap-2">
                <span className="rounded bg-brand-red px-2 py-0.5 text-sm font-bold uppercase text-white">Por mayor</span>
                <span className="font-display text-2xl font-bold">desde {money(item.mayorMin)}</span>
                <span className="text-sm text-muted">al llevar $200 o más en productos Importadora VCH</span>
              </p>
            )}
          </div>

          <DeliveryPromise available={item.available} />
          {main && <AddToCart oem={item.oem} code={main.code} slug={item.slug} title={title} price={main.pvp} />}
          {wa && <WhatsAppButton href={wa} label="Cotizar solo este por WhatsApp" full />}

          {compat.length > 0 && (
            <section aria-labelledby="por-anio">
              <h2 id="por-anio" className="mb-2 font-display text-xl font-bold uppercase tracking-wide">Compatibilidad por año</h2>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[20rem] text-left text-sm">
                  <thead className="text-muted">
                    <tr>
                      <th scope="col" className="py-1.5 pr-3 font-semibold">Vehículo</th>
                      <th scope="col" className="py-1.5 pr-3 font-semibold">Motor</th>
                      <th scope="col" className="py-1.5 font-semibold">Años</th>
                    </tr>
                  </thead>
                  <tbody>
                    {compat.map((r, i) => (
                      <tr key={i} className="border-t border-line">
                        <td className="py-1.5 pr-3">{r.brand} {r.label ?? r.model}</td>
                        <td className="py-1.5 pr-3">{r.engine || "—"}</td>
                        <td className="py-1.5">{yearsText(r)}{r.verified ? "" : " *"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {compat.some((r) => !r.verified) && (
                <p className="mt-1 text-sm text-muted">* Por confirmar: te confirmamos el año exacto al cotizar.</p>
              )}
            </section>
          )}

          {vehicles.length > 0 && (
            <section aria-labelledby="compatibles">
              <h2 id="compatibles" className="mb-2 font-display text-xl font-bold uppercase tracking-wide">Vehículos compatibles</h2>
              <ul className="flex flex-col gap-1.5">
                {vehicles.map(({ brand, models }) => (
                  <li key={brand}>
                    <Link href={`/buscar?marca=${encodeURIComponent(brand)}`} className="font-semibold underline underline-offset-2">
                      {brand}
                    </Link>
                    {models.length > 0 && <span className="text-muted">: {models.join(", ")}</span>}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      {item.variants.length > 1 && (
        <section aria-labelledby="opciones" className="rounded-xl border border-line bg-white p-4">
          <h2 id="opciones" className="mb-1 font-display text-xl font-bold uppercase tracking-wide">
            {item.variants.length} opciones para este repuesto
          </h2>
          <p className="mb-3 text-sm text-muted">Mismo código OEM, distinto fabricante. Agrega al carrito la que prefieras.</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[26rem] text-left">
              <thead className="text-sm text-muted">
                <tr>
                  <th scope="col" className="py-2 pr-3 font-semibold">Código</th>
                  <th scope="col" className="py-2 pr-3 font-semibold">Precio</th>
                  <th scope="col" className="py-2 pr-3 font-semibold">Disponibilidad</th>
                  <th scope="col" className="py-2 font-semibold"><span className="sr-only">Agregar</span></th>
                </tr>
              </thead>
              <tbody>
                {item.variants.map((v) => (
                  <tr key={v.code} className="border-t border-line">
                    <td className="py-2 pr-3 font-mono text-sm">{v.code}</td>
                    <td className="py-2 pr-3">
                      {money(v.pvp)}
                      {v.precioMayor !== null && <span className="block text-sm text-brand-red">Por mayor {money(v.precioMayor)}</span>}
                    </td>
                    <td className="py-2 pr-3"><Availability available={v.available} stock={v.stock} /></td>
                    <td className="py-2 text-right">
                      <AddToCart compact oem={item.oem} code={v.code} slug={item.slug} title={title} price={v.pvp} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {otherNames.length > 0 && (
        <section aria-labelledby="tambien">
          <h2 id="tambien" className="mb-2 font-display text-xl font-bold uppercase tracking-wide">También conocido como</h2>
          <ul className="list-disc pl-5 text-muted">
            {otherNames.map((n) => <li key={n}>{n}</li>)}
          </ul>
        </section>
      )}
    </article>
  );
}

function groupVehicles(vehicles: Vehicle[]) {
  const map = new Map<string, string[]>();
  for (const v of vehicles) {
    const list = map.get(v.brand) ?? [];
    if (v.model) list.push(v.model);
    map.set(v.brand, list);
  }
  return [...map].map(([brand, models]) => ({ brand, models }));
}

function uniqueVehicles(vehicles: Vehicle[]) {
  return [...new Set(vehicles.map((v) => vehicleLabel(v.brand, v.model)))];
}

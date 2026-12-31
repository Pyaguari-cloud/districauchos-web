import type { Metadata } from "next";
import Link from "next/link";
import { negocio } from "@/content/negocio";

const { returns } = negocio;

export const metadata: Metadata = {
  title: "Política de devoluciones",
  description: `Tienes ${returns.days} días después de recibir tu compra en Districauchos VCH para pedir una devolución.`,
  alternates: { canonical: "/devoluciones" },
};

/** Solo lo confirmado por el cliente (2026-12-31). Google Merchant Center enlaza esta página. */
export default function ReturnsPage() {
  const h2 = "mt-6 font-display text-2xl font-bold uppercase tracking-wide";
  const a = "font-semibold underline underline-offset-2";
  return (
    <article className="mx-auto flex max-w-3xl flex-col gap-3 leading-relaxed">
      <h1 className="font-display text-3xl font-bold uppercase tracking-wide">Política de devoluciones</h1>

      <h2 className={h2}>Plazo</h2>
      <p>Tienes <strong>{returns.days} días</strong> después de recibir la mercadería para pedir la devolución.</p>

      <h2 className={h2}>Costo del envío</h2>
      <p>{returns.shipping}</p>

      <h2 className={h2}>Cómo pedirla</h2>
      <p>
        Escríbenos por WhatsApp o a <a href={`mailto:${negocio.email}`} className={a}>{negocio.email}</a> con el número de
        tu factura y el código del repuesto, o acércate a cualquiera de nuestros{" "}
        <Link href="/locales" className={a}>locales</Link>.
      </p>
    </article>
  );
}

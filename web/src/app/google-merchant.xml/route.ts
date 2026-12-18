import { getMerchantItems } from "@/lib/api";
import { merchantXml } from "@/lib/merchant";

/** Dirección que se registra en Google Merchant Center; Google la lee solo, una vez al día. */
const SITE_URL = process.env.SITE_URL ?? "https://districauchosvch.com";
export const dynamic = "force-dynamic";

export async function GET() {
  const items = await getMerchantItems().catch(() => []);
  // Vacío = algo falló: con error Google conserva el listado anterior; con un listado vacío borraría todos los productos.
  if (items.length === 0) return new Response("Listado no disponible", { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "3600" } });
  return new Response(merchantXml(items, SITE_URL), {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=900", "X-Robots-Tag": "noindex" },
  });
}

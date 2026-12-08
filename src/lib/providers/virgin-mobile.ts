import { BROWSER_HEADERS } from "@/lib/providers/_headers";
import { residentialFetch } from "@/lib/providers/_proxy";
import { maskMsisdn } from "@/lib/sanitize";
import type { LineResult } from "@/types";

const TIMEOUT_MS = 12_000;

// El portal de consulta se movió de www.virginmobile.mx a mi.virginmobile.mx
// (front Angular en /v1/consultatulinea). El host viejo ahora responde 301 de
// Cloudflare hacia HTML, así que el .json() tronaba y todo caía en el catch.
// El path del API es el mismo; solo cambió el host. Verificado 2026-08-13.
// Cloudflare responde 403 a la IP de datacenter del server: verificado el
// 2026-12-08, directo 403 en ~35 ms y por el proxy 200 en ~1.6 s. Por eso sale
// por `residentialFetch`.
const BASE = "https://mi.virginmobile.mx";

export async function loookupCURPInVirginMobile(
  curp: string,
): Promise<LineResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await residentialFetch(
      `${BASE}/api/v1/public/consulta-linea/findMsisdn`,
      {
        method: "POST",
        headers: {
          ...BROWSER_HEADERS,
          "Content-Type": "application/json",
          Origin: BASE,
          Referer: `${BASE}/v1/consultatulinea`,
        },
        body: JSON.stringify({ tipo_documento: "CURP", id_documento: curp }),
        signal: controller.signal,
      },
    );

    if (!res.ok) {
      console.error(`[virgin-mobile] ${res.status} ${res.statusText}`);
      return {
        company: "Virgin Mobile",
        lines: [],
        temporaryUnavailable: res.status === 403 || res.status === 429,
        error:
          res.status !== 403 && res.status !== 429
            ? "Failed to validate CURP with Virgin Mobile"
            : undefined,
      };
    }

    const data = (await res.json()) as {
      data?: { total_lineas?: number; lineas?: string[] };
    } | null;

    // Sin optional chaining, una respuesta sin `data` (mantenimiento, error de
    // negocio con otro shape) tiraba un TypeError que el catch convertía en
    // "temporaryUnavailable", escondiendo el problema real.
    if (!data?.data || (data.data.total_lineas ?? 0) === 0) {
      return { company: "Virgin Mobile", lines: [], isRegistered: false };
    }

    return {
      company: "Virgin Mobile",
      // No confiamos en que el operador ya lo mande enmascarado.
      lines: (data.data.lineas ?? []).map(maskMsisdn),
      isRegistered: true,
    };
  } catch (err) {
    const isTimeout = (err as Error)?.name === "AbortError";
    console.error("[virgin-mobile]", isTimeout ? "timeout" : err);
    return {
      company: "Virgin Mobile",
      lines: [],
      temporaryUnavailable: true,
    };
  } finally {
    clearTimeout(timer);
  }
}

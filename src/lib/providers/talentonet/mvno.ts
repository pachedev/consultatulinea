import { PROVIDER_TIMEOUT_MS } from "@/lib/data/content";
import { BROWSER_HEADERS } from "@/lib/providers/_headers";
import { describeShape, maskMsisdn } from "@/lib/sanitize";
import type { LineResult } from "@/types";

// Marcas de la plataforma TalentoNet, cada una consultada como lo hace su
// portal oficial (verificado 2026-12-08):
// - Bee Móvil, Red Aguila y Link Móvil: core.talentonet.com con el `brand` que
//   manda su portal. Link Móvil lo manda vacío. Una marca que el servidor no
//   reconoce responde 400 "La marca proporcionada no es valida.".
// - Newww: su portal propio (vinculacion.newww.mx) ya no usa TalentoNet.
// Todas responden directo desde el server de prod. Por el proxy ISP daban
// timeout (sus rangos están fichados), por eso se usa el fetch global.
// Una función por marca: una sola respuesta no puede mezclar "esta marca tiene
// líneas" con "esta otra no tiene registro".

const TALENTONET_URL =
  "https://core.talentonet.com/api/core/consulta_lineas_vinculacion";
const NEWWW_URL =
  "https://vinculacion.newww.mx/api/vinculacion/consulta_lineas_vinculacion";

// Los dos textos con los que TalentoNet responde 404 cuando no hay líneas.
const NOT_FOUND_MESSAGES = new Set([
  "No se encontraron registros para esta CURP.",
  "No se encontraron lineas vinculadas a esta CURP.",
]);

type Line = { numero_telefono?: unknown; numero_telefono_ofuscado?: unknown };

export const TALENTONET_PROVIDERS = [
  "Bee Móvil",
  "Link Móvil",
  "Newww",
  "Red Aguila",
];

async function lookup(
  company: string,
  url: string,
  numberField: keyof Line,
): Promise<LineResult> {
  const tag = `[talentonet:${company}]`;
  const unavailable: LineResult = {
    company,
    lines: [],
    temporaryUnavailable: true,
  };

  try {
    const res = await fetch(url, {
      headers: { ...BROWSER_HEADERS, Accept: "application/json" },
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    });
    const data = (await res.json().catch(() => null)) as {
      code?: unknown;
      msg?: unknown;
      data?: unknown;
    } | null;

    // Su 404 también puede ser una ruta movida o el WAF: solo el `msg`
    // conocido significa "esta CURP no tiene líneas".
    if (res.status === 404) {
      if (typeof data?.msg === "string" && NOT_FOUND_MESSAGES.has(data.msg)) {
        return { company, lines: [], isRegistered: false };
      }
      console.error(`${tag} 404 con cuerpo inesperado:`, describeShape(data));
      return unavailable;
    }

    if (!res.ok) {
      // Solo el status: el cuerpo de error puede repetir datos del titular.
      console.error(`${tag} HTTP ${res.status}`);
      if (res.status === 403 || res.status === 429) return unavailable;
      return {
        company,
        lines: [],
        error: `Failed to validate CURP with ${company}`,
      };
    }

    // Un 200 solo confirma algo si trae la forma que lee el portal.
    if (data?.code !== 200 || !Array.isArray(data.data)) {
      console.error(`${tag} 200 con forma inesperada:`, describeShape(data));
      return unavailable;
    }

    const lines = (data.data as Line[])
      .map((line) => line?.[numberField])
      .filter((value) => String(value ?? "").replace(/\D/g, "").length >= 4)
      .map(maskMsisdn);

    if (data.data.length === 0) {
      return { company, lines: [], isRegistered: false };
    }
    return { company, lines, isRegistered: true };
  } catch (err) {
    const name = (err as Error)?.name;
    const isTimeout = name === "TimeoutError" || name === "AbortError";
    console.error(tag, isTimeout ? "timeout" : err);
    return unavailable;
  }
}

const talentoNetUrl = (curp: string, brand: string) =>
  `${TALENTONET_URL}?curp=${encodeURIComponent(curp)}&brand=${brand}`;

export async function lookupCURPInBeeMovil(curp: string): Promise<LineResult> {
  return lookup(
    "Bee Móvil",
    talentoNetUrl(curp, "BEE_MOVIL"),
    "numero_telefono",
  );
}

export async function lookupCURPInLinkMovil(curp: string): Promise<LineResult> {
  return lookup("Link Móvil", talentoNetUrl(curp, ""), "numero_telefono");
}

export async function lookupCURPInRedAguila(curp: string): Promise<LineResult> {
  return lookup(
    "Red Aguila",
    talentoNetUrl(curp, "REDAGUILA"),
    "numero_telefono",
  );
}

export async function lookupCURPInNewww(curp: string): Promise<LineResult> {
  return lookup(
    "Newww",
    `${NEWWW_URL}?curp=${encodeURIComponent(curp)}`,
    "numero_telefono_ofuscado",
  );
}

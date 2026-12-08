import { PROVIDER_TIMEOUT_MS } from "@/lib/data/content";
import { BROWSER_HEADERS } from "@/lib/providers/_headers";
import { describeShape, maskMsisdn } from "@/lib/sanitize";
import type { LineResult } from "@/types";

// Plataforma de Absoluteteck S.A. de C.V.: cada marca expone
// `GET /api/consulta-vinculacion?curp=` en su propio dominio (verificado
// 2026-12-08). Responde 200 `{"message":"Operación exitosa","records":[...]}`;
// el portal muestra `records[].linea`.
//
// El portal valida un Turnstile en el navegador contra api.absoluteteck.com,
// pero este endpoint no recibe ni exige el token. Si empiezan a exigirlo, la
// consulta fallará (no-ok) y la tarjeta enlazará al portal; en ese caso hay
// que pausar las dos marcas en operators.ts.
// Directo desde el server responde en ~0.5 s; no hace falta proxy.

type Record = { linea?: unknown };

export const ABSOLUTETECK_PROVIDERS = [
  "Jamachulel Móvil",
  "Por Amor a Puebla Conecta",
];

async function lookup(company: string, host: string, curp: string) {
  const tag = `[absoluteteck:${company}]`;
  const unavailable: LineResult = {
    company,
    lines: [],
    temporaryUnavailable: true,
  };

  try {
    const res = await fetch(
      `https://${host}/api/consulta-vinculacion?curp=${encodeURIComponent(curp)}`,
      {
        headers: { ...BROWSER_HEADERS, Accept: "application/json" },
        signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
      },
    );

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

    const data = (await res.json().catch(() => null)) as {
      records?: unknown;
    } | null;

    // Un 200 solo confirma algo si trae la lista que lee el portal.
    if (!Array.isArray(data?.records)) {
      console.error(`${tag} 200 con forma inesperada:`, describeShape(data));
      return unavailable;
    }

    if (data.records.length === 0) {
      return { company, lines: [], isRegistered: false };
    }

    const lines = (data.records as Record[])
      .map((record) => record?.linea)
      .filter((value) => String(value ?? "").replace(/\D/g, "").length >= 4)
      .map(maskMsisdn);
    return { company, lines, isRegistered: true };
  } catch (err) {
    const name = (err as Error)?.name;
    const isTimeout = name === "TimeoutError" || name === "AbortError";
    console.error(tag, isTimeout ? "timeout" : err);
    return unavailable;
  }
}

export async function lookupCURPInJamachulel(
  curp: string,
): Promise<LineResult> {
  return lookup("Jamachulel Móvil", "www.jamachulelmovil.com", curp);
}

export async function lookupCURPInPorAmorAPuebla(
  curp: string,
): Promise<LineResult> {
  return lookup(
    "Por Amor a Puebla Conecta",
    "www.poramorapueblaconecta.com",
    curp,
  );
}

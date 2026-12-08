import { createCipheriv } from "node:crypto";
import { PROVIDER_TIMEOUT_MS } from "@/lib/data/content";
import { residentialFetch as undiciFetch } from "@/lib/providers/_proxy";
import { describeShape, maskMsisdn } from "@/lib/sanitize";
import type { LineResult } from "@/types";

const SECRET_KEY = "key_t3lcel_prod";

export const FREEDOMPOP_PROVIDERS = [
  "AhorroCel",
  "Chedraui Móvil",
  "Freedompop",
  "OXXO CEL",
  "OUI",
  "Uber Cel",
  "Yobi Telecom",
];

function encrypt(text: string): string {
  const key = Buffer.from(SECRET_KEY.substring(0, 16).padEnd(16, "\0"), "utf8");
  const cipher = createCipheriv("aes-128-ecb", key, null);
  cipher.setAutoPadding(true);
  const encrypted = Buffer.concat([
    cipher.update(text, "utf8"),
    cipher.final(),
  ]);
  return encrypted.toString("base64");
}

// Desde la versión 2026.12.03.02 del portal, el `processid` va cifrado con la
// misma clave que la CURP. En claro, la API responde 500 `responseCode: 5` a
// todo: ese era el error de prod (verificado 2026-12-08). El captcha deslizante
// que agregó esa versión solo se aplica en el navegador.
function generateProcessId(): string {
  let id = "";
  for (let i = 0; i < 15; i++) id += Math.floor(Math.random() * 10).toString();
  return encrypt(`OMV${id}`);
}

// Sin líneas, la API ahora responde HTTP 403 con este código (antes era 200
// `responseCode: 0` con `subscription` vacía). Solo el código y el texto
// conocidos significan "sin registro"; otro 403 sigue siendo un fallo.
const NO_INFO_CODE = 8;
const NO_INFO_MESSAGE = "No hay información disponible";

const MAX_ATTEMPTS = 3;
const RETRY_DELAY_MS = 500;
// Solo se reintenta lo que el propio endpoint marca como fallo externo
// (`responseCode: 3`). Una respuesta HTTP 4xx/5xx de vinculatulinea.com ha sido
// persistente (500 `responseCode: 5` el 2026-12-08, igual directo y por proxy):
// reintentarla solo sumaba ~5 s por consulta (1.5 s de espera + 2 viajes).

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

type FetchResult =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; transient: boolean; retryable: boolean; status?: number };

async function fetchSubscriptions(encryptedCURP: string): Promise<FetchResult> {
  const url =
    "https://vinculatulinea.com/omv-lineas/v1/omv-services/subscriptions-by-curp?pathName=freedompop&apiName=getSubscriptionsbyCURP";
  const auth = Buffer.from("admin:admin123").toString("base64");
  const response = await undiciFetch(url, {
    method: "GET",
    signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    headers: {
      accept: "application/json",
      "accept-encoding": "gzip, deflate, br",
      "accept-language": "en-US,en;q=0.6",
      authorization: `Basic ${auth}`,
      "content-type": "application/json",
      operation_context: "MY_LINES",
      priority: "u=1, i",
      processid: generateProcessId(),
      referer: "https://vinculatulinea.com/freedompop/my-lines",
      "sec-ch-ua": '"Chromium";v="149", "Not)A;Brand";v="24"',
      "sec-ch-ua-mobile": "?0",
      "sec-ch-ua-platform": '"Linux"',
      "sec-fetch-dest": "empty",
      "sec-fetch-mode": "cors",
      "sec-fetch-site": "same-origin",
      "sec-gpc": "1",
      "user-agent":
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36",
      "x-client-data": encryptedCURP,
      "y-client-data": "false",
    },
  });

  const data = (await response.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;

  if (
    data?.responseCode === NO_INFO_CODE &&
    typeof data.responseMessage === "string" &&
    data.responseMessage.startsWith(NO_INFO_MESSAGE)
  ) {
    return { ok: true, data };
  }

  if (!response.ok) {
    console.error(
      `[freedompop] HTTP ${response.status} — body:`,
      describeShape(data),
    );
    return {
      ok: false,
      transient: true,
      retryable: false,
      status: response.status,
    };
  }

  if (!data) {
    console.error("[freedompop] Empty or invalid JSON response");
    return { ok: false, transient: false, retryable: false };
  }

  if (data.responseCode === 3) {
    console.error("[freedompop] External service error:", data.responseMessage);
    return { ok: false, transient: true, retryable: true };
  }

  return { ok: true, data };
}

const BRAND_MAP: Record<string, string> = {
  oxxocel: "OXXO CEL",
  freedompop: "Freedompop",
  oui: "OUI",
  "uber cel": "Uber Cel",
  ahorrocel: "AhorroCel",
  "chedraui móvil": "Chedraui Móvil",
  "yobi telecom": "Yobi Telecom",
};

// Single endpoint covers all FREEDOMPOP_PROVIDERS; returns one result per brand
export async function lookupCURPInFreedompop(
  curp: string,
): Promise<LineResult[]> {
  const encryptedCURP = encrypt(curp);

  let result = await fetchSubscriptions(encryptedCURP);
  for (
    let attempt = 1;
    !result.ok && result.retryable && attempt < MAX_ATTEMPTS;
    attempt++
  ) {
    await sleep(RETRY_DELAY_MS * attempt);
    result = await fetchSubscriptions(encryptedCURP);
  }

  if (!result.ok) {
    return FREEDOMPOP_PROVIDERS.map((company) => ({
      company,
      lines: [],
      error: result.transient
        ? `External service error from ${company}`
        : `Invalid response from ${company}`,
    }));
  }

  const data = result.data;

  if (
    data.responseCode === NO_INFO_CODE ||
    (data.responseCode === 0 &&
      Array.isArray(data.subscription) &&
      data.subscription.length === 0)
  ) {
    return FREEDOMPOP_PROVIDERS.map((company) => ({
      company,
      lines: [],
      isRegistered: false,
    }));
  }

  const subscriptions = (data.subscription ?? []) as Array<{
    descripcion: string;
    msisdn: string;
  }>;

  const byBrand = new Map<string, string[]>();
  for (const sub of subscriptions) {
    const raw = sub.descripcion
      .replace(/^Número\s+/i, "")
      .replace(/:\s*$/, "")
      .trim();
    const brand = BRAND_MAP[raw.toLowerCase()] ?? raw;
    if (!byBrand.has(brand)) byBrand.set(brand, []);
    // El operador entrega el número completo: se enmascara aquí mismo.
    byBrand.get(brand)?.push(maskMsisdn(sub.msisdn));
  }

  return FREEDOMPOP_PROVIDERS.map((company) => {
    const lines = byBrand.get(company) ?? [];
    return {
      company,
      lines,
      isRegistered: lines.length > 0,
    };
  });
}

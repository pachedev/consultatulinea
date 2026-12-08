import { BROWSER_HEADERS } from "@/lib/providers/_headers";
import { residentialFetch as proxyFetch } from "@/lib/providers/_proxy";
import { stripCURPs } from "@/lib/sanitize";
import type { LineResult } from "@/types";

const TIMEOUT_MS = 12_000;
const BASE = "https://consultavinculacion.megamovil.mx";

// Debe coincidir con el nombre usado en operators.ts, _portals.ts y
// consultaUrls.ts: si no, ni el portal de consulta manual ni el override de
// estado del backend hacen match con las tarjetas de resultados.
const COMPANY = "Mega Móvil";

function signal12s(): AbortController {
  const c = new AbortController();
  setTimeout(() => c.abort(), TIMEOUT_MS);
  return c;
}

// Su nginx devuelve 502 de forma intermitente (2026-12-08: la portada dio
// 200, 502, 200 en tres intentos seguidos y una consulta real falló con 502 en
// validaCURP). Un reintento corto lo absorbe. Solo errores de gateway: un 500
// es del propio portal y reintentarlo no cambia nada (ver freedompop.ts).
const GATEWAY_ERRORS = new Set([502, 503, 504]);
const RETRY_DELAY_MS = 500;

type ProxyResponse = Awaited<ReturnType<typeof proxyFetch>>;

async function fetchWithGatewayRetry(
  url: string,
  headers: Record<string, string>,
): Promise<ProxyResponse> {
  const res = await proxyFetch(url, { headers, signal: signal12s().signal });
  if (!GATEWAY_ERRORS.has(res.status)) return res;
  await res.body?.cancel().catch(() => {});
  console.error(
    `[megamovil] ${res.status} en ${new URL(url).pathname}, reintento`,
  );
  await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
  return proxyFetch(url, { headers, signal: signal12s().signal });
}

export async function lookupCURPInMegamovil(curp: string): Promise<LineResult> {
  try {
    const sessionRes = await fetchWithGatewayRetry(BASE, BROWSER_HEADERS);
    const cookies = sessionRes.headers.getSetCookie().join(";");
    // Solo necesitamos el Set-Cookie: descartamos el HTML de la home sin
    // descargarlo entero → ahorra ancho de banda del proxy residencial.
    await sessionRes.body?.cancel().catch(() => {});

    const validationRes = await fetchWithGatewayRetry(
      `${BASE}/validaCURP?curp=${curp}`,
      { ...BROWSER_HEADERS, Cookie: cookies },
    );

    if (!validationRes.ok) {
      const body = await validationRes.text().catch(() => "");
      // Solo status y tamaño: el HTML de error de su nginx no aporta nada.
      console.error(
        `[megamovil] validation ${validationRes.status} — cuerpo de ${body.length} caracteres`,
      );
      // Un gateway caído, un 5xx del portal o un bloqueo es pasajero: "no
      // disponible" con enlace al portal, no "error al consultar". El 500 no se
      // reintenta, pero tampoco es culpa de la consulta: el 2026-12-08 su
      // backend respondió 32 veces 500 (HTML de ~39 KB) en dos horas.
      const transient =
        validationRes.status >= 500 ||
        validationRes.status === 403 ||
        validationRes.status === 429;
      return {
        company: COMPANY,
        lines: [],
        temporaryUnavailable: transient,
        error: transient
          ? undefined
          : "Failed to validate CURP with Mega Móvil",
      };
    }

    const data = (await validationRes.json()) as {
      message?: string;
      status?: string;
      code?: string;
    } | null;

    // status "ERROR" es un fallo de su backend, nunca "sin líneas": su propio
    // JS (app.js?220120260000) muestra `message` como error, o manda a
    // index.jsp?error=1 si es "Error general". Visto en prod el 2026-12-08:
    // {"status":"ERROR","message":"Tiempo de espera excedido."}. Antes lo
    // tratábamos como "sin registro": un falso negativo. Una CURP mal formada
    // no llega aquí, porque el route la valida antes.
    if (data?.status === "ERROR") {
      console.error(
        `[megamovil] status ERROR: ${String(stripCURPs(String(data.message ?? ""))).slice(0, 80)}`,
      );
      return { company: COMPANY, lines: [], temporaryUnavailable: true };
    }

    // OJO: la semántica de `code` es al revés de lo que parece, y el portal la
    // cambió (app.js?220120260000). Su propio JS hace:
    //   code == "0" → window.location.href = 'list.jsp'   (SÍ hay líneas)
    //   else        → muestra el form que pide 10 dígitos (NO hay líneas por CURP)
    // Antes tratábamos code "0" como "sin registro" y pegábamos a list.jsp en el
    // caso contrario, que es justo cuando no hay sesión que listar: list.jsp
    // respondía 500 y cada consulta salía como "temporalmente no disponible".
    // Verificado 2026-08-13: CURP sin líneas → OK/code "1", list.jsp → 500.
    if (data?.code !== "0") {
      return { company: COMPANY, lines: [], isRegistered: false };
    }

    const listRes = await fetchWithGatewayRetry(`${BASE}/list.jsp`, {
      ...BROWSER_HEADERS,
      Cookie: cookies,
    });

    // Aquí sí sabemos que hay líneas (code "0"), pero no cuáles: sin list.jsp no
    // podemos enumerarlas, así que reportamos indisponible con el portal oficial
    // en lugar de devolver un "sin registro" falso.
    if (!listRes.ok) {
      await listRes.body?.cancel().catch(() => {});
      console.error(
        `[megamovil] list.jsp ${listRes.status} ${listRes.statusText}`,
      );
      return { company: COMPANY, lines: [], temporaryUnavailable: true };
    }

    const html = await listRes.text().catch(() => "");
    const lines = html.match(/(\*{6}\d{4})/g) ?? [];

    // Sin volcar el cuerpo: trae datos personales del titular.
    console.log("[megamovil] registered");

    // code "0" ya confirma vinculación; si el HTML cambió y no pudimos extraer
    // los números, marcamos registrada sin líneas (el front muestra
    // "Número oculto") en vez de perder el dato.
    return {
      company: COMPANY,
      lines,
      isRegistered: true,
    };
  } catch (err) {
    console.error(
      "[megamovil]",
      (err as Error)?.name === "AbortError" ? "timeout" : err,
    );
    return { company: COMPANY, lines: [], temporaryUnavailable: true };
  }
}

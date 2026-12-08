import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ACTIVE_LOOKUP_PROVIDERS } from "@/lib/data/content";
import { lookupCURPInABIB } from "@/lib/providers/abib";
import {
  lookupCURPInJamachulel,
  lookupCURPInPorAmorAPuebla,
} from "@/lib/providers/absoluteteck";
import { lookupCURPInDialo } from "@/lib/providers/dialo";
import {
  FREEDOMPOP_PROVIDERS,
  lookupCURPInFreedompop,
} from "@/lib/providers/freedompop";
import { lookupCURPInMegamovil } from "@/lib/providers/megamovil";
import { lookupCURPInMirlo } from "@/lib/providers/mirlo";
import { lookupCURPINNextorMovil } from "@/lib/providers/nextor-movil";
import { lookupCURPInSorcel } from "@/lib/providers/sorcel";
import {
  lookupCURPInBeeMovil,
  lookupCURPInLinkMovil,
  lookupCURPInNewww,
  lookupCURPInRedAguila,
} from "@/lib/providers/talentonet/mvno";
import { lookupCURPInViasat } from "@/lib/providers/viasat";
import { loookupCURPInVirginMobile } from "@/lib/providers/virgin-mobile";
import { loookupCURPINWeeex } from "@/lib/providers/weex";

// Mega Móvil sale por el proxy residencial, no por el fetch global.
const proxyFetch = vi.hoisted(() => vi.fn());
const sessionClose = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@/lib/providers/_proxy", () => ({
  residentialFetch: proxyFetch,
  proxyFetch,
  newResidentialSession: () => ({ fetch: proxyFetch, close: sessionClose }),
  hasProxy: false,
  hasResidentialProxy: false,
}));

const CURP = "ZAZZ000101HDFZZZ07";

function mockFetch(
  body: unknown,
  init: { ok?: boolean; status?: number } = {},
) {
  const ok = init.ok ?? true;
  const fetchMock = vi.fn().mockResolvedValue({
    ok,
    status: init.status ?? (ok ? 200 : 500),
    statusText: ok ? "OK" : "Error",
    json: async () => body,
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ACTIVE_LOOKUP_PROVIDERS", () => {
  // La barra de progreso divide entre esta constante. Si alguien agrega o
  // comenta un provider en la ruta y no la actualiza, el avance miente.
  it("coincide con los providers activos de /api/lookup", () => {
    const source = readFileSync(
      join(process.cwd(), "src/app/api/lookup/route.ts"),
      "utf8",
    );
    const active = source
      .split("\n")
      .filter((line) => /^\s{4}provider: "/.test(line)).length;

    expect(active).toBe(ACTIVE_LOOKUP_PROVIDERS);
  });

  // Bait, Red Potencia y Wiicel figuraban como "soportadas" sin que ningún
  // provider las consultara: el sitio prometía una cobertura que no existía y
  // el aviso de "no cubre" las omitía.
  // Solo cuentan los providers ACTIVOS del route: un nombre en _portals.ts o en
  // un provider comentado (TalentoNet tenía a Link Móvil) no es cobertura.
  it("toda operadora soportada la cubre un provider activo", async () => {
    const { readdirSync } = await import("node:fs");
    const { OPERATORS, getOperatorDisplayStatus } = await import(
      "@/lib/data/operators"
    );
    const route = readFileSync(
      join(process.cwd(), "src/app/api/lookup/route.ts"),
      "utf8",
    );
    const activeFns = [...route.matchAll(/^\s{4}lookupFunction: (\w+),/gm)].map(
      (m) => m[1],
    );
    expect(activeFns.length).toBe(ACTIVE_LOOKUP_PROVIDERS);

    const dir = join(process.cwd(), "src/lib/providers");
    const files = readdirSync(dir, { recursive: true, encoding: "utf8" })
      .filter((f) => f.endsWith(".ts") && !f.split("/").pop()?.startsWith("_"))
      .map((f) => readFileSync(join(dir, f), "utf8"))
      .filter((src) =>
        activeFns.some((fn) =>
          new RegExp(`export async function ${fn}\\b`).test(src),
        ),
      )
      .join("\n")
      .toLowerCase();
    const missing = OPERATORS.filter(
      (o) => getOperatorDisplayStatus(o) === "supported",
    )
      .map((o) => o.name)
      .filter((name) => !files.includes(name.toLowerCase()));

    expect(missing).toEqual([]);
  });

  // AT&T responde lo mismo para cualquier CURP (MisLíneas 88030e0): activarlo
  // mostraría a todos dos líneas falsas.
  it("AT&T sigue fuera del fan-out", () => {
    const source = readFileSync(
      join(process.cwd(), "src/app/api/lookup/route.ts"),
      "utf8",
    );
    expect(source).not.toMatch(/^\s{4}provider: "AT&T"/m);
  });
});

describe("viasat", () => {
  // Respuesta real capturada con una CURP ficticia (2026-11-20).
  it("reporta sin registro con la lista vacía", async () => {
    mockFetch({
      result: "success",
      message: "Transacción existosa",
      code: 1,
      data: { list: [] },
    });

    const result = await lookupCURPInViasat(CURP);

    expect(result.isRegistered).toBe(false);
    expect(result.temporaryUnavailable).toBeUndefined();
  });

  it("enmascara el DN y omite los vínculos rechazados", async () => {
    mockFetch({
      result: "success",
      data: {
        list: [
          { DN: "5551234567", linkStatus: "ACTIVE" },
          { DN: 5559876543, linkStatus: "IN_PROCESS" },
          { DN: "5550000000", linkStatus: "REJECTED" },
        ],
      },
    });

    const result = await lookupCURPInViasat(CURP);

    expect(result.isRegistered).toBe(true);
    expect(result.lines).toEqual([
      "Viasat: ******4567",
      "Viasat: ******6543 (en proceso de validación)",
    ]);
    const text = JSON.stringify(result);
    expect(text).not.toContain("5551234567");
    expect(text).not.toContain("5559876543");
    expect(text).not.toContain("0000");
  });

  it("solo rechazados es sin registro", async () => {
    mockFetch({
      result: "success",
      data: { list: [{ DN: "5550000000", linkStatus: "REJECTED" }] },
    });

    expect((await lookupCURPInViasat(CURP)).isRegistered).toBe(false);
  });

  it("no afirma nada ante una forma desconocida", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockFetch({ result: "error", message: "falla" });

    const result = await lookupCURPInViasat(CURP);

    expect(result.isRegistered).toBeUndefined();
    expect(result.temporaryUnavailable).toBe(true);
  });

  it("marca error ante un 500", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockFetch({}, { ok: false, status: 500 });

    const result = await lookupCURPInViasat(CURP);

    expect(result.error).toBeDefined();
    expect(result.isRegistered).toBeUndefined();
  });
});

describe("weex", () => {
  // Respuesta real capturada del portal (2026-08-13).
  it("reporta sin registro cuando no hay líneas", async () => {
    mockFetch({ obj: { dnActiveByCurpRfc: [] }, error: { code: 0, retry: 0 } });

    const result = await loookupCURPINWeeex(CURP);

    expect(result.isRegistered).toBe(false);
    expect(result.lines).toEqual([]);
    expect(result.error).toBeUndefined();
  });

  it("enmascara los números que devuelve el API", async () => {
    mockFetch({
      obj: {
        dnActiveByCurpRfc: [
          { msisdn: "5551234567", provider: "Weex", id: 1, searchData: CURP },
        ],
      },
      error: { code: 0, retry: 0 },
    });

    const result = await loookupCURPINWeeex(CURP);

    expect(result.isRegistered).toBe(true);
    expect(result.lines).toEqual(["Weex: ******4567"]);
    // El número completo nunca debe salir del provider.
    expect(JSON.stringify(result)).not.toContain("5551234567");
  });

  it("no afirma 'sin registro' ante un error de negocio", async () => {
    mockFetch({ obj: {}, error: { code: 99, message: "falla" } });

    const result = await loookupCURPINWeeex(CURP);

    expect(result.temporaryUnavailable).toBe(true);
    expect(result.isRegistered).toBeUndefined();
  });
});

describe("mega móvil", () => {
  // El portal responde `code` al revés de lo que sugiere el nombre:
  // "0" = hay líneas vinculadas, cualquier otro = no hay (pide un número).
  const session = {
    ok: true,
    status: 200,
    statusText: "OK",
    headers: { getSetCookie: () => ["JSESSIONID=abc"] },
    body: { cancel: async () => {} },
  };

  const jsonRes = (json: unknown) => ({ ...session, json: async () => json });
  const htmlRes = (html: string, ok = true) => ({
    ...session,
    ok,
    status: ok ? 200 : 500,
    statusText: ok ? "OK" : "Server Error",
    text: async () => html,
  });

  beforeEach(() => {
    proxyFetch.mockReset();
  });

  const gateway = (status: number) => ({
    ...session,
    ok: false,
    status,
    statusText: "Bad Gateway",
    text: async () => "<html>502 Bad Gateway</html>",
  });

  describe("reintento ante errores de gateway", () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.spyOn(console, "error").mockImplementation(() => {});
    });
    afterEach(() => vi.useRealTimers());

    it("un 502 en validaCURP seguido de OK da una consulta normal", async () => {
      proxyFetch
        .mockResolvedValueOnce(session)
        .mockResolvedValueOnce(gateway(502))
        .mockResolvedValueOnce(
          jsonRes({ status: "OK", message: "", code: "1" }),
        );

      const pending = lookupCURPInMegamovil(CURP);
      await vi.runAllTimersAsync();
      const result = await pending;

      expect(proxyFetch).toHaveBeenCalledTimes(3);
      expect(result.isRegistered).toBe(false);
      expect(result.error).toBeUndefined();
    });

    it("un 502 en la portada también se reintenta", async () => {
      proxyFetch
        .mockResolvedValueOnce(gateway(502))
        .mockResolvedValueOnce(session)
        .mockResolvedValueOnce(
          jsonRes({ status: "OK", message: "", code: "1" }),
        );

      const pending = lookupCURPInMegamovil(CURP);
      await vi.runAllTimersAsync();
      const result = await pending;

      expect(proxyFetch).toHaveBeenCalledTimes(3);
      expect(result.isRegistered).toBe(false);
    });

    it("dos 502 seguidos en validaCURP dan 'no disponible', no error", async () => {
      proxyFetch
        .mockResolvedValueOnce(session)
        .mockResolvedValueOnce(gateway(502))
        .mockResolvedValueOnce(gateway(502));

      const pending = lookupCURPInMegamovil(CURP);
      await vi.runAllTimersAsync();
      const result = await pending;

      expect(proxyFetch).toHaveBeenCalledTimes(3);
      expect(result.temporaryUnavailable).toBe(true);
      expect(result.error).toBeUndefined();
      expect(result.isRegistered).toBeUndefined();
    });

    it("un 500 no se reintenta y sale como 'no disponible'", async () => {
      proxyFetch
        .mockResolvedValueOnce(session)
        .mockResolvedValueOnce(htmlRes("<html>error</html>", false));

      const pending = lookupCURPInMegamovil(CURP);
      await vi.runAllTimersAsync();
      const result = await pending;

      expect(proxyFetch).toHaveBeenCalledTimes(2);
      expect(result.temporaryUnavailable).toBe(true);
      expect(result.error).toBeUndefined();
      expect(result.isRegistered).toBeUndefined();
    });

    it("un 4xx distinto de 403/429 sigue siendo error", async () => {
      proxyFetch
        .mockResolvedValueOnce(session)
        .mockResolvedValueOnce({ ...gateway(400), statusText: "Bad Request" });

      const pending = lookupCURPInMegamovil(CURP);
      await vi.runAllTimersAsync();
      const result = await pending;

      expect(proxyFetch).toHaveBeenCalledTimes(2);
      expect(result.temporaryUnavailable).toBe(false);
      expect(result.error).toBeDefined();
    });
  });

  it("no consulta list.jsp cuando el código dice que no hay líneas", async () => {
    proxyFetch
      .mockResolvedValueOnce(session)
      .mockResolvedValueOnce(jsonRes({ status: "OK", message: "", code: "1" }));

    const result = await lookupCURPInMegamovil(CURP);

    expect(result.isRegistered).toBe(false);
    expect(result.temporaryUnavailable).toBeUndefined();
    // home + validaCURP, sin list.jsp: pegarle ahí devuelve 500 y ensuciaba el
    // resultado con un "temporalmente no disponible" falso.
    expect(proxyFetch).toHaveBeenCalledTimes(2);
  });

  it("lista las líneas cuando el código es 0", async () => {
    proxyFetch
      .mockResolvedValueOnce(session)
      .mockResolvedValueOnce(jsonRes({ status: "OK", message: "", code: "0" }))
      .mockResolvedValueOnce(htmlRes("<td>******4567</td><td>******8899</td>"));

    const result = await lookupCURPInMegamovil(CURP);

    expect(result.company).toBe("Mega Móvil");
    expect(result.isRegistered).toBe(true);
    expect(result.lines).toEqual(["******4567", "******8899"]);
  });

  it("marca indisponible si list.jsp falla tras confirmar vinculación", async () => {
    proxyFetch
      .mockResolvedValueOnce(session)
      .mockResolvedValueOnce(jsonRes({ status: "OK", message: "", code: "0" }))
      .mockResolvedValueOnce(htmlRes("<html>error</html>", false));

    const result = await lookupCURPInMegamovil(CURP);

    expect(result.temporaryUnavailable).toBe(true);
    expect(result.isRegistered).toBeUndefined();
  });

  // Su portal muestra el `message` de un ERROR como fallo, nunca como "sin
  // líneas". Respuesta real vista en prod el 2026-12-08.
  it("trata status ERROR como no disponible, no como sin registro", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    proxyFetch
      .mockResolvedValueOnce(session)
      .mockResolvedValueOnce(
        jsonRes({ status: "ERROR", message: "Tiempo de espera excedido." }),
      );

    const result = await lookupCURPInMegamovil(CURP);

    expect(result.isRegistered).toBeUndefined();
    expect(result.temporaryUnavailable).toBe(true);
    expect(proxyFetch).toHaveBeenCalledTimes(2);
  });
});

describe("virgin mobile", () => {
  // Sale por `residentialFetch` (Cloudflare bloquea la IP de datacenter), que
  // el mock de arriba redirige a `proxyFetch`.
  beforeEach(() => proxyFetch.mockReset());

  it("consulta el host nuevo (mi.virginmobile.mx) por el proxy", async () => {
    const globalFetch = vi.fn();
    vi.stubGlobal("fetch", globalFetch);
    proxyFetch.mockResolvedValue(
      res({
        json: {
          success: true,
          data: { id_documento: CURP, lineas: [], total_lineas: 0 },
        },
      }),
    );

    const result = await loookupCURPInVirginMobile(CURP);

    expect(proxyFetch.mock.calls[0][0]).toBe(
      "https://mi.virginmobile.mx/api/v1/public/consulta-linea/findMsisdn",
    );
    expect(globalFetch).not.toHaveBeenCalled();
    expect(result.isRegistered).toBe(false);
  });

  it("no truena si la respuesta viene sin data", async () => {
    proxyFetch.mockResolvedValue(
      res({ json: { success: false, message: "en mantenimiento" } }),
    );

    const result = await loookupCURPInVirginMobile(CURP);

    expect(result.isRegistered).toBe(false);
    expect(result.temporaryUnavailable).toBeUndefined();
  });

  it("devuelve las líneas cuando hay registro", async () => {
    proxyFetch.mockResolvedValue(
      res({
        json: {
          success: true,
          data: { id_documento: CURP, lineas: ["******4567"], total_lineas: 1 },
        },
      }),
    );

    const result = await loookupCURPInVirginMobile(CURP);

    expect(result.isRegistered).toBe(true);
    expect(result.lines).toEqual(["******4567"]);
  });

  it("un 403 de Cloudflare queda como no disponible", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    proxyFetch.mockResolvedValue(res({ ok: false, status: 403 }));

    const result = await loookupCURPInVirginMobile(CURP);

    expect(result.temporaryUnavailable).toBe(true);
    expect(result.error).toBeUndefined();
  });
});

// ── Providers reactivados vía proxy residencial (2026-08-31) ────────────────
// Los tres salen por `residentialFetch`, que el mock de arriba redirige a
// `proxyFetch`.

const res = (init: {
  ok?: boolean;
  status?: number;
  json?: unknown;
  text?: string;
}) => ({
  ok: init.ok ?? true,
  status: init.status ?? (init.ok === false ? 500 : 200),
  statusText: init.ok === false ? "Error" : "OK",
  json: async () => init.json,
  text: async () => init.text ?? "",
});

describe("sorcel", () => {
  // La plantilla de Sorcel renderiza el armazón de la tabla SIEMPRE, también
  // cuando no hay registros. Verificado contra el endpoint real el 2026-08-31.
  const TABLE = 'Listado de líneas <table class="esp">';
  const NO_RECORDS = `${TABLE} No hay registros para esa RFC/CURP`;

  beforeEach(() => proxyFetch.mockReset());

  it("reporta sin registro con la página de 'no hay registros'", async () => {
    proxyFetch.mockResolvedValueOnce(res({ text: NO_RECORDS }));

    const result = await lookupCURPInSorcel(CURP);

    expect(result.isRegistered).toBe(false);
    expect(result.temporaryUnavailable).toBeUndefined();
  });

  it("reporta registro cuando llega la página sin el marcador de vacío", async () => {
    proxyFetch.mockResolvedValueOnce(
      res({ text: `${TABLE} <tr><td>555…</td></tr>` }),
    );

    expect((await lookupCURPInSorcel(CURP)).isRegistered).toBe(true);
  });

  // Este es el falso positivo que upstream reprodujo con CURPs de usuarios
  // reales: la página de Cloudflare no contiene "No hay registros", y sin la
  // guarda se declaraba `isRegistered: true`.
  const CF_BLOCK = res({
    text: "<html><title>Attention Required! | Cloudflare</title></html>",
  });

  it("NO afirma registro ante un challenge de Cloudflare", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    proxyFetch.mockResolvedValue(CF_BLOCK);

    const result = await lookupCURPInSorcel(CURP);

    expect(result.isRegistered).toBeUndefined();
    expect(result.temporaryUnavailable).toBe(true);
  });

  // Portado de MisLíneas (5178b43): cada intento abre una sesión nueva del
  // proxy, que rota la IP de salida.
  it("reintenta con otra sesión si Cloudflare bloquea la IP", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    sessionClose.mockClear();
    proxyFetch
      .mockResolvedValueOnce(CF_BLOCK)
      .mockResolvedValueOnce(res({ text: NO_RECORDS }));

    const result = await lookupCURPInSorcel(CURP);

    expect(result.isRegistered).toBe(false);
    expect(proxyFetch).toHaveBeenCalledTimes(2);
    expect(sessionClose).toHaveBeenCalledTimes(2);
  });

  it("reintenta ante 403 y se rinde tras 3 intentos", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    proxyFetch.mockResolvedValue(res({ ok: false, status: 403 }));

    const result = await lookupCURPInSorcel(CURP);

    expect(proxyFetch).toHaveBeenCalledTimes(3);
    expect(result.temporaryUnavailable).toBe(true);
    expect(result.error).toBeUndefined();
  });

  it("no reintenta una página desconocida que no es de Cloudflare", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    proxyFetch.mockResolvedValue(res({ text: "<html>mantenimiento</html>" }));

    const result = await lookupCURPInSorcel(CURP);

    expect(proxyFetch).toHaveBeenCalledTimes(1);
    expect(result.temporaryUnavailable).toBe(true);
  });

  it("marca indisponible ante timeout", async () => {
    const timeout = Object.assign(new Error("timed out"), {
      name: "TimeoutError",
    });
    proxyFetch.mockRejectedValueOnce(timeout);

    expect((await lookupCURPInSorcel(CURP)).temporaryUnavailable).toBe(true);
  });
});

describe("nextor movil", () => {
  beforeEach(() => proxyFetch.mockReset());

  it("usa la misma conexión para iniciar y pre-check", async () => {
    proxyFetch
      .mockResolvedValueOnce(res({ json: { sessionId: "s-1" } }))
      .mockResolvedValueOnce(res({ json: { encontrado: false } }));

    await lookupCURPINNextorMovil(CURP);

    // Ambas por residentialFetch: mismo dispatcher singleton, misma IP de
    // salida. El sessionId queda ligado a la IP que lo pidió.
    expect(proxyFetch).toHaveBeenCalledTimes(2);
    expect(proxyFetch.mock.calls[1][1].headers["X-Session-Id"]).toBe("s-1");
  });

  it("trata el rate limit por IP como indisponibilidad, no como error", async () => {
    proxyFetch.mockResolvedValueOnce(
      res({ ok: false, status: 429, json: { code: "IP_RATE_LIMIT" } }),
    );

    const result = await lookupCURPINNextorMovil(CURP);

    expect(result.temporaryUnavailable).toBe(true);
    expect(result.error).toBeUndefined();
  });

  it("no consulta pre-check si iniciar no devuelve sessionId", async () => {
    proxyFetch.mockResolvedValueOnce(res({ json: {} }));

    const result = await lookupCURPINNextorMovil(CURP);

    expect(result.temporaryUnavailable).toBe(true);
    expect(result.isRegistered).toBeUndefined();
    expect(proxyFetch).toHaveBeenCalledTimes(1);
  });

  it("mapea encontrado true/false", async () => {
    proxyFetch
      .mockResolvedValueOnce(res({ json: { sessionId: "s" } }))
      .mockResolvedValueOnce(res({ json: { encontrado: true } }));
    expect((await lookupCURPINNextorMovil(CURP)).isRegistered).toBe(true);

    proxyFetch.mockReset();
    proxyFetch
      .mockResolvedValueOnce(res({ json: { sessionId: "s" } }))
      .mockResolvedValueOnce(res({ json: { encontrado: false } }));
    expect((await lookupCURPINNextorMovil(CURP)).isRegistered).toBe(false);
  });

  it("no afirma 'sin registro' si falta el campo encontrado", async () => {
    proxyFetch
      .mockResolvedValueOnce(res({ json: { sessionId: "s" } }))
      .mockResolvedValueOnce(res({ json: { mensaje: "ok" } }));

    const result = await lookupCURPINNextorMovil(CURP);

    expect(result.isRegistered).toBeUndefined();
    expect(result.temporaryUnavailable).toBe(true);
  });
});

describe("talentonet", () => {
  beforeEach(() => proxyFetch.mockReset());

  const NOT_FOUND = {
    code: 404,
    msg: "No se encontraron registros para esta CURP.",
    data: [],
  };

  it("reporta sin registro con el 404 conocido y va directo, sin proxy", async () => {
    const fetchMock = mockFetch(NOT_FOUND, { ok: false, status: 404 });

    const result = await lookupCURPInBeeMovil(CURP);

    expect(result).toMatchObject({ company: "Bee Móvil", isRegistered: false });
    expect(String(fetchMock.mock.calls[0][0])).toContain(
      "core.talentonet.com/api/core/consulta_lineas_vinculacion",
    );
    expect(String(fetchMock.mock.calls[0][0])).toContain("brand=BEE_MOVIL");
    expect(proxyFetch).not.toHaveBeenCalled();
  });

  // El portal de Link Móvil carga TalentoNet sin `brand`.
  it("consulta Link Móvil con brand vacío y Red Aguila con REDAGUILA", async () => {
    const fetchMock = mockFetch(NOT_FOUND, { ok: false, status: 404 });

    await lookupCURPInLinkMovil(CURP);
    await lookupCURPInRedAguila(CURP);

    expect(String(fetchMock.mock.calls[0][0])).toMatch(/&brand=$/);
    expect(String(fetchMock.mock.calls[1][0])).toContain("brand=REDAGUILA");
  });

  // Un 404 del WAF o de una ruta movida no es "esta CURP no tiene líneas".
  it("no afirma 'sin registro' ante un 404 con otro cuerpo", async () => {
    mockFetch({ error: "Not Found" }, { ok: false, status: 404 });

    const result = await lookupCURPInBeeMovil(CURP);

    expect(result.isRegistered).toBeUndefined();
    expect(result.temporaryUnavailable).toBe(true);
  });

  it("enmascara las líneas de una respuesta 200", async () => {
    mockFetch({
      code: 200,
      msg: "OK",
      data: [{ numero_telefono: "5500001234", proyecto: "REDAGUILA" }],
      cantidad: 1,
    });

    const result = await lookupCURPInRedAguila(CURP);

    expect(result.isRegistered).toBe(true);
    expect(result.lines).toEqual(["******1234"]);
  });

  it("no afirma registro con un 200 de forma inesperada", async () => {
    mockFetch({ lineas: 2 });

    const result = await lookupCURPInBeeMovil(CURP);

    expect(result.isRegistered).toBeUndefined();
    expect(result.temporaryUnavailable).toBe(true);
  });

  it("reporta error ante una marca rechazada (400)", async () => {
    mockFetch(
      { code: 400, msg: "La marca proporcionada no es valida.", data: [] },
      { ok: false, status: 400 },
    );

    const result = await lookupCURPInLinkMovil(CURP);

    expect(result.error).toBeDefined();
    expect(result.isRegistered).toBeUndefined();
  });

  it("marca indisponible ante 403", async () => {
    mockFetch(null, { ok: false, status: 403 });

    const result = await lookupCURPInBeeMovil(CURP);

    expect(result.temporaryUnavailable).toBe(true);
    expect(result.error).toBeUndefined();
  });

  // Newww tiene portal propio: 200 con `data` vacío cuando no hay líneas.
  it("Newww: sin registro con data vacío y líneas enmascaradas con datos", async () => {
    const fetchMock = mockFetch({
      code: 200,
      msg: "OK",
      data: [],
      cantidad: 0,
    });
    expect((await lookupCURPInNewww(CURP)).isRegistered).toBe(false);
    expect(String(fetchMock.mock.calls[0][0])).toContain(
      "vinculacion.newww.mx/api/vinculacion/consulta_lineas_vinculacion",
    );

    mockFetch({
      code: 200,
      msg: "OK",
      data: [{ numero_telefono_ofuscado: "55****1234" }],
      cantidad: 1,
    });
    const result = await lookupCURPInNewww(CURP);
    expect(result.isRegistered).toBe(true);
    expect(result.lines).toEqual(["******1234"]);
  });
});

// ── Endurecimiento de detección positiva (auditoría 2026-08-31) ─────────────
// Los tres derivaban isRegistered de la AUSENCIA de algo en vez de confirmar
// una forma esperada. Misma clase de bug que el falso positivo de Sorcel.

describe("dialo", () => {
  it("cuenta las líneas cuando total viene", async () => {
    mockFetch({ body: { data: [{ total: 2 }] } });
    expect((await lookupCURPInDialo(CURP)).isRegistered).toBe(true);

    mockFetch({ body: { data: [{ total: 0 }] } });
    expect((await lookupCURPInDialo(CURP)).isRegistered).toBe(false);
  });

  // Antes: `data.body.data[0].total > 0` con `total` undefined da false, así
  // que un sobre de error del Lambda se mostraba como "sin registro".
  it("no afirma 'sin registro' si falta total", async () => {
    mockFetch({ body: { data: [{}] } });

    const result = await lookupCURPInDialo(CURP);

    expect(result.isRegistered).toBeUndefined();
    expect(result.temporaryUnavailable).toBe(true);
  });

  it("no truena si el sobre viene sin body", async () => {
    mockFetch({ errorMessage: "internal" });

    const result = await lookupCURPInDialo(CURP);

    expect(result.temporaryUnavailable).toBe(true);
  });
});

describe("mirlo", () => {
  beforeEach(() => proxyFetch.mockReset());

  const ok = (json: unknown) => ({
    ok: true,
    status: 200,
    statusText: "OK",
    json: async () => json,
  });

  it("reporta sin registro con el mensaje conocido", async () => {
    proxyFetch.mockResolvedValueOnce(
      ok({
        status: 404,
        message: "No se encontró titular con el CURP proporcionado",
      }),
    );

    expect((await lookupCURPInMirlo(CURP)).isRegistered).toBe(false);
  });

  // Espejo del falso positivo de Sorcel: cualquier otra cosa era un "sí".
  it("NO afirma registro ante un error con otro mensaje", async () => {
    proxyFetch.mockResolvedValueOnce(
      ok({ status: 500, message: "Servicio no disponible" }),
    );

    const result = await lookupCURPInMirlo(CURP);

    expect(result.isRegistered).toBeUndefined();
    expect(result.temporaryUnavailable).toBe(true);
  });

  it("sigue reportando registro con una respuesta normal", async () => {
    proxyFetch.mockResolvedValueOnce(ok({ status: 200, data: { lineas: 1 } }));

    expect((await lookupCURPInMirlo(CURP)).isRegistered).toBe(true);
  });

  // WOZ comparte el endpoint: la respuesta no dice de qué marca es la línea.
  it("incluye a WOZ como marca candidata", async () => {
    proxyFetch.mockResolvedValueOnce(ok({ status: 200, data: { lineas: 1 } }));

    const result = await lookupCURPInMirlo(CURP);

    expect(result.possibleProviders).toEqual(["Mirlo", "WOZ"]);
  });
});

describe("abib", () => {
  beforeEach(() => proxyFetch.mockReset());

  const ok = (json: unknown) => ({
    ok: true,
    status: 200,
    statusText: "OK",
    json: async () => json,
  });

  // Respuesta real capturada del API el 2026-08-31. No trae campo `status`:
  // el código anterior decidía con !data?.status, que aquí es siempre true, así
  // que ABIB reportaba "sin registro" para cualquier CURP.
  it("reconoce el 'sin registro' real del API", async () => {
    proxyFetch.mockResolvedValueOnce(
      ok({
        success: false,
        message: "La CURP no cuenta con números vinculados",
        error_code: "CLIENT_NOT_FOUND",
        data: [],
      }),
    );

    const result = await lookupCURPInABIB(CURP);

    expect(result.isRegistered).toBe(false);
    expect(result.temporaryUnavailable).toBeUndefined();
  });

  it("reporta registro cuando success es true", async () => {
    proxyFetch.mockResolvedValueOnce(ok({ success: true, data: [{}] }));

    expect((await lookupCURPInABIB(CURP)).isRegistered).toBe(true);
  });

  // Compatibilidad con la forma vieja, por si alguna ruta aún la devuelve.
  it("sigue aceptando el campo status heredado", async () => {
    proxyFetch.mockResolvedValueOnce(ok({ status: true }));

    expect((await lookupCURPInABIB(CURP)).isRegistered).toBe(true);
  });

  it("no afirma nada ante una forma desconocida", async () => {
    proxyFetch.mockResolvedValueOnce(ok({ mensaje: "mantenimiento" }));

    const result = await lookupCURPInABIB(CURP);

    expect(result.isRegistered).toBeUndefined();
    expect(result.temporaryUnavailable).toBe(true);
  });
});

describe("MoBig — formas de respuesta", () => {
  // Mobig pide primero una página con el token CSRF y luego hace el POST.
  const mobigFetch = (searchBody: unknown) =>
    vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: { getSetCookie: () => ["s=1; Path=/"], get: () => null },
        text: async () => '<meta name="csrf-token" content="tok">',
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => searchBody,
      });

  it("`last_digits` vacío es sin registro, no 'no disponible'", async () => {
    const { lookupCURPINMobig } = await import("@/lib/providers/mobig");
    vi.stubGlobal(
      "fetch",
      mobigFetch({ status: 200, message: "ok", data: { last_digits: [] } }),
    );
    const result = await lookupCURPINMobig(CURP);
    expect(result).toMatchObject({ isRegistered: false, lines: [] });
    expect(result.temporaryUnavailable).toBeUndefined();
  });

  it("`last_digits` con elementos es registro", async () => {
    const { lookupCURPINMobig } = await import("@/lib/providers/mobig");
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.stubGlobal("fetch", mobigFetch({ data: { last_digits: ["0414"] } }));
    expect((await lookupCURPINMobig(CURP)).isRegistered).toBe(true);
  });

  it("una forma desconocida sigue sin asumirse como registro", async () => {
    const { lookupCURPINMobig } = await import("@/lib/providers/mobig");
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", mobigFetch({ data: { otra_cosa: 1 } }));
    const result = await lookupCURPINMobig(CURP);
    expect(result.isRegistered).toBeUndefined();
    expect(result.temporaryUnavailable).toBe(true);
  });
});

// ── Freedompop: qué se reintenta (2026-12-08) ───────────────────────────────
// Sale por `residentialFetch`, que el mock de arriba redirige a `proxyFetch`.
// Un HTTP 4xx/5xx de vinculatulinea.com ha sido persistente: no se reintenta.
// Solo `responseCode: 3` (fallo externo que el propio endpoint declara).
describe("freedompop", () => {
  beforeEach(() => {
    proxyFetch.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => vi.useRealTimers());

  const SERVER_ERROR = {
    responseCode: 5,
    responseMessage: "Internal Server Error",
    details: null,
  };
  const EXTERNAL_ERROR = { responseCode: 3, responseMessage: "x" };

  // Respuesta real con la CURP de prueba desde la versión 2026.12.03.02.
  const NO_INFO = {
    responseCode: 8,
    responseMessage:
      "No hay información disponible para el número ingresado. Por favor, intente más tarde.",
    details: null,
  };

  it("manda el processid cifrado (OMV + 15 dígitos)", async () => {
    const { createDecipheriv } = await import("node:crypto");
    proxyFetch.mockResolvedValue(
      res({ ok: false, status: 403, json: NO_INFO }),
    );

    await lookupCURPInFreedompop(CURP);

    const headers = proxyFetch.mock.calls[0][1].headers as Record<
      string,
      string
    >;
    const key = Buffer.from("key_t3lcel_prod".padEnd(16, "\0"), "utf8");
    const decipher = createDecipheriv("aes-128-ecb", key, null);
    const processId = Buffer.concat([
      decipher.update(Buffer.from(headers.processid, "base64")),
      decipher.final(),
    ]).toString();
    expect(processId).toMatch(/^OMV\d{15}$/);
  });

  it("reporta sin registro con el 403 responseCode 8", async () => {
    proxyFetch.mockResolvedValue(
      res({ ok: false, status: 403, json: NO_INFO }),
    );

    const results = await lookupCURPInFreedompop(CURP);

    expect(proxyFetch).toHaveBeenCalledTimes(1);
    expect(results.every((r) => r.isRegistered === false)).toBe(true);
  });

  it("no afirma 'sin registro' ante otro 403", async () => {
    proxyFetch.mockResolvedValue(
      res({
        ok: false,
        status: 403,
        json: { responseCode: 8, responseMessage: "Otro" },
      }),
    );

    const results = await lookupCURPInFreedompop(CURP);

    expect(results.every((r) => r.isRegistered === undefined)).toBe(true);
    expect(results.every((r) => r.error)).toBe(true);
  });

  it("no reintenta un HTTP 500", async () => {
    proxyFetch.mockResolvedValue(
      res({ ok: false, status: 500, json: SERVER_ERROR }),
    );

    const results = await lookupCURPInFreedompop(CURP);

    expect(proxyFetch).toHaveBeenCalledTimes(1);
    expect(results).toHaveLength(FREEDOMPOP_PROVIDERS.length);
    expect(results.every((r) => r.error)).toBe(true);
  });

  it("no reintenta un HTTP 503", async () => {
    proxyFetch.mockResolvedValue(res({ ok: false, status: 503, json: null }));

    await lookupCURPInFreedompop(CURP);

    expect(proxyFetch).toHaveBeenCalledTimes(1);
  });

  it("reintenta hasta 3 veces con responseCode 3", async () => {
    vi.useFakeTimers();
    proxyFetch.mockResolvedValue(res({ json: EXTERNAL_ERROR }));

    const pending = lookupCURPInFreedompop(CURP);
    await vi.runAllTimersAsync();
    const results = await pending;

    expect(proxyFetch).toHaveBeenCalledTimes(3);
    expect(results.every((r) => r.error)).toBe(true);
  });

  it("se recupera si el reintento de responseCode 3 responde bien", async () => {
    vi.useFakeTimers();
    proxyFetch
      .mockResolvedValueOnce(res({ json: EXTERNAL_ERROR }))
      .mockResolvedValueOnce(
        res({
          json: {
            responseCode: 0,
            subscription: [
              { descripcion: "Número OXXO CEL:", msisdn: "0000001234" },
            ],
          },
        }),
      );

    const pending = lookupCURPInFreedompop(CURP);
    await vi.runAllTimersAsync();
    const results = await pending;

    expect(proxyFetch).toHaveBeenCalledTimes(2);
    expect(results.find((r) => r.company === "OXXO CEL")).toMatchObject({
      isRegistered: true,
      lines: ["******1234"],
    });
  });

  it("200 sin suscripciones es sin registro para las 7 marcas", async () => {
    proxyFetch.mockResolvedValue(
      res({ json: { responseCode: 0, subscription: [] } }),
    );

    const results = await lookupCURPInFreedompop(CURP);

    expect(proxyFetch).toHaveBeenCalledTimes(1);
    expect(results).toHaveLength(FREEDOMPOP_PROVIDERS.length);
    expect(results.every((r) => r.isRegistered === false)).toBe(true);
  });
});

describe("absoluteteck", () => {
  beforeEach(() => proxyFetch.mockReset());

  it("reporta sin registro con records vacío y va directo, sin proxy", async () => {
    const fetchMock = mockFetch({
      message: "Operación exitosa",
      records: [],
      debug: { totalRecords: 0 },
    });

    const result = await lookupCURPInJamachulel(CURP);

    expect(result).toMatchObject({
      company: "Jamachulel Móvil",
      isRegistered: false,
    });
    expect(String(fetchMock.mock.calls[0][0])).toContain(
      "www.jamachulelmovil.com/api/consulta-vinculacion?curp=",
    );
    expect(proxyFetch).not.toHaveBeenCalled();
  });

  it("enmascara las líneas de records", async () => {
    const fetchMock = mockFetch({
      message: "Operación exitosa",
      records: [{ folio: "F1", linea: "5500001234" }],
    });

    const result = await lookupCURPInPorAmorAPuebla(CURP);

    expect(String(fetchMock.mock.calls[0][0])).toContain(
      "www.poramorapueblaconecta.com",
    );
    expect(result.isRegistered).toBe(true);
    expect(result.lines).toEqual(["******1234"]);
  });

  it("no afirma registro con un 200 sin records", async () => {
    mockFetch({ message: "Operación exitosa" });

    const result = await lookupCURPInJamachulel(CURP);

    expect(result.isRegistered).toBeUndefined();
    expect(result.temporaryUnavailable).toBe(true);
  });

  it("reporta error ante un 400", async () => {
    mockFetch(
      { message: "La CURP proporcionada no es válida" },
      { ok: false, status: 400 },
    );

    const result = await lookupCURPInJamachulel(CURP);

    expect(result.error).toBeDefined();
    expect(result.isRegistered).toBeUndefined();
  });
});

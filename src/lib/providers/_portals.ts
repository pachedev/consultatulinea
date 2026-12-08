import { CONSULTA_URLS } from "@/lib/data/consultaUrls";

/**
 * Portales oficiales por provider. Cuando la consulta automática falla
 * (temporaryUnavailable), adjuntamos esta URL para que el usuario pueda
 * consultar manualmente en el sitio del operador.
 *
 * La clave debe coincidir con el `provider` declarado en la ruta de lookup.
 * Los valores salen de CONSULTA_URLS (keyed por marca) para no mantener dos
 * listas de URLs que se desincronizan.
 */
export const PROVIDER_PORTALS: Record<string, string> = {
  "AT&T": "https://www.att.com.mx/controlpersonal/",
  Telcel: "https://registro.telcel.com/vinculatulinea/",
  "Mega Móvil": "https://consultavinculacion.megamovil.mx/",
  // Enlace del portal CRT (2026-12-08); la raíz del dominio no es de Freedompop.
  Freedompop: "https://vinculatulinea.com/Freedompop",
  // URLs verificadas contra el portal del CRT el 2026-08-13. Las anteriores
  // (miespacio.weex.mx, yomobile.mx) ya no tienen consulta de líneas.
  Weex: "https://weex.mx/consultalineas.html",
  "Yo Mobile": "https://mx.yomobile.com/consulta",
  "Virgin Mobile": "https://mi.virginmobile.mx/v1/consultatulinea",
  Viasat: "https://viasatprepago.com.mx/vinculatulinea/",
  // Reactivados vía proxy residencial (2026-08-31). Si el proxy no alcanza a
  // pasar, el provider devuelve temporaryUnavailable y la tarjeta enlaza aquí.
  Sorcel: CONSULTA_URLS.Sorcel,
  "Nextor Movil": CONSULTA_URLS["Nextor Movil"],
  "Bee Móvil": CONSULTA_URLS["Bee Móvil"],
  "Jamachulel Móvil": CONSULTA_URLS["Jamachulel Móvil"],
  "Por Amor a Puebla Conecta": CONSULTA_URLS["Por Amor a Puebla Conecta"],
  "Link Móvil": CONSULTA_URLS["Link Móvil"],
  Newww: CONSULTA_URLS.Newww,
  "Red Aguila": CONSULTA_URLS["Red Aguila"],
};

export function getPortalUrl(provider: string): string | undefined {
  return PROVIDER_PORTALS[provider];
}

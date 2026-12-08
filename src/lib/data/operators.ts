export type OperatorStatus = "supported" | "paused" | "pending" | "verify";
export type OperatorDisplayStatus = "supported" | "unsupported" | "pending";

export type OperatorEntry = {
  name: string;
  status: OperatorStatus;
  reason?: string;
};

export const OPERATOR_STATUS_LABELS: Record<OperatorDisplayStatus, string> = {
  supported: "Soportada",
  unsupported: "No soportada",
  pending: "Pendiente",
};

export const OPERATOR_STATUS_STYLES: Record<OperatorDisplayStatus, string> = {
  supported: "bg-emerald-50 text-emerald-700 border-emerald-200",
  unsupported: "bg-rose-50 text-rose-700 border-rose-200",
  pending: "bg-amber-50 text-amber-700 border-amber-200",
};

export function getOperatorDisplayStatus(
  operator: OperatorEntry,
): OperatorDisplayStatus {
  if (operator.status === "supported") return "supported";
  if (!operator.reason) return "pending";
  if (operator.reason.toLowerCase().includes("no integrado")) {
    return "pending";
  }
  return "unsupported";
}

// Las 7 marcas de la plataforma Freedompop comparten portal y bloqueo.
const FREEDOMPOP_CAPTCHA =
  "Su portal agregó un captcha el 3-dic-2026 que bloquea la consulta desde servidor. Consulta en su portal oficial.";

export const OPERATORS: OperatorEntry[] = [
  { name: "2y2x", status: "supported" },
  { name: "Abafon", status: "supported" },
  // Se consulta vía Red Altán (ALTAN_MVNO_PROVIDERS); su API propia sigue
  // deshabilitada en el route.
  { name: "Abib", status: "supported" },
  { name: "Abix", status: "supported" },
  { name: "Addinteli", status: "supported" },
  {
    name: "AhorroCel",
    status: "paused",
    reason: FREEDOMPOP_CAPTCHA,
  },
  { name: "AI Telecomm", status: "supported" },
  {
    name: "Airbus",
    status: "paused",
    reason: "Requiere inicio de sesión.",
  },
  {
    name: "Alestra móvil",
    status: "paused",
    reason: "Requiere inicio de sesión.",
  },
  {
    name: "ALLCE",
    status: "paused",
    reason: "Recaptcha bloquea peticiones desde servidor.",
  },
  // Cubierta por Red Altán como "ALLCE (Appcel)".
  { name: "Appcel", status: "supported" },
  {
    name: "AT&T / Unefon / WIM",
    status: "paused",
    reason:
      "El portal de AT&T responde lo mismo para cualquier CURP, por eso la consulta está en pausa. Consulta directamente en el portal oficial de AT&T.",
  },
  { name: "Axios Mobile", status: "supported" },
  // Ningún provider la consultaba: figuraba como soportada sin estarlo.
  // MisLíneas la marca en pausa como marca de AT&T.
  {
    name: "Bait",
    status: "paused",
    reason:
      "Es una marca de AT&T, cuya consulta está en pausa. Consulta en su portal oficial.",
  },
  {
    name: "Bee Móvil",
    status: "pending",
    reason: "No integrado todavía. Consulta en su portal oficial.",
  },
  { name: "Beneleit Móvil", status: "supported" },
  {
    name: "Bestel",
    status: "paused",
    reason: "No ofrecen opción para verificar vinculación de líneas.",
  },
  { name: "BienCel", status: "supported" },
  { name: "Bigcel", status: "supported" },
  {
    name: "BlackFon",
    status: "paused",
    reason: "Su consulta en línea no responde. Consulta en su portal oficial.",
  },
  { name: "Bnext", status: "supported" },
  { name: "Bromovil", status: "supported" },
  {
    name: "BuenoCell",
    status: "paused",
    reason: "Captcha bloquea peticiones desde servidor.",
  },
  { name: "Cablecom", status: "paused", reason: "Requiere inicio de sesión." },
  {
    name: "Celsfi",
    status: "paused",
    reason:
      "reCAPTCHA y verificación de identidad bloquean peticiones desde servidor.",
  },
  { name: "CFE", status: "supported" },
  {
    name: "Chedraui Móvil",
    status: "paused",
    reason: FREEDOMPOP_CAPTCHA,
  },
  { name: "Chip Macropay", status: "supported" },
  { name: "Chuliphone", status: "supported" },
  { name: "Conec-Rural", status: "supported" },
  { name: "Conectacel México", status: "supported" },
  { name: "CoolMobile", status: "supported" },
  { name: "Comunicaciones Green", status: "supported" },
  { name: "Conect2", status: "supported" },
  {
    name: "Dalefon",
    status: "paused",
    reason: "Recaptcha bloquea peticiones desde servidor.",
  },
  {
    name: "Dalefon/Internet para el Bienestar",
    status: "paused",
    reason: "Recaptcha bloquea peticiones desde servidor.",
  },
  {
    name: "Dialo",
    status: "paused",
    reason:
      "Su servicio de consulta dejó de estar disponible. Consulta en su portal oficial.",
  },
  // Su portal manda al RNU de Altán; se consulta vía Red Altán.
  { name: "Diré Movil", status: "supported" },
  { name: "Diri Móvil", status: "supported" },
  { name: "Dua", status: "supported" },
  { name: "ENI Networks", status: "supported" },
  { name: "Fangio Mobile", status: "supported" },
  { name: "Fedego!", status: "supported" },
  { name: "Fibracell", status: "supported" },
  { name: "Flash Mobile", status: "supported" },
  { name: "FRC Mobile", status: "supported" },
  {
    name: "Freedompop",
    status: "paused",
    reason: FREEDOMPOP_CAPTCHA,
  },
  {
    name: "Fusion-T",
    status: "paused",
    reason: "Solo consulta por número con código SMS.",
  },
  { name: "Gamers", status: "supported" },
  { name: "Gane", status: "supported" },
  { name: "Glovo Telecom", status: "supported" },
  { name: "Gmovil", status: "supported" },
  {
    name: "Grupo Bitelit",
    status: "paused",
    reason: "Turnstile bloquea peticiones desde servidor.",
  },
  { name: "Grupo Inten", status: "supported" },
  { name: "Hashtag", status: "supported" },
  { name: "Hicel", status: "supported" },
  { name: "I AM Abundance", status: "supported" },
  { name: "IENTC", status: "supported" },
  {
    name: "Infynit",
    status: "paused",
    reason: "Captcha bloquea peticiones desde servidor.",
  },
  { name: "Inphonity", status: "supported" },
  { name: "Interlinked", status: "supported" },
  { name: "Inxel", status: "supported" },
  { name: "Iusatel", status: "supported" },
  { name: "Izzi", status: "paused", reason: "Requiere inicio de sesión." },
  {
    name: "Jamachulel Móvil",
    status: "pending",
    reason: "No integrado todavía. Consulta en su portal oficial.",
  },
  { name: "JRmovil", status: "supported" },
  { name: "Likephone", status: "supported" },
  // Solo la cubría TalentoNet, deshabilitado en el route (igual que Newww y
  // Red Aguila). Figuraba como soportada sin que nadie la consultara.
  {
    name: "Link Móvil",
    status: "paused",
    reason: "El proxy sólo conecta en 1 de cada 4 intentos.",
  },
  { name: "Kolors Mobile", status: "supported" },
  { name: "Maifon", status: "supported" },
  { name: "Maya Móvil", status: "supported" },
  { name: "Mega Móvil", status: "supported" },
  { name: "México Móvil", status: "supported" },
  { name: "Mexfon", status: "supported" },
  {
    name: "Mi móvil",
    status: "paused",
    reason: "Recaptcha bloquea peticiones desde servidor.",
  },
  { name: "Miio", status: "supported" },
  { name: "Mirlo", status: "supported" },
  // Activa en el route; verificada con CURP reales el 2026-11-14.
  { name: "MoBig", status: "supported" },
  {
    name: "Mosi",
    status: "paused",
    reason: "Recaptcha bloquea peticiones desde servidor.",
  },
  { name: "MobileArionet", status: "supported" },
  { name: "MOVER-T Móvil", status: "supported" },
  { name: "Movired", status: "supported" },
  { name: "Móvil para Todos", status: "supported" },
  { name: "Mujer Móvil", status: "supported" },
  { name: "Nabi", status: "supported" },
  { name: "Netmas", status: "supported" },
  { name: "Netwey", status: "supported" },
  {
    name: "Newww",
    status: "paused",
    reason: "El proxy sólo conecta en 1 de cada 4 intentos.",
  },
  {
    name: "Nextor Movil",
    status: "paused",
    reason: "Su API no acepta conexiones desde el proxy.",
  },
  { name: "Ocean Móvil", status: "supported" },
  { name: "On-Link", status: "supported" },
  { name: "Orange", status: "supported" },
  {
    name: "OUI",
    status: "paused",
    reason: FREEDOMPOP_CAPTCHA,
  },
  { name: "Othisi Mobile", status: "supported" },
  {
    name: "Oxio",
    status: "paused",
    reason: "Recaptcha bloquea peticiones desde servidor.",
  },
  {
    name: "OXXO CEL",
    status: "paused",
    reason: FREEDOMPOP_CAPTCHA,
  },
  { name: "Pagacel", status: "supported" },
  {
    name: "Pandamovil",
    status: "paused",
    reason: "Captcha bloquea peticiones desde servidor.",
  },
  { name: "PilloFon", status: "supported" },
  { name: "Playcell", status: "supported" },
  {
    name: "Por Amor a Puebla Conecta",
    status: "pending",
    reason: "No integrado todavía. Consulta en su portal oficial.",
  },
  {
    name: "Red Aguila",
    status: "paused",
    reason: "El proxy sólo conecta en 1 de cada 4 intentos.",
  },
  { name: "Red Blak", status: "supported" },
  { name: "Red Dog", status: "supported" },
  // Su portal manda al RNU de Altán; se consulta vía Red Altán (2026-12-08).
  { name: "Red Potencia", status: "supported" },
  { name: "Red Potencia/Internet para el Bienestar", status: "supported" },
  {
    name: "Redphone",
    status: "paused",
    reason: "Recaptcha bloquea peticiones desde servidor.",
  },
  {
    name: "Redphone Koonol",
    status: "paused",
    reason:
      "Su portal de consulta no está disponible. Consulta el portal de Redphone.",
  },
  { name: "Redicoppel", status: "supported" },
  { name: "Redy Movil", status: "supported" },
  { name: "Retemex", status: "supported" },
  { name: "RETESEC", status: "supported" },
  { name: "Rex Movil", status: "supported" },
  { name: "Rincel", status: "supported" },
  { name: "Secure Witness", status: "supported" },
  { name: "Sfon", status: "supported" },
  {
    name: "Sky",
    status: "paused",
    reason: "Requiere login para consultar líneas.",
  },
  { name: "Softcell", status: "supported" },
  {
    name: "Sorcel",
    status: "paused",
    reason:
      "Cloudflare bloquea la consulta desde nuestro servidor. Consulta en su portal oficial.",
  },
  { name: "Spot 1", status: "supported" },
  { name: "Starline", status: "supported" },
  { name: "Sueñainc", status: "supported" },
  { name: "Telcel", status: "supported" },
  { name: "Telefónica Luna", status: "supported" },
  { name: "Telgen", status: "supported" },
  { name: "Telmovil", status: "supported" },
  { name: "Teracel", status: "supported" },
  { name: "TIC-OMV", status: "supported" },
  {
    name: "Telefónica Movistar",
    status: "pending",
    reason: "Pide documentos oficiales para verificar identidad.",
  },
  {
    name: "Tokamóvil",
    status: "paused",
    reason: "Requiere correo electrónico de registro.",
  },
  { name: "Tuis", status: "supported" },
  { name: "TurboCel", status: "supported" },
  { name: "Turbored", status: "supported" },
  {
    name: "Uber Cel",
    status: "paused",
    reason: FREEDOMPOP_CAPTCHA,
  },
  {
    name: "Ubix",
    status: "paused",
    reason: "Solo atiende solicitudes manuales en su portal.",
  },
  { name: "Ultracel", status: "supported" },
  { name: "Valor Telecomm", status: "supported" },
  { name: "Vasanta", status: "supported" },
  { name: "Viasat", status: "supported" },
  {
    name: "Vinoc",
    status: "paused",
    reason: "reCAPTCHA bloquea peticiones desde servidor.",
  },
  { name: "Viral Cel", status: "paused", reason: "Requiere inicio de sesión." },
  { name: "Virgin Mobile", status: "supported" },
  { name: "VivaMX", status: "supported" },
  { name: "Weex", status: "supported" },
  // Tiene portal propio y ningún provider la consulta (2026-11-20).
  {
    name: "Wiicel",
    status: "paused",
    reason:
      "Aún no la consultamos en automático. Consulta en su portal oficial.",
  },
  { name: "Wiki Katat", status: "supported" },
  { name: "Wimotelecom", status: "supported" },
  // Usa el mismo endpoint que Mirlo; se consulta con su provider.
  { name: "WOZ", status: "supported" },
  {
    name: "Yo mobile",
    status: "paused",
    reason:
      "Cloudflare Managed Challenge bloquea peticiones desde servidor. Consulta en mx.yomobile.com/consulta.",
  },
  {
    name: "Yobi Telecom",
    status: "paused",
    reason: FREEDOMPOP_CAPTCHA,
  },
  {
    name: "Yu Movil",
    status: "paused",
    reason: "Requiere login para consultar líneas.",
  },
];

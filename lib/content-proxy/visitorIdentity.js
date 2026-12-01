/*
 * Futear — Identidad anonima de visitante y claim HMAC (4B.2.1).
 *
 * OBJETIVO: dar a cada visitante una identidad estable para
 * que el Worker de contenido pueda limitar POR VISITANTE en
 * lugar de por la IP de egress de Vercel (todos los usuarios
 * Beta comparten una sola IP saliente). Sin cuentas y sin
 * base de datos: la identidad vive en una cookie de primera
 * parte emitida por este servidor.
 *
 * COOKIE (no confiable por diseno):
 *
 *   __Host-futear_vid=<22 chars>; Path=/; Max-Age=2592000;
 *   HttpOnly; Secure; SameSite=Lax
 *
 *   - Vid: 128 bits aleatorios en base64url SIN padding
 *     (22 caracteres), generado SOLO en el servidor.
 *   - El visitante puede reemplazar la cookie manualmente:
 *     su contenido es NO CONFABLE. El HMAC autentica el
 *     MENSAJE EMITIDO POR VERCEL (vid + IP real + expiracion),
 *     NO la identidad del navegador. Cambiar la cookie solo
 *     cambia la clave firmada del propio atacante (su IP
 *     sigue siendo la firmada): no permite firmar la IP ni
 *     el vid de otro usuario.
 *
 * CLAIM (solo servidor -> servidor; JAMAS se envia al
 * navegador ni se copia de headers del cliente):
 *
 *   X-Futear-Visitor: v1.<payload>.<firma>
 *
 *   - payload = base64url(UTF-8 de "vid|ip|exp")
 *   - firma   = base64url(HMAC-SHA256(secret, "v1." + payload))
 *   - vid     = 22 caracteres [A-Za-z0-9_-]
 *   - ip      = literal IPv4/IPv6 valido, 1..45 caracteres de
 *               [0-9a-fA-F:.] (mismo criterio que el rate
 *               limit del proxy; NO puede contener "|")
 *   - exp     = segundos Unix = floor(emit_ms/1000) + 120
 *
 *   El separador "|" es inequivoco: ninguno de los tres
 *   campos puede contenerlo, asi que el split tiene siempre
 *   exactamente 3 campos.
 *
 * SECRETO:
 *
 *   CONTENT_PROXY_VISITOR_SECRET (server-only; NUNCA
 *   NEXT_PUBLIC_*). Se usa el valor TRIMEADO y debe ser
 *   byte a byte identico en Vercel y en Cloudflare.
 *
 * CONTRATO CON EL WORKER (4B.2.2): sin header, con firma
 * invalida o con expiracion vencida, el Worker debe hacer
 * fallback a CF-Connecting-IP (comportamiento actual). Si el
 * secreto NO esta configurado, este modulo no se activa:
 * ni cookie ni claim (comportamiento anterior exacto).
 */

export const VISITOR_COOKIE_NAME = "__Host-futear_vid";
export const VISITOR_CLAIM_HEADER = "X-Futear-Visitor";
export const VISITOR_CLAIM_VERSION = "v1";
export const VISITOR_CLAIM_TTL_SECONDS = 120;
export const VISITOR_COOKIE_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;
export const VISITOR_ID_LENGTH = 22;

const VISITOR_ID_RE = /^[A-Za-z0-9_-]{22}$/;
const CLAIM_IP_RE = /^[0-9a-fA-F:.]{1,45}$/;

/* base64url SIN padding, portable (sin Buffer): el mismo
   esquema lo replica el Worker con Web Crypto en 4B.2.2. */
function bytesToBase64Url(bytes) {
  let binary = "";

  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }

  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

function textToBase64Url(text) {
  return bytesToBase64Url(new TextEncoder().encode(text));
}

export function isValidVisitorId(value) {
  return typeof value === "string" && VISITOR_ID_RE.test(value);
}

export function generateVisitorId() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

/* Lee la cookie del header Cookie. El valor es NO CONFABLE:
   se valida formato y longitud estricta; cualquier cosa rara
   (o un nombre duplicado) se trata como ausente. */
export function readVisitorId(cookieHeader) {
  if (typeof cookieHeader !== "string" || cookieHeader.length === 0) {
    return null;
  }

  let found = null;

  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");

    if (separator === -1) {
      continue;
    }

    const name = part.slice(0, separator).trim();

    if (name !== VISITOR_COOKIE_NAME) {
      continue;
    }

    /* Nombre duplicado: estrictamente invalido. */
    if (found !== null) {
      return null;
    }

    const value = part.slice(separator + 1).trim();

    if (!isValidVisitorId(value)) {
      return null;
    }

    found = value;
  }

  return found;
}

export function buildVisitorSetCookie(vid) {
  return (
    `${VISITOR_COOKIE_NAME}=${vid}; Path=/; ` +
    `Max-Age=${VISITOR_COOKIE_MAX_AGE_SECONDS}; ` +
    `HttpOnly; Secure; SameSite=Lax`
  );
}

/* Solo string no vacio (trimeado) habilita la identidad. */
export function readVisitorSecret(env = {}) {
  const raw = env.CONTENT_PROXY_VISITOR_SECRET;

  if (typeof raw !== "string") {
    return null;
  }

  const secret = raw.trim();
  return secret.length > 0 ? secret : null;
}

function isValidClaimIp(ip) {
  return typeof ip === "string" && CLAIM_IP_RE.test(ip);
}

async function hmacSha256Base64Url(secret, message) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(message),
  );
  return bytesToBase64Url(new Uint8Array(signature));
}

/* Claim v1.<payload>.<firma>. Devuelve null cuando no hay
   datos suficientes (secreto, vid, ip o reloj): quien lo
   reciba debe hacer fallback al comportamiento actual. */
export async function buildVisitorClaim({ vid, ip, secret, nowMs }) {
  if (typeof secret !== "string" || secret.trim().length === 0) {
    return null;
  }

  if (!isValidVisitorId(vid) || !isValidClaimIp(ip)) {
    return null;
  }

  if (typeof nowMs !== "number" || !Number.isFinite(nowMs)) {
    return null;
  }

  const exp = Math.floor(nowMs / 1000) + VISITOR_CLAIM_TTL_SECONDS;
  const payload = textToBase64Url(`${vid}|${ip}|${exp}`);
  const message = `${VISITOR_CLAIM_VERSION}.${payload}`;
  const signature = await hmacSha256Base64Url(secret.trim(), message);

  return `${message}.${signature}`;
}

/* Resolucion completa para una solicitud: reutiliza el vid
   de la cookie si es valida; si no, emite uno nuevo. Sin
   secreto -> null (ni cookie ni claim). */
export async function resolveVisitor({ cookieHeader, ip, secret, nowMs }) {
  if (typeof secret !== "string" || secret.trim().length === 0) {
    return null;
  }

  const existing = readVisitorId(cookieHeader);
  const vid = existing ?? generateVisitorId();
  const claim = await buildVisitorClaim({ vid, ip, secret, nowMs });
  const setCookie = existing === null ? buildVisitorSetCookie(vid) : null;

  return { vid, claim, setCookie };
}

/**
 * Tests del módulo de identidad de visitante y claim HMAC
 * (Etapa 4B.2.1).
 *
 * Puro: sin red, sin Cloudflare, sin Vercel. La firma se
 * verifica con node:crypto (implementación distinta de la
 * usada por el módulo, Web Crypto) para probar la
 * interoperabilidad que el Worker de Cloudflare replicará
 * en 4B.2.2.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";

import {
  VISITOR_COOKIE_NAME,
  VISITOR_CLAIM_HEADER,
  VISITOR_CLAIM_VERSION,
  VISITOR_CLAIM_TTL_SECONDS,
  VISITOR_COOKIE_MAX_AGE_SECONDS,
  VISITOR_ID_LENGTH,
  generateVisitorId,
  isValidVisitorId,
  readVisitorId,
  buildVisitorSetCookie,
  buildVisitorClaim,
  resolveVisitor,
  readVisitorSecret,
} from "@/lib/content-proxy/visitorIdentity";

const NOW_MS = Date.parse("2026-11-17T12:00:00Z");
const SECRET = "visitor-secret-de-prueba-0123456789";
const VID = "AQIDBAUGBwgJCgsMDQ4PEA";
const IP = "203.0.113.7";

function payloadText(claim) {
  const segments = claim.split(".");
  assert.equal(segments.length, 3, `claim: ${claim}`);
  return {
    version: segments[0],
    payload: segments[1],
    signature: segments[2],
    text: Buffer.from(segments[1], "base64url").toString("utf8"),
  };
}

test("constantes del contrato con el Worker", () => {
  assert.equal(VISITOR_CLAIM_HEADER, "X-Futear-Visitor");
  assert.equal(VISITOR_COOKIE_NAME, "__Host-futear_vid");
  assert.equal(VISITOR_CLAIM_VERSION, "v1");
  assert.equal(VISITOR_CLAIM_TTL_SECONDS, 120);
  assert.equal(VISITOR_COOKIE_MAX_AGE_SECONDS, 30 * 24 * 60 * 60);
  assert.equal(VISITOR_ID_LENGTH, 22);
});

test("generateVisitorId: 128 bits en base64url de 22 caracteres", () => {
  const seen = new Set();

  for (let i = 0; i < 50; i += 1) {
    const vid = generateVisitorId();
    assert.equal(vid.length, VISITOR_ID_LENGTH);
    assert.match(vid, /^[A-Za-z0-9_-]{22}$/);
    assert.equal(isValidVisitorId(vid), true);
    seen.add(vid);
  }

  assert.equal(seen.size, 50, "los vids deben ser únicos");
});

test("isValidVisitorId rechaza todo valor no confiable", () => {
  const invalid = [
    "",
    null,
    undefined,
    42,
    {},
    "a".repeat(21),
    "a".repeat(23),
    `${"a".repeat(21)}+`,
    `${"a".repeat(21)}/`,
    `${"a".repeat(21)}=`,
    `${"a".repeat(21)}|`,
    " ".repeat(22),
  ];

  for (const value of invalid) {
    assert.equal(isValidVisitorId(value), false, JSON.stringify(value));
  }

  assert.equal(isValidVisitorId(VID), true);
});

test("readVisitorId: extrae el vid entre otras cookies", () => {
  assert.equal(readVisitorId(`${VISITOR_COOKIE_NAME}=${VID}`), VID);
  assert.equal(
    readVisitorId(`session=abc; ${VISITOR_COOKIE_NAME}=${VID}; theme=dark`),
    VID,
  );
  assert.equal(readVisitorId(`  ${VISITOR_COOKIE_NAME}=${VID}  `), VID);
  assert.equal(readVisitorId(`otra=${VID}; x=1`), null, "nombre distinto");
});

test("readVisitorId: ausente, malformada o duplicada -> null", () => {
  const invalid = [
    "",
    "session=abc; theme=dark",
    `${VISITOR_COOKIE_NAME}=`,
    `${VISITOR_COOKIE_NAME}=${"a".repeat(21)}`,
    `${VISITOR_COOKIE_NAME}=${"a".repeat(23)}`,
    `${VISITOR_COOKIE_NAME}="${VID}"`,
    `${VISITOR_COOKIE_NAME}=${VID}x`,
    `${VISITOR_COOKIE_NAME}=${VID}; ${VISITOR_COOKIE_NAME}=${VID}`,
    `__host-futear_vid=${VID}`,
    `${VISITOR_COOKIE_NAME}=${VID.slice(0, 21)}+`,
    null,
    undefined,
    42,
  ];

  for (const value of invalid) {
    assert.equal(readVisitorId(value), null, JSON.stringify(value));
  }
});

test("buildVisitorSetCookie: cookie de primera parte con atributos obligatorios", () => {
  assert.equal(
    buildVisitorSetCookie(VID),
    `${VISITOR_COOKIE_NAME}=${VID}; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax`,
  );
});

test("readVisitorSecret: solo string no vacíos, con trim", () => {
  assert.equal(readVisitorSecret({}), null);
  assert.equal(readVisitorSecret(), null);
  assert.equal(readVisitorSecret({ CONTENT_PROXY_VISITOR_SECRET: "" }), null);
  assert.equal(readVisitorSecret({ CONTENT_PROXY_VISITOR_SECRET: "   " }), null);
  assert.equal(readVisitorSecret({ CONTENT_PROXY_VISITOR_SECRET: 42 }), null);
  assert.equal(readVisitorSecret({ CONTENT_PROXY_VISITOR_SECRET: null }), null);
  assert.equal(
    readVisitorSecret({ CONTENT_PROXY_VISITOR_SECRET: ` ${SECRET} ` }),
    SECRET,
  );
  assert.equal(
    readVisitorSecret({ CONTENT_PROXY_VISITOR_SECRET: SECRET }),
    SECRET,
  );
});

test("buildVisitorClaim: formato versionado v1.<payload>.<firma>", async () => {
  const claim = await buildVisitorClaim({
    vid: VID,
    ip: IP,
    secret: SECRET,
    nowMs: NOW_MS,
  });

  const { version, text } = payloadText(claim);
  assert.equal(version, "v1");

  const [vid, ip, exp] = text.split("|");
  assert.equal(vid, VID);
  assert.equal(ip, IP);
  assert.equal(
    Number(exp),
    Math.floor(NOW_MS / 1000) + VISITOR_CLAIM_TTL_SECONDS,
  );
});

test("buildVisitorClaim: firma HMAC-SHA256 interoperable con node:crypto", async () => {
  const claim = await buildVisitorClaim({
    vid: VID,
    ip: IP,
    secret: SECRET,
    nowMs: NOW_MS,
  });

  const { version, payload, signature } = payloadText(claim);

  const expected = createHmac("sha256", SECRET)
    .update(`${version}.${payload}`)
    .digest("base64url");
  assert.equal(signature, expected);

  /* Otro secreto no reproduce la firma. */
  const other = createHmac("sha256", "otro-secreto")
    .update(`${version}.${payload}`)
    .digest("base64url");
  assert.notEqual(signature, other);
});

test("buildVisitorClaim: determinista con reloj inyectado y TTL de 120s", async () => {
  const base = { vid: VID, ip: IP, secret: SECRET };
  const a = await buildVisitorClaim({ ...base, nowMs: NOW_MS });
  const b = await buildVisitorClaim({ ...base, nowMs: NOW_MS });
  assert.equal(a, b);

  const later = await buildVisitorClaim({ ...base, nowMs: NOW_MS + 60000 });
  assert.notEqual(a, later);

  const expA = Number(payloadText(a).text.split("|")[2]);
  const expLater = Number(payloadText(later).text.split("|")[2]);
  assert.equal(expLater - expA, 60);
});

test("buildVisitorClaim: sin secreto ni con entradas inválidas -> null", async () => {
  const base = { vid: VID, ip: IP, secret: SECRET, nowMs: NOW_MS };

  assert.equal(await buildVisitorClaim({ ...base, secret: "" }), null);
  assert.equal(await buildVisitorClaim({ ...base, secret: null }), null);
  assert.equal(await buildVisitorClaim({ ...base, secret: undefined }), null);
  assert.equal(await buildVisitorClaim({ ...base, vid: "invalido" }), null);
  assert.equal(await buildVisitorClaim({ ...base, vid: null }), null);
  assert.equal(await buildVisitorClaim({ ...base, ip: "" }), null);
  assert.equal(await buildVisitorClaim({ ...base, ip: "no-es-ip" }), null);
  assert.equal(await buildVisitorClaim({ ...base, ip: `${IP}|evil` }), null);
  assert.equal(await buildVisitorClaim({ ...base, ip: "a".repeat(46) }), null);
  assert.equal(await buildVisitorClaim({ ...base, ip: null }), null);
  assert.equal(await buildVisitorClaim({ ...base, nowMs: NaN }), null);
  assert.equal(await buildVisitorClaim({ ...base, nowMs: undefined }), null);

  /* IPv6 válido sí firma. */
  const ipv6 = await buildVisitorClaim({ ...base, ip: "2001:db8::1" });
  assert.ok(ipv6);
  assert.equal(payloadText(ipv6).text.split("|")[1], "2001:db8::1");
});

test("resolveVisitor: sin cookie -> vid nuevo, Set-Cookie y claim", async () => {
  const visitor = await resolveVisitor({
    cookieHeader: "",
    ip: IP,
    secret: SECRET,
    nowMs: NOW_MS,
  });

  assert.ok(isValidVisitorId(visitor.vid));
  assert.equal(visitor.setCookie, buildVisitorSetCookie(visitor.vid));
  assert.equal(payloadText(visitor.claim).text.split("|")[0], visitor.vid);
});

test("resolveVisitor: cookie válida -> reutiliza vid y NO repite Set-Cookie", async () => {
  const visitor = await resolveVisitor({
    cookieHeader: `session=x; ${VISITOR_COOKIE_NAME}=${VID}`,
    ip: IP,
    secret: SECRET,
    nowMs: NOW_MS,
  });

  assert.equal(visitor.vid, VID);
  assert.equal(visitor.setCookie, null);
  assert.equal(payloadText(visitor.claim).text.split("|")[0], VID);
});

test("resolveVisitor: cookie inválida -> vid nuevo distinto del recibido", async () => {
  const visitor = await resolveVisitor({
    cookieHeader: `${VISITOR_COOKIE_NAME}=manual-invalido`,
    ip: IP,
    secret: SECRET,
    nowMs: NOW_MS,
  });

  assert.notEqual(visitor.vid, "manual-invalido");
  assert.ok(isValidVisitorId(visitor.vid));
  assert.equal(visitor.setCookie, buildVisitorSetCookie(visitor.vid));
  assert.equal(payloadText(visitor.claim).text.split("|")[0], visitor.vid);
});

test("resolveVisitor: sin IP confiable -> identidad SIN claim", async () => {
  const minted = await resolveVisitor({
    cookieHeader: "",
    ip: null,
    secret: SECRET,
    nowMs: NOW_MS,
  });

  assert.ok(isValidVisitorId(minted.vid));
  assert.equal(minted.claim, null);
  assert.ok(minted.setCookie);

  const reused = await resolveVisitor({
    cookieHeader: `${VISITOR_COOKIE_NAME}=${VID}`,
    ip: null,
    secret: SECRET,
    nowMs: NOW_MS,
  });

  assert.equal(reused.vid, VID);
  assert.equal(reused.claim, null);
  assert.equal(reused.setCookie, null);
});

test("resolveVisitor: sin secreto -> null (ni cookie ni claim)", async () => {
  const base = { cookieHeader: "", ip: IP, nowMs: NOW_MS };

  assert.equal(await resolveVisitor({ ...base, secret: "" }), null);
  assert.equal(await resolveVisitor({ ...base, secret: null }), null);
  assert.equal(await resolveVisitor({ ...base, secret: undefined }), null);
  assert.equal(await resolveVisitor({ ...base, secret: "   " }), null);
});

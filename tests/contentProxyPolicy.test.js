/**
 * Tests de la politica de validacion del batch de contenidos
 * (C2B Parte 1). SIN HTTP, SIN Cloudflare, SIN Render, SIN
 * MongoDB: config real del repo + fixtures en memoria.
 *
 * La politica debe ACEPTAR exactamente lo que el frontend
 * real produce (contentGames de useGameContents, incluida la
 * resolucion de rotacion) y RECHAZAR todo lo demas.
 *
 * nowMs fijo para que la ventana de dias sea deterministica:
 * 2026-11-17T12:00:00Z = martes 17/11/2026 09:00 BA.
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  validateBatchQuery,
  getAllowedContentGames,
  getZoneDayKey,
  MAX_BATCH_GAMES,
  MAX_GAMES_PARAM_LENGTH,
} from "@/lib/content-proxy/batchPolicy";
import { buildDailyContentManifest } from "@/lib/daily-content-manifest";

/* =========================================================
   FIXTURES
   ========================================================= */

const NOW_MS = Date.parse("2026-11-17T12:00:00Z");
const TODAY = "2026-11-17";

const GLOBAL = { context: "global", slug: "global" };

const FUTCUERVO = {
  context: "club",
  slug: "futcuervo",
  scopeId: "69680dce247a6c820343bd24",
  entityId: "68429af7587b60bfbe49342b",
};

const MUNDIAL = {
  context: "competition",
  slug: "futmundial",
  scopeId: "69680dce247a6c820343bd25",
  entityId: "6a107dd9cb50dee2e3de8b55",
};

/* Pool rotativo REAL de futcuervo (config/pools/clubs.json). */
const POOL_GAMES = ["shirt", "career", "top", "link", "connections", "match", "order-career"];

/* Pin de regresion generado del manifiesto (misma fuente). */
const GLOBAL_GENERATED = [
  "team-elite",
  "team-conmebol",
  "team-uefa",
  "more-or-less-goals",
  "more-or-less-matches",
  "grid-clubs",
  "grid-mixed",
  "bingo",
];

const MUNDIAL_GENERATED = [
  "team-worldcup-clubs",
  "team-national",
  "more-or-less-matches",
  "more-or-less-goals",
];

/* =========================================================
   HELPERS
   ========================================================= */

/* Desplaza un dayKey civil en N dias (aritmetica civil). */
function civilShift(dayKey, delta) {
  const num =
    Date.UTC(
      Number(dayKey.slice(0, 4)),
      Number(dayKey.slice(5, 7)) - 1,
      Number(dayKey.slice(8, 10)),
    ) / 86400000;

  return new Date((num + delta) * 86400000).toISOString().slice(0, 10);
}

function makeParams({
  context,
  day,
  games,
  scopeId,
  entityId,
  extra = [],
} = {}) {
  const params = [
    ["context", context],
    ["day", day],
    ["games", JSON.stringify(games)],
  ];

  if (scopeId !== undefined) {
    params.push(["scopeId", scopeId]);
  }

  if (entityId !== undefined) {
    params.push(["entityId", entityId]);
  }

  return [...params, ...extra];
}

function allowedGames(scope, dayKey = TODAY) {
  return getAllowedContentGames({
    context: scope.context,
    slug: scope.slug,
    dayKey,
  });
}

function validate(params) {
  return validateBatchQuery(params, { nowMs: NOW_MS });
}

/* =========================================================
   SANITY DE LA VENTANA (copia espejo del backend)
   ========================================================= */

test("getZoneDayKey replica dayWindow: el instante fijo es 17/11 en BA", () => {
  assert.equal(getZoneDayKey(NOW_MS), TODAY);
});

/* =========================================================
   SOLICITUDES VALIDAS (config real)
   ========================================================= */

test("global válido: generated reales, sin scopeId ni entityId", () => {
  const games = allowedGames(GLOBAL);

  const generated = games
    .filter((game) => game.source === "generated")
    .map((game) => game.gameType)
    .sort();

  assert.deepEqual(generated, [...GLOBAL_GENERATED].sort());

  const result = validate(makeParams({ ...GLOBAL, day: TODAY, games }));

  assert.equal(result.ok, true, JSON.stringify(result));
  assert.deepEqual(result.batch, {
    context: "global",
    day: TODAY,
    scopeId: null,
    entityId: null,
    games: games.map((game) => ({
      gameType: game.gameType,
      source: game.source,
    })),
  });
});

test("futcuervo (club) válido: incluye bingo generated y el juego rotativo del dia", () => {
  const games = allowedGames(FUTCUERVO);

  assert.ok(
    games.some(
      (game) => game.gameType === "bingo" && game.source === "generated",
    ),
    "bingo generated debe estar permitido para futcuervo",
  );

  const result = validate(
    makeParams({
      context: FUTCUERVO.context,
      day: TODAY,
      games,
      scopeId: FUTCUERVO.scopeId,
      entityId: FUTCUERVO.entityId,
    }),
  );

  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(result.batch.scopeId, FUTCUERVO.scopeId);
  assert.equal(result.batch.entityId, FUTCUERVO.entityId);
});

test("futmundial (competition) válido: sus 4 generated reales", () => {
  const games = allowedGames(MUNDIAL);

  const generated = games
    .filter((game) => game.source === "generated")
    .map((game) => game.gameType)
    .sort();

  assert.deepEqual(generated, [...MUNDIAL_GENERATED].sort());

  const result = validate(
    makeParams({
      context: MUNDIAL.context,
      day: TODAY,
      games,
      scopeId: MUNDIAL.scopeId,
      entityId: MUNDIAL.entityId,
    }),
  );

  assert.equal(result.ok, true, JSON.stringify(result));
});

test("acepta URLSearchParams real (contrato del futuro Route Handler)", () => {
  const games = allowedGames(GLOBAL);

  const searchParams = new URLSearchParams();
  searchParams.set("context", "global");
  searchParams.set("day", TODAY);
  searchParams.set("games", JSON.stringify(games));

  const result = validateBatchQuery(searchParams, { nowMs: NOW_MS });

  assert.equal(result.ok, true, JSON.stringify(result));
});

/* =========================================================
   RECHAZOS: SCOPE / CONTEXTO / ENTITY
   ========================================================= */

test("scopeId inexistente (ObjectId válido pero ficticio) es rechazado", () => {
  const games = allowedGames(FUTCUERVO);

  const result = validate(
    makeParams({
      context: "club",
      day: TODAY,
      games,
      scopeId: "aaaaaaaaaaaaaaaaaaaaaaaa",
      entityId: FUTCUERVO.entityId,
    }),
  );

  assert.equal(result.ok, false);
  assert.match(result.message, /Unknown scopeId/);
});

test("contexto incompatible con el scope es rechazado", () => {
  const games = allowedGames(FUTCUERVO);

  const result = validate(
    makeParams({
      context: "competition",
      day: TODAY,
      games,
      scopeId: FUTCUERVO.scopeId,
      entityId: FUTCUERVO.entityId,
    }),
  );

  assert.equal(result.ok, false);
  assert.match(result.message, /Unknown scopeId/);
});

test("contexto inexistente es rechazado", () => {
  const result = validate(
    makeParams({
      context: "team",
      day: TODAY,
      games: [{ gameType: "shirt", source: "manual" }],
    }),
  );

  assert.equal(result.ok, false);
  assert.match(result.message, /Invalid context/);
});

test("entityId incorrecto es rechazado", () => {
  const games = allowedGames(FUTCUERVO);

  const result = validate(
    makeParams({
      context: FUTCUERVO.context,
      day: TODAY,
      games,
      scopeId: FUTCUERVO.scopeId,
      entityId: MUNDIAL.entityId,
    }),
  );

  assert.equal(result.ok, false);
  assert.match(result.message, /Invalid entityId/);
});

test("global con scopeId o entityId es rechazado (contrato del hook)", () => {
  const games = allowedGames(GLOBAL);

  const withScope = validate(
    makeParams({
      ...GLOBAL,
      day: TODAY,
      games,
      scopeId: "aaaaaaaaaaaaaaaaaaaaaaaa",
    }),
  );

  const withEntity = validate(
    makeParams({
      ...GLOBAL,
      day: TODAY,
      games,
      entityId: FUTCUERVO.entityId,
    }),
  );

  assert.equal(withScope.ok, false);
  assert.match(withScope.message, /Invalid scopeId for global/);
  assert.equal(withEntity.ok, false);
  assert.match(withEntity.message, /Invalid entityId for global/);
});

test("club sin entityId con batch solo manual/generated permitidos es ACEPTADO (ruta de recuperación)", () => {
  /* useEnsureLocalDayContent NO envia entityId; para
     futcuervo contentGames no incluye more-or-less
     (content.scopes no incluye club), asi que la recuperación
     legitima no necesita entityId. */
  const games = allowedGames(FUTCUERVO).filter(
    (game) => !game.gameType.startsWith("more-or-less-"),
  );

  assert.ok(games.length > 0);

  const result = validate(
    makeParams({
      context: FUTCUERVO.context,
      day: TODAY,
      games,
      scopeId: FUTCUERVO.scopeId,
    }),
  );

  assert.equal(result.ok, true, JSON.stringify(result));
});

test("competition con more-or-less generated sin entityId es rechazada (espejo del backend)", () => {
  const games = allowedGames(MUNDIAL);

  const result = validate(
    makeParams({
      context: MUNDIAL.context,
      day: TODAY,
      games,
      scopeId: MUNDIAL.scopeId,
    }),
  );

  assert.equal(result.ok, false);
  assert.match(result.message, /Missing entityId for More or Less/);
});

/* =========================================================
   RECHAZOS: JUEGOS
   ========================================================= */

test("juego no habilitado para el scope es rechazado", () => {
  const games = allowedGames(GLOBAL);
  games.push({ gameType: "grid-leagues", source: "generated" });

  const result = validate(makeParams({ ...GLOBAL, day: TODAY, games }));

  assert.equal(result.ok, false);
  assert.match(result.message, /Juego no habilitado/);
});

test("juego ficticio es rechazado", () => {
  const result = validate(
    makeParams({
      ...GLOBAL,
      day: TODAY,
      games: [{ gameType: "game-fantasma", source: "generated" }],
    }),
  );

  assert.equal(result.ok, false);
  assert.match(result.message, /Juego no habilitado/);
});

test("source incorrecto es rechazado", () => {
  const result = validate(
    makeParams({
      context: FUTCUERVO.context,
      day: TODAY,
      games: [{ gameType: "bingo", source: "hacked" }],
      scopeId: FUTCUERVO.scopeId,
      entityId: FUTCUERVO.entityId,
    }),
  );

  assert.equal(result.ok, false);
  assert.match(result.message, /Invalid game source/);
});

test("gameType presente con source equivocado es rechazado (par exacto)", () => {
  /* bingo es generated en global: enviado como manual no
     coincide con ningun par {gameType, source} de la config. */
  const result = validate(
    makeParams({
      ...GLOBAL,
      day: TODAY,
      games: [{ gameType: "bingo", source: "manual" }],
    }),
  );

  assert.equal(result.ok, false);
  assert.match(result.message, /Juego no habilitado/);
});

test("gameType se normaliza (trim + lowercase) como en el backend", () => {
  const result = validate(
    makeParams({
      context: FUTCUERVO.context,
      day: TODAY,
      games: [{ gameType: "  BINGO  ", source: "generated" }],
      scopeId: FUTCUERVO.scopeId,
      entityId: FUTCUERVO.entityId,
    }),
  );

  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(result.batch.games[0].gameType, "bingo");
});

test("juego duplicado en el batch es rechazado", () => {
  const result = validate(
    makeParams({
      ...GLOBAL,
      day: TODAY,
      games: [
        { gameType: "bingo", source: "generated" },
        { gameType: "bingo", source: "generated" },
      ],
    }),
  );

  assert.equal(result.ok, false);
  assert.match(result.message, /duplicado/);
});

test("source ausente se interpreta como manual (default del backend)", () => {
  const game = allowedGames(GLOBAL).find((game) => game.source === "manual");

  assert.ok(game, "global debe tener al menos un juego manual");

  const result = validate(
    makeParams({
      ...GLOBAL,
      day: TODAY,
      games: [{ gameType: game.gameType }],
    }),
  );

  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(result.batch.games[0].source, "manual");
});

/* =========================================================
   ROTACION (pool real de futcuervo)
   ========================================================= */

test("el set permitido de futcuervo contiene EXACTAMENTE un juego del pool rotativo del dia", () => {
  const games = allowedGames(FUTCUERVO);
  const gameTypes = new Set(games.map((game) => game.gameType));

  const rotating = POOL_GAMES.filter((gameType) => gameTypes.has(gameType));

  assert.equal(rotating.length, 1, JSON.stringify(rotating));
});

test("el juego rotativo del dia es aceptado y el de otro dia no", () => {
  const today = allowedGames(FUTCUERVO).find((game) =>
    POOL_GAMES.includes(game.gameType),
  );

  const tomorrow = allowedGames(FUTCUERVO, civilShift(TODAY, 1)).find((game) =>
    POOL_GAMES.includes(game.gameType),
  );

  assert.ok(today, "debe haber juego rotativo hoy");
  assert.ok(tomorrow, "debe haber juego rotativo mañana");
  assert.notEqual(
    today.gameType,
    tomorrow.gameType,
    "la rotacion diaria debe avanzar (pool de 7, wrap)",
  );

  const okToday = validate(
    makeParams({
      context: FUTCUERVO.context,
      day: TODAY,
      games: [{ gameType: today.gameType, source: today.source }],
      scopeId: FUTCUERVO.scopeId,
      entityId: FUTCUERVO.entityId,
    }),
  );

  assert.equal(okToday.ok, true, JSON.stringify(okToday));

  const rejectedTomorrow = validate(
    makeParams({
      context: FUTCUERVO.context,
      day: civilShift(TODAY, 1),
      games: [{ gameType: today.gameType, source: today.source }],
      scopeId: FUTCUERVO.scopeId,
      entityId: FUTCUERVO.entityId,
    }),
  );

  assert.equal(rejectedTomorrow.ok, false);
  assert.match(rejectedTomorrow.message, /Juego no habilitado/);
});

test("el rotativo del dia anterior (hoy-1, dentro de ventana) es aceptado para SU dia", () => {
  const yesterday = civilShift(TODAY, -1);

  const games = allowedGames(FUTCUERVO, yesterday);

  const result = validate(
    makeParams({
      context: FUTCUERVO.context,
      day: yesterday,
      games: games.filter((game) => !game.gameType.startsWith("more-or-less-")),
      scopeId: FUTCUERVO.scopeId,
    }),
  );

  assert.equal(result.ok, true, JSON.stringify(result));
});

/* =========================================================
   FECHAS Y VENTANA
   ========================================================= */

test("fecha inválida es rechazada", () => {
  const games = allowedGames(GLOBAL);

  for (const badDay of ["2026-02-30", "17-11-2026", "2026-11-17T00:00:00Z"]) {
    const result = validate(makeParams({ ...GLOBAL, day: badDay, games }));
    assert.equal(result.ok, false, badDay);
    assert.match(result.message, /Invalid day/, badDay);
  }

  const missing = validate(makeParams({ ...GLOBAL, day: "", games }));
  assert.equal(missing.ok, false);
  assert.match(missing.message, /Missing day/);
});

test("ventana [hoy-1, hoy+2]: limites aceptados y fuera de ventana rechazados", () => {
  const games = allowedGames(GLOBAL);

  for (const goodDay of [civilShift(TODAY, -1), TODAY, civilShift(TODAY, 2)]) {
    const result = validate(makeParams({ ...GLOBAL, day: goodDay, games }));
    assert.equal(result.ok, true, goodDay);
  }

  for (const badDay of [civilShift(TODAY, -2), civilShift(TODAY, 3)]) {
    const result = validate(makeParams({ ...GLOBAL, day: badDay, games }));
    assert.equal(result.ok, false, badDay);
    assert.match(result.message, /Day outside allowed window/, badDay);
  }
});

/* =========================================================
   PARAMETROS Y TAMAÑOS
   ========================================================= */

test("parámetro desconocido es rechazado", () => {
  const games = allowedGames(GLOBAL);

  const result = validate(
    makeParams({
      ...GLOBAL,
      day: TODAY,
      games,
      extra: [["foo", "1"]],
    }),
  );

  assert.equal(result.ok, false);
  assert.match(result.message, /Parámetro desconocido: foo/);
});

test("parámetro repetido es rechazado", () => {
  const games = allowedGames(GLOBAL);

  const result = validate(
    makeParams({
      ...GLOBAL,
      day: TODAY,
      games,
      extra: [["day", TODAY]],
    }),
  );

  assert.equal(result.ok, false);
  assert.match(result.message, /Parámetro repetido/);
});

test("más de 32 juegos es rechazado (cap del backend)", () => {
  const tooMany = Array.from({ length: MAX_BATCH_GAMES + 1 }, () => ({
    gameType: "shirt",
    source: "manual",
  }));

  const result = validate(
    makeParams({
      ...GLOBAL,
      day: TODAY,
      games: tooMany,
    }),
  );

  assert.equal(result.ok, false);
  assert.match(result.message, /Too many games/);
});

test("payload de games excesivo es rechazado antes de parsear", () => {
  const params = [
    ["context", "global"],
    ["day", TODAY],
    [
      "games",
      JSON.stringify([{ gameType: "shirt", source: "manual" }]) +
        " ".repeat(MAX_GAMES_PARAM_LENGTH),
    ],
  ];

  const result = validate(params);

  assert.equal(result.ok, false);
  assert.match(result.message, /Games payload too large/);
});

/* =========================================================
   PAYLOADS MALFORMADOS
   ========================================================= */

test("JSON inválido, no-array, vacío y entradas malformadas son rechazados", () => {
  const cases = [
    { games: "{no-json", message: /Invalid games payload/ },
    { games: '"hola"', message: /Games must be an array/ },
    { games: "[]", message: /Games must not be empty/ },
    { games: "[1,2,3]", message: /Invalid games payload/ },
    { games: '[{"source":"manual"}]', message: /Invalid games payload/ },
    { games: "[null]", message: /Invalid games payload/ },
  ];

  for (const testCase of cases) {
    const params = [
      ["context", "global"],
      ["day", TODAY],
      ["games", testCase.games],
    ];

    const result = validate(params);

    assert.equal(result.ok, false, testCase.games);
    assert.match(result.message, testCase.message, testCase.games);
  }
});

test("games ausente es rechazado", () => {
  const params = [
    ["context", "global"],
    ["day", TODAY],
  ];
  const result = validate(params);

  assert.equal(result.ok, false);
  assert.match(result.message, /Missing games/);
});

test("context ausente es rechazado", () => {
  const params = [
    ["day", TODAY],
    ["games", "[]"],
  ];
  const result = validate(params);

  assert.equal(result.ok, false);
  assert.match(result.message, /Missing context/);
});

/* =========================================================
   CRUZADO: EL MANIFIESTO (pre-warm) SIEMPRE ES ACEPTADO
   ========================================================= */

test("cada scope del manifiesto de generated pasa la política sin cambios", () => {
  const manifest = buildDailyContentManifest({ dayKey: TODAY });

  assert.ok(manifest.scopes.length >= 3);

  for (const scope of manifest.scopes) {
    const params = [
      ["context", scope.context],
      ["day", TODAY],
      ["games", JSON.stringify(scope.games)],
    ];

    if (scope.scopeId) {
      params.push(["scopeId", scope.scopeId]);
    }

    if (scope.entityId) {
      params.push(["entityId", scope.entityId]);
    }

    const result = validate(params);

    assert.equal(
      result.ok,
      true,
      `scope ${scope.slug}: ${JSON.stringify(result)}`,
    );
  }
});

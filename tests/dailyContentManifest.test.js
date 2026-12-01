/**
 * Tests del manifiesto de generated por scope (Etapa A del
 * pre-warm): SIN HTTP, leyendo la configuracion REAL del repo.
 *
 *   - Global: exactamente los 8 generated que el frontend
 *     solicita hoy (fixedGames de config/scopes/global +
 *     content.source de config/games + content.scopes).
 *   - futcuervo (club) y mundial (competition): sus generated
 *     segun la misma regla, con sus scopeId/entityId reales.
 *   - Ningun juego manual, disabled o fuera de scope aparece.
 *   - global NO envia scopeId/entityId (contrato del hook).
 *   - dayKey invalido se ignora (el route responde 400 antes,
 *     la lib no rompe).
 *
 * Estas listas esperadas son el pin de regresion del
 * manifiesto contra la configuracion vigente:
 *
 *   - global.json  fixedGames: team-elite, team-conmebol,
 *     team-uefa, more-or-less-goals, more-or-less-matches,
 *     grid-clubs, grid-mixed, bingo (todos source generated y
 *     con "global" en content.scopes). grid-leagues es
 *     generated pero NO esta en el scheduler de global.
 *   - futcuervo.json fixedGames: solo bingo es generated con
 *     "club" en content.scopes (more-or-less-* y grid-* son
 *     ["competition"/"global"]).
 *   - mundial.json fixedGames: team-worldcup-clubs,
 *     team-national, more-or-less-matches, more-or-less-goals
 *     (todos ["competition", ...]).
 *   - La rotacion activa (futcuervo pool "clubs") rota juegos
 *     manuales y order-career (generated): el manifiesto solo
 *     agrega order-career los dias en que le toca.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { buildDailyContentManifest } from "@/lib/daily-content-manifest";
import { resolveGamesForScope } from "@/lib/resolveGames";
import { resolveRotatingGame } from "@/lib/rotation/resolveRotatingGame";

const GLOBAL_EXPECTED = [
  "team-elite",
  "team-conmebol",
  "team-uefa",
  "more-or-less-goals",
  "more-or-less-matches",
  "grid-clubs",
  "grid-mixed",
  "bingo",
];

/* order-career es generated y rota en el pool clubs: el
   manifiesto de futcuervo lo incluye SOLO los dias en que
   le toca (el resto de los juegos del pool son manuales). */
function getPoolGameOfDay() {
  const rotating = resolveGamesForScope("futcuervo").find(
    (game) => game.gameType === "__rotating__",
  );
  const resolved = resolveRotatingGame(rotating?.rotationConfig ?? null, null);
  return resolved?.currentGame?.gameType ?? null;
}

const FUTCUERVO_EXPECTED = [
  "bingo",
  ...(getPoolGameOfDay() === "order-career" ? ["order-career"] : []),
];

const MUNDIAL_EXPECTED = [
  "team-worldcup-clubs",
  "team-national",
  "more-or-less-matches",
  "more-or-less-goals",
];

function getScope(manifest, slug) {
  return manifest.scopes.find((scope) => scope.slug === slug) || null;
}

test("el manifiesto de Global contiene exactamente los 8 generated y sin identidad de scope", () => {
  const manifest = buildDailyContentManifest({});

  const globalScope = getScope(manifest, "global");

  assert.ok(globalScope, "el scope global debe estar en el manifiesto");
  assert.equal(globalScope.context, "global");

  /* Contrato del hook: global no envia scopeId/entityId. */
  assert.equal(globalScope.scopeId, null);
  assert.equal(globalScope.entityId, null);

  assert.ok(
    globalScope.games.every((game) => game.source === "generated"),
    "todos los juegos del manifiesto deben ser generated",
  );

  const gameTypes = globalScope.games.map((game) => game.gameType).sort();

  assert.deepEqual(gameTypes, [...GLOBAL_EXPECTED].sort());
});

test("los juegos manuales de Global quedan fuera del manifiesto", () => {
  const manifest = buildDailyContentManifest({});

  const globalScope = getScope(manifest, "global");
  const gameTypes = globalScope.games.map((game) => game.gameType);

  for (const manual of [
    "shirt",
    "wordle-club",
    "wordle-player",
    "career",
    "connections",
    "match",
    "link",
    "top",
  ]) {
    assert.ok(
      !gameTypes.includes(manual),
      `${manual} es manual y no debe aparecer`,
    );
  }

  /* generated pero fuera del scheduler de Global. */
  assert.ok(!gameTypes.includes("grid-leagues"));
});

test("futcuervo (club) solo incluye bingo, con su scopeId y entityId reales", () => {
  const manifest = buildDailyContentManifest({});

  const clubScope = getScope(manifest, "futcuervo");

  assert.ok(clubScope, "futcuervo debe estar en el manifiesto");
  assert.equal(clubScope.context, "club");
  assert.equal(clubScope.scopeId, "69680dce247a6c820343bd24");
  assert.equal(clubScope.entityId, "68429af7587b60bfbe49342b");
  assert.deepEqual(
    clubScope.games.map((game) => game.gameType).sort(),
    [...FUTCUERVO_EXPECTED].sort(),
  );
});

test("mundial (competition) incluye sus 4 generated, con su scopeId y entityId reales", () => {
  const manifest = buildDailyContentManifest({});

  const competitionScope = getScope(manifest, "futmundial");

  assert.ok(competitionScope, "futmundial debe estar en el manifiesto");
  assert.equal(competitionScope.context, "competition");
  assert.equal(competitionScope.scopeId, "69680dce247a6c820343bd25");
  assert.equal(competitionScope.entityId, "6a107dd9cb50dee2e3de8b55");
  assert.deepEqual(
    competitionScope.games.map((game) => game.gameType).sort(),
    [...MUNDIAL_EXPECTED].sort(),
  );
});

test("todos los scopes del manifiesto son enabled + public con juegos generated validos", () => {
  const manifest = buildDailyContentManifest({});

  assert.ok(manifest.scopes.length >= 3, "los 3 scopes activos deben aparecer");

  for (const scope of manifest.scopes) {
    assert.ok(scope.slug, "slug presente");
    assert.ok(scope.context, "context presente");
    assert.ok(Array.isArray(scope.games));
    assert.ok(scope.games.length > 0, `${scope.slug} con al menos un juego`);

    for (const game of scope.games) {
      assert.ok(game.gameType, "gameType presente");
      assert.equal(game.source, "generated");
    }
  }
});

test("dayKey invalido se ignora y el manifiesto sigue siendo valido", () => {
  const manifest = buildDailyContentManifest({ dayKey: "no-es-una-fecha" });

  assert.equal(getScope(manifest, "global").games.length, 8);
});

test("el manifiesto es estable entre llamadas (config cacheada, sin estado global)", () => {
  const first = buildDailyContentManifest({});
  const second = buildDailyContentManifest({});

  assert.deepEqual(first, second);
});

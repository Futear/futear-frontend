/**
 * Datasets efectivos por juego y contexto
 * (lib/datasets/scopedDatasetNeeds.js).
 *
 * Correccion acotada: los dos More or Less SOLO en
 * competition y SOLO con contenido diario habilitado dejan
 * de declarar "players" (su fuente es payload.players del
 * batch). Global y club conservan lo declarado; coaches y
 * los demas juegos de competition no cambian.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  isContentOnlyPlayersGame,
  resolveRequiredDatasets,
} from "@/lib/datasets/scopedDatasetNeeds";

function readConfigGame(gameType) {
  const file = path.join(process.cwd(), "config/games", `${gameType}.json`);

  return JSON.parse(fs.readFileSync(file, "utf8"));
}

const GOALS = readConfigGame("more-or-less-goals");
const MATCHES = readConfigGame("more-or-less-matches");

/* =========================================================
   1. COMPETITION + MORE OR LESS + CONTENIDO HABILITADO
   ========================================================= */

test("competition: More or Less con contenido habilitado no pide players", () => {
  for (const definition of [GOALS, MATCHES]) {
    const result = resolveRequiredDatasets({
      datasets: definition.datasets,
      gameDefinition: definition,
      context: "competition",
    });

    assert.deepEqual(result, [], definition.gameType);
  }
});

test("la config real declara contenido para competition en ambos juegos", () => {
  for (const definition of [GOALS, MATCHES]) {
    assert.equal(definition.content.enabled, true);
    assert.ok(definition.content.scopes.includes("competition"));
    assert.ok(definition.datasets.includes("players"));
  }
});

/* =========================================================
   2. COMPETITION + MORE OR LESS SIN CONTENIDO
   ========================================================= */

test("competition: More or Less sin contenido habilitado conserva players", () => {
  for (const definition of [GOALS, MATCHES]) {
    const disabled = {
      ...definition,
      content: { ...definition.content, enabled: false },
    };

    assert.deepEqual(
      resolveRequiredDatasets({
        datasets: disabled.datasets,
        gameDefinition: disabled,
        context: "competition",
      }),
      ["players"],
      definition.gameType,
    );
  }
});

test("competition: contenido habilitado pero scopes sin competition conserva players", () => {
  const globalOnly = {
    ...GOALS,
    content: { ...GOALS.content, scopes: ["global"] },
  };

  assert.deepEqual(
    resolveRequiredDatasets({
      datasets: globalOnly.datasets,
      gameDefinition: globalOnly,
      context: "competition",
    }),
    ["players"],
  );
});

test("competition: sin bloque content conserva lo declarado", () => {
  const withoutContent = { ...GOALS, content: undefined };

  assert.deepEqual(
    resolveRequiredDatasets({
      datasets: withoutContent.datasets,
      gameDefinition: withoutContent,
      context: "competition",
    }),
    ["players"],
  );
});

/* =========================================================
   3. GLOBAL Y CLUB INTACTOS
   ========================================================= */

test("global: More or Less conserva players (fallback IndexedDB)", () => {
  for (const definition of [GOALS, MATCHES]) {
    const result = resolveRequiredDatasets({
      datasets: definition.datasets,
      gameDefinition: definition,
      context: "global",
    });

    assert.deepEqual(result, ["players"], definition.gameType);
  }
});

test("club: More or Less conserva players (fuente real del dataset)", () => {
  for (const definition of [GOALS, MATCHES]) {
    const result = resolveRequiredDatasets({
      datasets: definition.datasets,
      gameDefinition: definition,
      context: "club",
    });

    assert.deepEqual(result, ["players"], definition.gameType);
  }
});

/* =========================================================
   4. OTROS JUEGOS DE COMPETITION NO CAMBIAN
   ========================================================= */

test("competition: otros juegos conservan su lista declarada", () => {
  const cases = [
    { gameType: "team-national", datasets: [] },
    { gameType: "wordle-national", datasets: [] },
    { gameType: "top", datasets: ["players"] },
    { gameType: "grid-mixed", datasets: ["players"] },
    {
      gameType: "bingo",
      datasets: ["players"],
      content: { enabled: true, scopes: ["competition"] },
    },
  ];

  for (const definition of cases) {
    const result = resolveRequiredDatasets({
      datasets: definition.datasets,
      gameDefinition: definition,
      context: "competition",
    });

    assert.deepEqual(result, definition.datasets, definition.gameType);
  }
});

test("coaches nunca se excluye, ni siquiera en More or Less de competition", () => {
  const definition = {
    ...GOALS,
    datasets: ["players", "coaches"],
  };

  assert.deepEqual(
    resolveRequiredDatasets({
      datasets: definition.datasets,
      gameDefinition: definition,
      context: "competition",
    }),
    ["coaches"],
  );
});

/* =========================================================
   5. PUREZA: SIN MUTACION
   ========================================================= */

test("el helper no muta el array original", () => {
  const original = ["players"];

  const result = resolveRequiredDatasets({
    datasets: original,
    gameDefinition: GOALS,
    context: "competition",
  });

  assert.deepEqual(original, ["players"], "original intacto");
  assert.notEqual(result, original, "devuelve un array nuevo al excluir");

  /* Sin exclusion: mismo contenido y misma referencia. */
  const clubResult = resolveRequiredDatasets({
    datasets: original,
    gameDefinition: GOALS,
    context: "club",
  });

  assert.equal(clubResult, original);
  assert.deepEqual(original, ["players"]);
});

test("entradas defensivas: datasets no-array devuelve lista vacia", () => {
  for (const datasets of [undefined, null, "players", 42]) {
    assert.deepEqual(
      resolveRequiredDatasets({
        datasets,
        gameDefinition: GOALS,
        context: "competition",
      }),
      [],
      JSON.stringify(datasets),
    );
  }
});

test("isContentOnlyPlayersGame: solo los dos identificadores reales", () => {
  assert.equal(isContentOnlyPlayersGame("more-or-less-goals"), true);
  assert.equal(isContentOnlyPlayersGame("more-or-less-matches"), true);
  assert.equal(isContentOnlyPlayersGame("more-or-less"), false);
  assert.equal(isContentOnlyPlayersGame("top"), false);
  assert.equal(isContentOnlyPlayersGame(undefined), false);
});

/* =========================================================
   6. INTEGRACION EN useGameResources (pin de fuente)
   ========================================================= */

test("useGameResources usa los datasets efectivos en todos sus consumidores", () => {
  const source = fs.readFileSync(
    path.join(process.cwd(), "hooks/core/useGameResources.js"),
    "utf8",
  );

  /* Resolucion unica via helper (sin filtros genericos sueltos). */
  assert.match(source, /import \{ resolveRequiredDatasets \}/);
  assert.match(source, /return resolveRequiredDatasets\(\{/);
  assert.match(source, /gameDefinition,\n\s*context,/);
  assert.match(source, /\}, \[gameDefinition, context\]\);/);

  /* Mismo array efectivo para needsPlayers/needsCoaches... */
  assert.match(
    source,
    /const needsPlayers = requiredDatasets\.includes\("players"\)/,
  );
  assert.match(
    source,
    /const needsCoaches = requiredDatasets\.includes\("coaches"\)/,
  );

  /* ...y para el pipeline de descarga de datasets. */
  assert.match(source, /useGameDatasets\(\{[\s\S]*?datasets: requiredDatasets,/);

  /* El hook no filtra ni excluye datasets por su cuenta. */
  assert.doesNotMatch(source, /\.filter\(.*"players"/);
});

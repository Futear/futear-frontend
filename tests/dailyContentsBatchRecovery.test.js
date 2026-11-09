/**
 * Tests de la etapa "batch parcial del dia + fetches en vuelo":
 *   - validez del batch por COMPLETITUD de games generated
 *     (los manuales legitimos pueden faltar)
 *   - HTTP 200 con juego generated ausente -> code "incomplete"
 *   - fetch en vuelo de otro dia NO omite el fetch del dia nuevo
 *
 * La orquestacion completa vive en el hook (validacion manual,
 * misma convencion del repo); aqui se cubren las unidades puras.
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  findMissingGeneratedGames,
  isForeignDayFetchInFlight,
} from "@/lib/game-content/dailyContentsGate";

import {
  DailyContentsFetchError,
  fetchDailyContents,
} from "@/lib/game-content/fetchDailyContents";

const DAY = "2026-11-09";
const URL_OK =
  "https://content-cache-worker.example/api/game-contents/batch?day=2026-11-09";

/* =========================================================
   COMPLETITUD DEL BATCH (localStorage y HTTP 200)
   ========================================================= */

test("batch completo del dia: faltantes = [] (sin refetch)", () => {
  const contentGames = [
    { gameType: "bingo", source: "generated" },
    { gameType: "shirt", source: "manual" },
  ];

  const data = { bingo: { seed: "x" } }; // manual legitimo ausente

  assert.deepEqual(findMissingGeneratedGames(data, contentGames), []);
});

test("batch parcial de localStorage: faltante generated detectado", () => {
  const contentGames = [
    { gameType: "bingo", source: "generated" },
    { gameType: "grid-clubs", source: "generated" },
    { gameType: "shirt", source: "manual" },
  ];

  const data = { bingo: { seed: "x" }, shirt: { a: 1 } };

  assert.deepEqual(findMissingGeneratedGames(data, contentGames), [
    "grid-clubs",
  ]);
});

test("data invierta o ausente: TODO generated pedido falta", () => {
  const contentGames = [
    { gameType: "bingo", source: "generated" },
    { gameType: "shirt", source: "manual" },
  ];

  assert.deepEqual(findMissingGeneratedGames(null, contentGames), ["bingo"]);
  assert.deepEqual(findMissingGeneratedGames(undefined, contentGames), ["bingo"]);
  assert.deepEqual(findMissingGeneratedGames([], contentGames), ["bingo"]);
  assert.deepEqual(findMissingGeneratedGames({}, contentGames), ["bingo"]);
});

test("sin juegos generated pedidos: el batch nunca es parcial por manual ausente", () => {
  const contentGames = [{ gameType: "shirt", source: "manual" }];

  assert.deepEqual(findMissingGeneratedGames(undefined, contentGames), []);
});

/* =========================================================
   HTTP 200 CON BATCH INCOMPLETO (respuesta cacheada vieja)
   ========================================================= */

test("HTTP 200 sin un juego generated pedido -> code incomplete, nunca exito parcial", async () => {
  const cached200 = {
    ok: true,
    status: 200,
    json: async () => ({
      version: DAY,
      data: { bingo: { seed: "parcial" } },
    }),
  };

  await assert.rejects(
    fetchDailyContents({
      url: URL_OK,
      day: DAY,
      requiredGeneratedGameTypes: ["bingo", "grid-clubs"],
      fetchImpl: async () => cached200,
    }),
    (err) =>
      err instanceof DailyContentsFetchError && err.code === "incomplete",
  );
});

test("HTTP 200 completo con manual ausente legitimo -> exito", async () => {
  const response = {
    ok: true,
    status: 200,
    json: async () => ({
      version: DAY,
      data: { bingo: { seed: "completo" } },
    }),
  };

  const contents = await fetchDailyContents({
    url: URL_OK,
    day: DAY,
    requiredGeneratedGameTypes: ["bingo"],
    fetchImpl: async () => response,
  });

  assert.equal(contents.data.bingo.seed, "completo");
});

/* =========================================================
   FETCH EN VUELO DE OTRO DIA (cambio de dia durante peticion)
   ========================================================= */

test("misma carga del mismo dia: esperar (sin peticiones duplicadas)", () => {
  assert.equal(
    isForeignDayFetchInFlight({
      isLoading: true,
      loadingInFlight: true,
      inFlightDay: DAY,
      localDay: DAY,
    }),
    false,
  );
});

test("carga del dia anterior en vuelo: hoy fetch del dia nuevo", () => {
  assert.equal(
    isForeignDayFetchInFlight({
      isLoading: true,
      loadingInFlight: true,
      inFlightDay: "2026-11-08",
      localDay: DAY,
    }),
    true,
  );
});

test("sin carga en vuelo (o dia en vuelo desconocido): nunca fuerza fetch", () => {
  assert.equal(
    isForeignDayFetchInFlight({
      isLoading: false,
      loadingInFlight: false,
      inFlightDay: null,
      localDay: DAY,
    }),
    false,
  );

  assert.equal(
    isForeignDayFetchInFlight({
      isLoading: true,
      loadingInFlight: true,
      inFlightDay: null,
      localDay: DAY,
    }),
    false,
    "sin dia conocido no se asume desalineacion: esperar (conservador)",
  );
});

/**
 * Necesidades de datasets globales por motor y evaluacion
 * de "datasetsReady" (uso real en useGameResources /
 * useGameDatasets).
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  isKnownEngine,
  getRequiredGlobalDatasets,
  getMissingRequiredGlobals,
  computeDatasetsReady,
} from "@/lib/datasets/globalDatasetNeeds";

const THREE = ["clubs", "competitions", "nationalTeams"];

/* =========================================================
   MAPA POR MOTOR (engine real de config/games/*.json)
   ========================================================= */

test("motores sin globals: no requieren ninguno", () => {
  for (const engine of [
    "wordle",
    "career",
    "orderCareer",
    "link",
    "connections",
    "moreOrLess",
    "guess",
  ]) {
    assert.deepEqual(
      getRequiredGlobalDatasets(engine),
      [],
      `engine ${engine} no deberia requerir globals`,
    );
    assert.equal(isKnownEngine(engine), true);
  }
});

test("grid y bingo: clubs + competitions (nationalTeams NO)", () => {
  for (const engine of ["grid", "bingo"]) {
    assert.deepEqual(getRequiredGlobalDatasets(engine), [
      "clubs",
      "competitions",
    ]);
  }
});

test("shirt: clubs + nationalTeams (competitions NO)", () => {
  assert.deepEqual(getRequiredGlobalDatasets("shirt"), [
    "clubs",
    "nationalTeams",
  ]);
});

test("match y top: los tres globals", () => {
  for (const engine of ["match", "top"]) {
    assert.deepEqual(getRequiredGlobalDatasets(engine), THREE);
  }
});

test("teamBuilder: clubs + competitions (nationalTeams NO)", () => {
  assert.equal(isKnownEngine("teamBuilder"), true);
  assert.deepEqual(getRequiredGlobalDatasets("teamBuilder"), [
    "clubs",
    "competitions",
  ]);
});

test("teamBuilder: ready NO hasta cargar clubs y competitions", () => {
  const required = getRequiredGlobalDatasets("teamBuilder");

  const base = {
    requiredGlobalDatasets: required,
    needsPlayers: true,
    needsCoaches: true,
    context: "club",
    players: [],
    coaches: [],
    nationalTeamsLoaded: false,
  };

  /* team-local sin clubs: el juego NO esta listo */
  assert.equal(
    computeDatasetsReady({
      ...base,
      clubsLoaded: false,
      competitionsLoaded: true,
    }),
    false,
  );

  /* team-league sin competitions: el juego NO esta listo */
  assert.equal(
    computeDatasetsReady({
      ...base,
      clubsLoaded: true,
      competitionsLoaded: false,
    }),
    false,
  );

  /* ambos obligatorios cargados: listo sin nationalTeams */
  assert.equal(
    computeDatasetsReady({
      ...base,
      clubsLoaded: true,
      competitionsLoaded: true,
    }),
    true,
  );
});

/* =========================================================
   FALLBACK CONSERVADOR (engine desconocido / ausente)
   ========================================================= */

test("engine desconocido o ausente: los tres globals", () => {
  for (const engine of ["predictor", "history", "song", "", undefined, null]) {
    assert.deepEqual(
      getRequiredGlobalDatasets(engine),
      THREE,
      `engine ${String(engine)} debe caer a los tres`,
    );
    assert.equal(isKnownEngine(engine), false);
  }
});

/* =========================================================
   DETECCION DE FALTANTES (uso en useGameDatasets)
   ========================================================= */

test("solo faltan los globals requeridos, no los demas", () => {
  const flags = {
    clubsLoaded: true,
    competitionsLoaded: false,
    nationalTeamsLoaded: false,
  };

  assert.deepEqual(
    getMissingRequiredGlobals({
      requiredGlobalDatasets: ["clubs", "competitions"],
      ...flags,
    }),
    ["competitions"],
  );

  /* juego sin globals: nada falta, nada dispara carga */
  assert.deepEqual(
    getMissingRequiredGlobals({
      requiredGlobalDatasets: [],
      ...flags,
    }),
    [],
  );
});

/* =========================================================
   TRANSICION DENTRO DEL MISMO SCOPE
   (wordle/consumidor-nulo -> match/consumidor)
   ========================================================= */

test("mismo scope: un juego nuevo que necesita globals los detecta como faltantes", () => {
  /*状況: ya visitamos wordle; NINGUN global fue cargado */
  const flags = {
    clubsLoaded: false,
    competitionsLoaded: false,
    nationalTeamsLoaded: false,
  };

  /* wordle: sin necesidades -> el effect no pide globals */
  assert.deepEqual(
    getMissingRequiredGlobals({ requiredGlobalDatasets: [], ...flags }),
    [],
  );

  /* el usuario navega a match (mismo scope): el efecto DEBE
     ver los tres como faltantes y cargarlos */
  assert.deepEqual(
    getMissingRequiredGlobals({
      requiredGlobalDatasets: THREE,
      ...flags,
    }),
    THREE,
  );

  /* sin vuelco de datos: clubs quedo cargado antes (otro juego
     anterior en la sesion), solo falta lo demas */
  const medio = { ...flags, clubsLoaded: true };
  assert.deepEqual(
    getMissingRequiredGlobals({ requiredGlobalDatasets: THREE, ...medio }),
    ["competitions", "nationalTeams"],
  );
});

/* =========================================================
   READY (computeDatasetsReady)
   ========================================================= */

test("juego sin globals requeridos: ready NO espera flags de globals", () => {
  assert.equal(
    computeDatasetsReady({
      requiredGlobalDatasets: [],
      clubsLoaded: false,
      competitionsLoaded: false,
      nationalTeamsLoaded: false,
    }),
    true,
  );
});

test("grid: ready espera clubs + competitions y NO nationalTeams", () => {
  const base = { requiredGlobalDatasets: ["clubs", "competitions"] };

  assert.equal(
    computeDatasetsReady({
      ...base,
      clubsLoaded: true,
      competitionsLoaded: false,
      nationalTeamsLoaded: false,
    }),
    false,
  );
  assert.equal(
    computeDatasetsReady({
      ...base,
      clubsLoaded: true,
      competitionsLoaded: true,
      nationalTeamsLoaded: false,
    }),
    true,
  );
});

test("shirt: ready espera clubs + nationalTeams y NO competitions", () => {
  const base = { requiredGlobalDatasets: ["clubs", "nationalTeams"] };

  assert.equal(
    computeDatasetsReady({
      ...base,
      clubsLoaded: true,
      competitionsLoaded: false,
      nationalTeamsLoaded: false,
    }),
    false,
  );
  assert.equal(
    computeDatasetsReady({
      ...base,
      clubsLoaded: true,
      competitionsLoaded: false,
      nationalTeamsLoaded: true,
    }),
    true,
  );
});

test("match/top: ready espera los tres", () => {
  const base = { requiredGlobalDatasets: THREE, needsPlayers: true };

  assert.equal(
    computeDatasetsReady({
      ...base,
      clubsLoaded: false,
      competitionsLoaded: true,
      nationalTeamsLoaded: true,
      players: [],
      globalLoaded: true,
    }),
    false,
  );
  assert.equal(
    computeDatasetsReady({
      ...base,
      clubsLoaded: true,
      competitionsLoaded: true,
      nationalTeamsLoaded: true,
      players: [],
      globalLoaded: true,
    }),
    true,
  );
});

/* =========================================================
   REQUISITOS PREEXISTENTES PRESERVADOS
   ========================================================= */

test("players global sigue exigiendo globalLoaded (semantica previa)", () => {
  assert.equal(
    computeDatasetsReady({
      requiredGlobalDatasets: [],
      needsPlayers: true,
      context: "global",
      players: [],
      globalLoaded: false,
    }),
    false,
  );
  assert.equal(
    computeDatasetsReady({
      requiredGlobalDatasets: [],
      needsPlayers: true,
      context: "global",
      players: [],
      globalLoaded: true,
    }),
    true,
  );
});

test("players scoped sigue exigiendo array (semantica previa)", () => {
  assert.equal(
    computeDatasetsReady({
      requiredGlobalDatasets: [],
      needsPlayers: true,
      context: "club",
      players: undefined,
      globalLoaded: true,
    }),
    false,
  );
  assert.equal(
    computeDatasetsReady({
      requiredGlobalDatasets: [],
      needsPlayers: true,
      context: "club",
      players: [],
      globalLoaded: true,
    }),
    true,
  );
});

test("coaches global y scoped (semantica previa)", () => {
  assert.equal(
    computeDatasetsReady({
      requiredGlobalDatasets: [],
      needsCoaches: true,
      context: "global",
      coaches: [],
      globalCoachesLoaded: false,
    }),
    false,
  );
  assert.equal(
    computeDatasetsReady({
      requiredGlobalDatasets: ["clubs"],
      clubsLoaded: true,
      needsCoaches: true,
      context: "club",
      coaches: [],
      globalCoachesLoaded: false,
    }),
    true,
  );
});

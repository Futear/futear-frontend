/**
 * Progreso local y rachas: atribución por dayKey de sesión
 * (partidas que cruzan la medianoche local no contaminan).
 *
 * El dayKey se INYECTA en cada write (progressItem.dayKey,
 * igual que hace useGameSession): determinista, sin depender
 * del reloj de la máquina ni de la zona horaria del runner.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { useGameProgressStore } from "@/stores/gameProgressStore";
import { getLocalDayKey } from "@/lib/date/dayKey";

/* =========================================================
   UTILIDADES
   ========================================================= */

function resetStore() {
  useGameProgressStore.getState().clearAll();
}

function upsert(item) {
  /* Silencia los console.log del store durante la prueba. */
  const originalLog = console.log;

  console.log = () => {};

  try {
    useGameProgressStore.getState().upsertGameProgress(item);
  } finally {
    console.log = originalLog;
  }
}

function setStateGameProgress(progressArray) {
  const originalLog = console.log;

  console.log = () => {};

  try {
    useGameProgressStore.getState().setGameProgress(progressArray);
  } finally {
    console.log = originalLog;
  }
}

function getProgress(groupKey) {
  return useGameProgressStore.getState().progress[groupKey];
}

const A = "2026-01-10";
const B = "2026-01-11";
const C = "2026-01-12";

const GROUP = "global:wordle-player";

/* =========================================================
   ATRIBUCION DIARIA BASICA
   ========================================================= */

test("victoria en el día A: racha 1 y última completada = A", () => {
  resetStore();

  upsert({
    groupKey: GROUP,
    status: "finished",
    win: true,
    mode: "medium",
    gameData: { score: 100 },
    dayKey: A,
  });

  const p = getProgress(GROUP);

  assert.equal(p.currentStreak, 1);
  assert.equal(p.completionStreak, 1);
  assert.equal(p.lastCompletedDay, A);
  assert.equal(p.lastPlayedDay, A);
});

test("partida iniciada el día A y terminada a las 00:02 del día B: sigue atribuida a A", () => {
  resetStore();

  upsert({
    groupKey: GROUP,
    status: "finished",
    win: true,
    mode: "medium",
    gameData: { score: 10 },
    dayKey: A,
  });

  /* La session conserva sessionDayKey = A ( Bolt cruzó la medianoche). */
  upsert({
    groupKey: GROUP,
    status: "finished",
    win: true,
    mode: "hard",
    gameData: { score: 20 },
    dayKey: A,
  });

  const p = getProgress(GROUP);

  /* No se duplica racha al re-atribuir el mismo dia */
  assert.equal(p.currentStreak, 1);
  assert.equal(p.completionStreak, 1);
  assert.equal(p.lastCompletedDay, A, "el dia B NO recibe el resultado");
  assert.equal(p.lastPlayedDay, A);
});

test("victoria nueva en el día B despues de A: racha 2 (sin contaminacion)", () => {
  resetStore();

  upsert({
    groupKey: GROUP,
    status: "finished",
    win: true,
    gameData: { score: 1 },
    dayKey: A,
  });

  upsert({
    groupKey: GROUP,
    status: "finished",
    win: true,
    gameData: { score: 2 },
    dayKey: B,
  });

  const p = getProgress(GROUP);

  assert.equal(p.currentStreak, 2);
  assert.equal(p.completionStreak, 2);
  assert.equal(p.lastCompletedDay, B);
});

test("gap de un día (A -> C): racha resetea a 1", () => {
  resetStore();

  upsert({
    groupKey: GROUP,
    status: "finished",
    win: true,
    gameData: { score: 1 },
    dayKey: A,
  });

  upsert({
    groupKey: GROUP,
    status: "finished",
    win: true,
    gameData: { score: 2 },
    dayKey: C,
  });

  const p = getProgress(GROUP);

  assert.equal(p.currentStreak, 1);
  assert.equal(p.completionStreak, 1);
  assert.equal(p.lastCompletedDay, C);
});

/* =========================================================
   DERROTAS, SCORE E YESTERDAY
   ========================================================= */

test("derrota: racha 0 y bestScore actualizado", () => {
  resetStore();

  upsert({
    groupKey: GROUP,
    status: "finished",
    win: true,
    gameData: { score: 1 },
    dayKey: A,
  });

  upsert({
    groupKey: GROUP,
    status: "finished",
    win: false,
    gameData: { score: 77 },
    dayKey: B,
  });

  const p = getProgress(GROUP);

  assert.equal(p.currentStreak, 0);
  assert.equal(p.bestScore, 77);
  /* completionStreak NO resetea con derrotas */
  assert.equal(p.completionStreak, 2);
});

test("SAVE PLAYING cruza la medianoche: lastPlayedDay queda en el día original", () => {
  resetStore();

  upsert({
    groupKey: GROUP,
    status: "playing",
    win: null,
    mode: "easy",
    gameData: { step: 1 },
    dayKey: A,
  });

  const p = getProgress(GROUP);

  assert.equal(p.status, "playing");
  assert.equal(p.lastPlayedDay, A, "no se atribuye al día nuevo");
  assert.equal(p.lastCompletedDay, null);
});

/* =========================================================
   FALLBACK Y CONTRATO
   ========================================================= */

test("dayKey inválido en el write: fallback al día local (sin atribuciones falsas)", () => {
  resetStore();

  upsert({
    groupKey: GROUP,
    status: "finished",
    win: true,
    gameData: { score: 5 },
    dayKey: "no-es-fecha",
  });

  const p = getProgress(GROUP);

  /* El store cae a getLocalDayKey() (contrato); debe ser una
     clave valida, no el string inválido. */
  assert.notEqual(p.lastPlayedDay, "no-es-fecha");
  assert.equal(p.lastPlayedDay, getLocalDayKey());
});

test("el dayKey de sesión NO queda persistido en el progreso", () => {
  resetStore();

  upsert({
    groupKey: GROUP,
    status: "finished",
    win: true,
    gameData: { score: 5 },
    dayKey: A,
  });

  const p = getProgress(GROUP);

  assert.equal("dayKey" in p, false, "dayKey es atribución interna");
  assert.equal(p.lastCompletedDay, A);
});

test("setGameProgress: dayKeys string del servidor no crashean y se normalizan", () => {
  resetStore();

  setStateGameProgress([
    {
      groupKey: GROUP,
      status: "finished",
      win: true,
      lastPlayedDay: A,
      lastCompletedDay: B,
      currentStreak: 3,
      completionStreak: 3,
      bestScore: 42,
      gameData: {},
    },
  ]);

  const p = getProgress(GROUP);

  assert.equal(p.lastPlayedDay, A);
  assert.equal(p.lastCompletedDay, B);
  assert.equal(p.currentStreak, 3);
});

test("setGameProgress: dayKey inválido del servidor se descarta (null)", () => {
  resetStore();

  setStateGameProgress([
    {
      groupKey: GROUP,
      status: "finished",
      win: true,
      lastPlayedDay: "basura",
      lastCompletedDay: null,
      gameData: {},
    },
  ]);

  const p = getProgress(GROUP);

  assert.equal(p.lastPlayedDay, null);
});

/* =========================================================
   RACHAS POR SCOPE (global / club / competicion)
   ========================================================= */

test("scopes distintos no comparten racha (global vs club vs competicion)", () => {
  resetStore();

  for (const groupKey of ["global:career", "club:boca-juniors:career", "comp:libertadores:career"]) {
    upsert({
      groupKey,
      status: "finished",
      win: true,
      gameData: { score: 9 },
      dayKey: A,
    });
  }

  for (const groupKey of ["global:career", "club:boca-juniors:career", "comp:libertadores:career"]) {
    assert.equal(useGameProgressStore.getState().progress[groupKey].currentStreak, 1);
  }

  /* Y una victoria solo en el club no contagia al global */
  upsert({
    groupKey: "club:boca-juniors:career",
    status: "finished",
    win: true,
    gameData: { score: 10 },
    dayKey: B,
  });

  assert.equal(
    useGameProgressStore.getState().progress["club:boca-juniors:career"].currentStreak,
    2,
  );
  assert.equal(useGameProgressStore.getState().progress["global:career"].currentStreak, 1);
});

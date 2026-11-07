/**
 * Rotación determinística de juegos por dayKey (fecha local
 * del cliente). La referencia esperada se calcula con
 * aritmética civil INDEPENDIENTE del motor:
 *
 *   indice = diasCiviles(startDate -> dayKey) % poolLength
 *
 * startDate del config real: "2026-08-17".
 */
import test from "node:test";
import assert from "node:assert/strict";

import { resolveRotatingGame } from "@/lib/rotation/resolveRotatingGame";

/* =========================================================
   HELPERS (independientes del motor bajo prueba)
   ========================================================= */

const START = "2026-08-17";

function civilDayNum(dayKey) {
  return (
    Date.UTC(
      Number(dayKey.slice(0, 4)),
      Number(dayKey.slice(5, 7)) - 1,
      Number(dayKey.slice(8, 10)),
    ) / 86400000
  );
}

function daysSinceStart(dayKey) {
  return Math.floor(civilDayNum(dayKey) - civilDayNum(START));
}

function civilDiff(fromKey, toKey) {
  return Math.floor(civilDayNum(toKey) - civilDayNum(fromKey));
}

function expectedIndex(dayKey, poolLength) {
  return daysSinceStart(dayKey) % poolLength;
}

function poolOf(types) {
  return types.map((t) => ({ gameType: t, active: true }));
}

const CONFIG = {
  poolGames: poolOf(["wordle-player", "career", "shirt"]),
  gamesPerDay: 1,
  startDate: START,
  excludedDays: [],
  wrap: true,
};

/* =========================================================
   1 GAME / DIA: avance y corte por dayKey
   ========================================================= */

test("rotación avanza exactamente 1 por dayKey (00:00 locales)", () => {
  const d1 = resolveRotatingGame(CONFIG, "2026-11-06");
  const d2 = resolveRotatingGame(CONFIG, "2026-11-07");

  /* Referencia independiente: 81 y 82 dias civiles desde START */
  assert.equal(daysSinceStart("2026-11-06"), 81);
  assert.equal(daysSinceStart("2026-11-07"), 82);

  assert.equal(d1.rotationIndex, expectedIndex("2026-11-06", 3));
  assert.equal(d2.rotationIndex, expectedIndex("2026-11-07", 3));
  assert.equal(d1.todayGameType, CONFIG.poolGames[d1.rotationIndex].gameType);
  assert.equal(d2.todayGameType, CONFIG.poolGames[d2.rotationIndex].gameType);
  assert.notEqual(d1.rotationIndex, d2.rotationIndex);
});

test("23:59 y 00:01 comparten el día civil (una sola rotación diaria)", () => {
  /* El dayKey no contiene hora: todo el día D resuelve igual */
  assert.equal(
    resolveRotatingGame(CONFIG, "2026-11-06").rotationIndex,
    resolveRotatingGame(CONFIG, "2026-11-06").rotationIndex,
  );

  /* Un dayKey falso del día siguiente NO altera al día actual */
  assert.notEqual(
    resolveRotatingGame(CONFIG, "2026-11-06").rotationIndex,
    resolveRotatingGame(CONFIG, "2026-11-07").rotationIndex,
  );
});

test("wrap del pool (3 juegos -> vuelve al primero)", () => {
  const seq = [
    "2026-11-06",
    "2026-11-07",
    "2026-11-08",
    "2026-11-09",
    "2026-11-10",
  ];

  const games = seq.map((k) => resolveRotatingGame(CONFIG, k).todayGameType);

  /* Referencia independiente del wrap: index % 3 */
  assert.deepEqual(
    games,
    seq.map((k) => CONFIG.poolGames[expectedIndex(k, 3)].gameType),
  );

  /* Y concretamente el ciclo vuelve al inicio del pool */
  assert.deepEqual(games, [
    "wordle-player", // 81 % 3 = 0
    "career", // 82 % 3 = 1
    "shirt", // 83 % 3 = 2
    "wordle-player", // 84 % 3 = 0
    "career", // 85 % 3 = 1
  ]);
});

/* =========================================================
   GAMES PER DAY > 1: bloques de dias
   ========================================================= */

test("gamesPerDay > 1: resolución por bloques consecutivos", () => {
  const config = {
    poolGames: poolOf(["wordle-player", "career", "shirt", "top"]),
    gamesPerDay: 2,
    startDate: START,
    excludedDays: [],
    wrap: true,
  };

  const day1 = resolveRotatingGame(config, "2026-08-25"); // 8 dias -> bloque 0
  const day2 = resolveRotatingGame(config, "2026-08-26"); // 9 dias -> bloque 1

  assert.equal(daysSinceStart("2026-08-25"), 8);
  assert.equal(daysSinceStart("2026-08-26"), 9);

  assert.equal(day1.currentGame.gameType, "wordle-player");
  assert.equal(day1.tomorrowGame.gameType, "shirt");

  assert.equal(day2.currentGame.gameType, "shirt");
  /* wrap: (2 + 2) % 4 = 0 -> el pool vuelve al arranque */
  assert.equal(day2.tomorrowGame.gameType, "wordle-player");
});

/* =========================================================
   DIAS EXCLUIDOS
   ========================================================= */

test("días excluidos: se consumen sin avanzar el índice", () => {
  const excluded = [0]; // domingo

  function validDaysEnd(key) {
    const diff = daysSinceStart(key);
    let validDays = 0;

    for (let offset = 0; offset <= diff; offset += 1) {
      const date = new Date(new Date(`${START}T00:00:00Z`).getTime() + offset * 86400000);

      if (excluded.includes(date.getUTCDay())) {
        continue;
      }

      if (offset === diff) {
        return validDays;
      }

      validDays += 1;
    }

    return validDays;
  }

  /* Secuencia cruzando domingos excluidos: 2026-11-01 es domingo */
  const seq = ["2026-10-31", "2026-11-01", "2026-11-02", "2026-11-03"];

  for (const key of seq) {
    const resolved = resolveRotatingGame({ ...CONFIG, excludedDays: excluded }, key);

    if (new Date(`${key}T00:00:00Z`).getUTCDay() === 0) {
      /*
       * Comportamiento real del motor: el día excluido NO
       * consume índice y NO resuelve juego (null).
       */
      assert.equal(resolved, null, `${key}: día excluido -> null`);

      continue;
    }

    assert.equal(
      resolved.rotationIndex,
      validDaysEnd(key) % 3,
      `${key}: index ${resolved.rotationIndex}`,
    );
  }
});

/* =========================================================
   CASOS LIMITE
   ========================================================= */

test("sin wrap: dayKey anterior a startDate devuelve null", () => {
  const noWrap = { ...CONFIG, wrap: false };

  assert.equal(resolveRotatingGame(noWrap, "2025-01-01"), null);
});

test("pool de 1 juego: siempre resuelve el mismo juego", () => {
  const shortPool = { ...CONFIG, poolGames: poolOf(["career"]) };

  assert.equal(resolveRotatingGame(shortPool, "2026-11-06").todayGameType, "career");
  assert.equal(resolveRotatingGame(shortPool, "2031-01-01").todayGameType, "career");
});

test("config inválido: devuelve null sin lanzar", () => {
  assert.equal(resolveRotatingGame(null, "2026-11-06"), null);
  assert.equal(resolveRotatingGame({ poolGames: [] }, "2026-11-06"), null);
});

test("dayKey inválido: fallback a hoy, sin crash (contrato del motor)", () => {
  /*
   * parseDayKey() del motor cae a `new Date()` (hoy): el día
   * resuelto es el de la ejecución. Solo afirmamos que es un
   * juego válido del pool y que no lanza.
   */
  const resolved = resolveRotatingGame(CONFIG, "no-es-fecha");

  assert.ok(resolved, "resuelve con fallback a hoy");
  assert.ok(CONFIG.poolGames.some((g) => g.gameType === resolved.todayGameType));
});

/* =========================================================
   DST: ROTACION Y CAMBIO DE HORARIO (America/New_York)

   2026-03-08 (NY): 01:59 EST -> 03:00 EDT, día civil de 23h.
   La rotación usa aritmética CIVIL de dayKeys (no instantes
   locales), así que la secuencia avanza exactamente 1 por día
   calendario y la misma fecha produce la misma selección en
   cualquier huso horario.
   ========================================================= */

test("NY: startDate 2026-02-16, dayKey 2026-03-09 (cruza DST de 2026-03-08)", () => {
  const DST = {
    poolGames: poolOf(["wordle-player", "career", "shirt"]),
    gamesPerDay: 1,
    startDate: "2026-02-16",
    excludedDays: [],
    wrap: true,
  };

  /* Referencia civil independiente: Feb16 -> Mar7/8/9 = 19/20/21 */
  assert.equal(civilDiff("2026-02-16", "2026-03-07"), 19);
  assert.equal(civilDiff("2026-02-16", "2026-03-08"), 20);
  assert.equal(civilDiff("2026-02-16", "2026-03-09"), 21);

  const r7 = resolveRotatingGame(DST, "2026-03-07");
  const r8 = resolveRotatingGame(DST, "2026-03-08");
  const r9 = resolveRotatingGame(DST, "2026-03-09");

  /* Antes de la transición, el día de la transición y después */
  assert.equal(r7.rotationIndex, 19 % 3);
  assert.equal(r8.rotationIndex, 20 % 3);
  assert.equal(r9.rotationIndex, 21 % 3);

  /* El día civil de 23h NO desplaza la selección */
  assert.notEqual(r8.rotationIndex, r7.rotationIndex);
  assert.notEqual(r9.rotationIndex, r8.rotationIndex);
});

test("NY: la misma fecha calendario produce la misma selección (DST-safe)", () => {
  const DST = {
    poolGames: poolOf(["wordle-player", "career", "shirt"]),
    gamesPerDay: 1,
    startDate: "2026-02-16",
    excludedDays: [],
    wrap: true,
  };

  const a = resolveRotatingGame(DST, "2026-03-09");
  const b = resolveRotatingGame(DST, "2026-03-09");

  assert.equal(a.rotationIndex, b.rotationIndex);
  assert.equal(a.todayGameType, b.todayGameType);

  /*
   * Selección EXACTA e independiente del huso: el dayKey es un
   * calendario, no un instante (el motor ya no divide
   * instantes locales por 86400000).
   */
  assert.equal(a.rotationIndex, 21 % 3);
  assert.equal(a.todayGameType, DST.poolGames[0].gameType);
});

test("NY: excludedDays semanal sigue por dia civil a traves de DST", () => {
  const DST_SUN = {
    poolGames: poolOf(["wordle-player", "career", "shirt"]),
    gamesPerDay: 1,
    startDate: "2026-02-16",
    excludedDays: [0], // domingo
    wrap: true,
  };

  /*
   * Referencia civil: dias validos (no-domingo) desde 02-16
   * hasta el dayKey, generados con getUTCDay del dia civil.
   */
  function validDays(dayKey) {
    const diff = civilDiff("2026-02-16", dayKey);
    let validDays = 0;

    for (let offset = 0; offset <= diff; offset += 1) {
      const weekday = new Date(
        (civilDayNum("2026-02-16") + offset) * 86400000,
      ).getUTCDay();

      if (weekday === 0) continue;

      if (offset === diff) return validDays;

      validDays += 1;
    }

    return validDays;
  }

  for (const key of ["2026-03-07", "2026-03-08", "2026-03-09"]) {
    if (new Date(`${key}T00:00:00Z`).getUTCDay() === 0) {
      assert.equal(resolveRotatingGame(DST_SUN, key), null);
      continue;
    }

    const resolved = resolveRotatingGame(DST_SUN, key);

    assert.equal(
      resolved.rotationIndex,
      validDays(key) % 3,
      `${key}: index ${resolved.rotationIndex}`,
    );
  }
});

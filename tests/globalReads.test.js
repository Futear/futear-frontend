/**
 * Politica de habilitacion de lecturas globales IndexedDB
 * (useAllPlayers / useAllCoaches via useGameResources).
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  computeGlobalReadsPending,
  isGlobalReadEnabled,
} from "@/lib/datasets/globalReads";

/* =========================================================
   GLOBAL
   ========================================================= */

test("global SIN players/coaches declarados: ambos disabled", () => {
  /* wordle-club, connections, picture, video, shirt, team-elite... */
  for (const needs of [false, undefined, null]) {
    assert.equal(
      isGlobalReadEnabled({ needs, context: "global" }),
      false,
    );
  }
});

test("global con players: players habilitado, coaches no", () => {
  assert.equal(
    isGlobalReadEnabled({ needs: true, context: "global" }),
    true,
  );
  assert.equal(isGlobalReadEnabled({ needs: false, context: "global" }), false);
});

test("global con ambos: ambos empties habilitados (top, team-country)", () => {
  const needs = true;

  assert.equal(isGlobalReadEnabled({ needs, context: "global" }), true);
  assert.equal(isGlobalReadEnabled({ needs, context: "global" }), true);
});

/* =========================================================
   SCOPES
   ========================================================= */

test("club: lecturas globales SIEMPRE disabled (aunque Players declarado)", () => {
  for (const needs of [true, false]) {
    assert.equal(isGlobalReadEnabled({ needs, context: "club" }), false);
  }
});

test("competition: lecturas globales SIEMPRE disabled", () => {
  for (const needs of [true, false]) {
    assert.equal(isGlobalReadEnabled({ needs, context: "competition" }), false);
  }
});

test("fallback conservador: career/match/link en global siguen habilitados", () => {
  /* config declara players: conservan lectura aunque la logica
     no la consuma (semantica previa intacta) */
  assert.equal(isGlobalReadEnabled({ needs: true, context: "global" }), true);
});

/* =========================================================
   PENDING POR CONFIRMACION DE TOKEN (epoch del retry)
   computeGlobalReadsPending — semantica del ciclo:
   idle -> loading -> error -> retryToken -> loading -> settle
   ========================================================= */

test("pending inicial: sin corrida confirmada (settledToken)", () => {
  const token = 0;

  assert.equal(
    computeGlobalReadsPending({
      retryToken: token,
      playersEnabled: true,
      playersSettledToken: null,
      coachesEnabled: false,
      coachesSettledToken: null,
    }),
    true,
  );
});

test("corrida confirmada: settledToken === token => sin pending", () => {
  for (const token of [0, 1, 5]) {
    assert.equal(
      computeGlobalReadsPending({
        retryToken: token,
        playersEnabled: true,
        playersSettledToken: token,
        coachesEnabled: true,
        coachesSettledToken: token,
      }),
      false,
    );
  }
});

test("retry: token nuevo con corrida vieja confirmada => pending, YA no mira error viejo", () => {
  /* error "recoverable" persiste mientras corre la nueva lectura,
     pero el pending se evalua por epoch del token */
  assert.equal(
    computeGlobalReadsPending({
      retryToken: 3,
      playersEnabled: true,
      playersSettledToken: 2,
      coachesEnabled: true,
      coachesSettledToken: 2,
    }),
    true,
  );
});

test("corrida cancelada sin confirmar: sigue pending hasta que la nueva confirme", () => {
  /* epoch avanzo pero ningun hook confirmo el token nuevo */
  assert.equal(
    computeGlobalReadsPending({
      retryToken: 4,
      playersEnabled: true,
      playersSettledToken: 3,
      coachesEnabled: true,
      coachesSettledToken: 2,
    }),
    true,
  );
});

test("hook deshabilitado JAMAS sostiene pending (club/competition)", () => {
  assert.equal(
    computeGlobalReadsPending({
      retryToken: 7,
      playersEnabled: false,
      playersSettledToken: 2,
      coachesEnabled: false,
      coachesSettledToken: 1,
    }),
    false,
  );

  /* parcial: players habilitado pendiente + coaches habilitado
     settle => pending solo por players */
  assert.equal(
    computeGlobalReadsPending({
      retryToken: 7,
      playersEnabled: true,
      playersSettledToken: 6,
      coachesEnabled: true,
      coachesSettledToken: 7,
    }),
    true,
  );
});

test("independencia: retry de players no espera re-lectura de coaches", () => {
  /* En el epoch del retry ambos hooks corren su effect: un
     coaches ya exitosa confirma el token MEDIANTE skip; players
     mantiene pending hasta terminar su reintento */
  assert.equal(
    computeGlobalReadsPending({
      retryToken: 9,
      playersEnabled: true,
      playersSettledToken: 8,
      coachesEnabled: true,
      coachesSettledToken: 9,
    }),
    true,
  );

  /* jugadores reintento completo; el skip de coaches ya
     confirmo el mismo token => exactamente sin pending */
  assert.equal(
    computeGlobalReadsPending({
      retryToken: 10,
      playersEnabled: true,
      playersSettledToken: 10,
      coachesEnabled: true,
      coachesSettledToken: 10,
    }),
    false,
  );
});

/**
 * Politica de habilitacion de lecturas globales IndexedDB
 * (useAllPlayers / useAllCoaches via useGameResources).
 */
import test from "node:test";
import assert from "node:assert/strict";

import { isGlobalReadEnabled } from "@/lib/datasets/globalReads";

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

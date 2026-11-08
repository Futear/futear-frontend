/**
 * Contrato de normalizeDataset (fetchDataset):
 *   - datos validos          -> array normalizado
 *   - respuesta vacia valida -> []
 *   - error de proceso       -> null (nunca [] que simule exito)
 *   - resultado null/invalid -> [] vacio legitimo
 */
import test from "node:test";
import assert from "node:assert/strict";

import { normalizeDataset } from "@/lib/datasets/fetchDataset";

/* =========================================================
   RESPUESTA VALIDA CON DATOS
   ========================================================= */

test("clubs: normaliza raw.clubs", () => {
  const result = normalizeDataset("clubs", {
    clubs: [{ id: "boca" }, { id: "river" }],
  });

  assert.equal(result.length, 2);
  assert.equal(result[0].id, "boca");
});

test("players: normaliza raw.players", () => {
  const result = normalizeDataset("players", {
    players: [{ id: "p1" }],
    clubStats: [],
  });

  assert.equal(result.length, 1);
  assert.equal(result[0].id, "p1");
});

test("nationalTeams: normaliza raw.nationalTeams", () => {
  const result = normalizeDataset("nationalTeams", {
    nationalTeams: [{ id: "arg" }],
  });

  assert.equal(result.length, 1);
});

test("dataset desconocido: passthrough del raw array", () => {
  assert.deepEqual(normalizeDataset("custom", [1, 2]), [1, 2]);
});

/* =========================================================
   RESPUESTA VALIDA VACIA (exito legitimo, NO error)
   ========================================================= */

test("respuesta vacia valida (players: []): se conserva []", () => {
  assert.deepEqual(normalizeDataset("players", { players: [] }), []);
});

test("respuesta vacia valida (competitions: []): se conserva []", () => {
  assert.deepEqual(normalizeDataset("competitions", { competitions: [] }), []);
});

test("raw sin datos (null/undefined/vacio): [] vacio legitimo", () => {
  assert.deepEqual(normalizeDataset("clubs", null), []);
  assert.deepEqual(normalizeDataset("clubs", undefined), []);
  assert.deepEqual(normalizeDataset("clubs", ""), []);
});

/* =========================================================
   ERROR DE PROCESO / NORMALIZACION -> null
   ========================================================= */

test("error al procesar el raw: señal de fallo (null), NO exito vacio", () => {
  const poison = new Proxy(
    {},
    {
      get() {
        throw new Error("estructura corrompida");
      },
    },
  );

  assert.equal(normalizeDataset("clubs", poison), null);
  assert.equal(normalizeDataset("players", poison), null);
});

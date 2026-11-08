/**
 * Contrato de clasificacion de lecturas globales IndexedDB
 * (runGlobalRead, usado por useAllPlayers/useAllCoaches):
 *
 *   - exito con datos              -> SUCCESS (data intacta)
 *   - exito con [] legitimo (IDB   -> SUCCESS (NO error)
 *     vacia / primera visita)
 *   - error con DB disponible      -> RECOVERABLE (reintento viable)
 *   - DB no disponible (guard      -> UNAVAILABLE (no reintentar;
 *     dbAvailable envenenado)        requiere recargar)
 *
 * Sin reintentos automaticos: cada lectura se invoca UNA vez.
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  GLOBAL_READ_STATUS,
  runGlobalRead,
} from "@/lib/db/globalReadRunner";

const { SUCCESS, RECOVERABLE_ERROR, UNAVAILABLE } = GLOBAL_READ_STATUS;

const DB_AVAILABLE = async () => true;
const DB_UNAVAILABLE = async () => false;

/* =========================================================
   EXITO CON DATOS
   ========================================================= */

test("exito con datos: status success, array intacto", async () => {
  const players = [{ _id: "p1" }, { _id: "p2" }];

  let calls = 0;

  const result = await runGlobalRead({
    readFn: async () => {
      calls += 1;
      return players;
    },
    isDBAvailableFn: DB_AVAILABLE,
  });

  assert.equal(calls, 1);
  assert.equal(result.status, SUCCESS);
  assert.deepEqual(result.data, players);
  assert.equal(result.error, undefined);
});

/* =========================================================
   EXITO VACIO LEGITIMO (NO es fallo)
   ========================================================= */

test("[] legitimo (IDB vacia): success, NO clasificado como error", async () => {
  let calls = 0;

  const result = await runGlobalRead({
    readFn: async () => {
      calls += 1;
      return [];
    },
    isDBAvailableFn: DB_AVAILABLE,
  });

  assert.equal(calls, 1);
  assert.equal(result.status, SUCCESS);
  assert.deepEqual(result.data, []);
});

test("resultado falso (null/undefined): success con []", async () => {
  const result = await runGlobalRead({
    readFn: async () => null,
    isDBAvailableFn: DB_AVAILABLE,
  });

  assert.equal(result.status, SUCCESS);
  assert.deepEqual(result.data, []);
});

/* =========================================================
   ERROR RECUPERABLE (DB accesible)
   ========================================================= */

test("error de transaccion/reconstruccion con DB disponible: recoverable", async () => {
  const originalError = new Error("VersionError: connection closed");

  const result = await runGlobalRead({
    readFn: async () => {
      throw originalError;
    },
    isDBAvailableFn: DB_AVAILABLE,
  });

  assert.equal(result.status, RECOVERABLE_ERROR);
  assert.equal(result.error, originalError);
  assert.equal(result.data, undefined);
});

/* =========================================================
   IDB INACCESIBLE
   ========================================================= */

test("DB no disponible (guard envenenado): unavailable, NO recoverable", async () => {
  const originalError = new Error("DB disabled");

  const result = await runGlobalRead({
    readFn: async () => {
      throw originalError;
    },
    isDBAvailableFn: DB_UNAVAILABLE,
  });

  assert.equal(result.status, UNAVAILABLE);
  assert.equal(result.error, originalError);
});

/* =========================================================
   ERROR PERSISTENTE + SIN REINTENTO AUTOMATICO
   ========================================================= */

test("error persistente: mismo status en lecturas consecutivas", async () => {
  const readFn = async () => {
    throw new Error("reconstruccion rota");
  };

  const first = await runGlobalRead({ readFn, isDBAvailableFn: DB_AVAILABLE });
  const second = await runGlobalRead({ readFn, isDBAvailableFn: DB_AVAILABLE });

  assert.equal(first.status, RECOVERABLE_ERROR);
  assert.equal(second.status, RECOVERABLE_ERROR);
});

test("sin reintentos automaticos: readFn se llama una sola vez", async () => {
  let calls = 0;

  await runGlobalRead({
    readFn: async () => {
      calls += 1;
      throw new Error("fallo");
    },
    isDBAvailableFn: DB_AVAILABLE,
  });

  assert.equal(calls, 1);
});

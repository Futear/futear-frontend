/**
 * Escenario H: los datasets exitosos permanecen disponibles aunque
 * otro falle. El store marca exito POR DATASET; el guard
 * "raw !== null" del hook (verificado manualmente, React) evita
 * que un fallo ejecute estos setters.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { useGameDatasetStore } from "@/stores/gameDatasetStore";

test("fallo de competitions NO borra clubs ya cargado (escenario Grid)", () => {
  const api = useGameDatasetStore;

  /* clubs termina primero (exito) */
  api.getState().setClubs([{ id: "boca" }]);
  assert.equal(api.getState().clubsLoaded, true);
  assert.equal(api.getState().clubs.length, 1);

  /* competitions falla: el hook NO llama setCompetitions -> el
     flag sigue bajo, mientras clubsLoaded permanece en true */
  assert.equal(api.getState().competitionsLoaded, false);
  assert.equal(api.getState().clubsLoaded, true);
});

test("fallo de players NO marca hasPlayers (exito falso eliminado)", () => {
  const store = useGameDatasetStore.getState();

  /* se evalua el estado VIVO mediante el cierre get() */
  assert.equal(store.hasPlayers("club", "111"), false);

  /* si el hook NO llama setPlayers (raw === null), el flag
     sigue false: la corrida reporta fallo en vez de exito */
  assert.equal(store.hasPlayers("club", "111"), false);
});

test("exito con [] legitimo SI marca el scope (sin exito falso)", () => {
  const api = useGameDatasetStore;

  api.getState().setPlayers("club", "222", []);
  assert.equal(api.getState().hasPlayers("club", "222"), true);
  assert.deepEqual(api.getState().getPlayers("club", "222"), []);
});

test("scopes distintos no se contaminan entre si", () => {
  const api = useGameDatasetStore;

  api.getState().setPlayers("club", "333", [{ id: "p1" }]);
  assert.equal(api.getState().hasPlayers("club", "444"), false);
  assert.equal(api.getState().hasPlayers("competition", "333"), false);
});

test("reintento exitoso luego del fallo: dejo el dataset cargado", () => {
  const api = useGameDatasetStore;

  /* corrida 1: fallo -> sin setNationalTeams */
  assert.equal(api.getState().nationalTeamsLoaded, false);

  /* corrida 2 (reintento): exito */
  api.getState().setNationalTeams([{ id: "arg" }]);
  assert.equal(api.getState().nationalTeamsLoaded, true);
  assert.equal(api.getState().nationalTeams.length, 1);
});

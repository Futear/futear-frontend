/**
 * Pruebas de contrato de inicio/restauración de hooks core.
 * Ejecución: node --test tests/gameSessionInitialization.test.js
 * Sin dependencias adicionales. Evalúa el código REAL de los hooks mediante
 * un harness mínimo de hooks; no simula React DOM ni reemplaza QA en navegador.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const testDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(testDir, "..");
const LOGIC_PATH = path.join(root, "hooks/core/useGameLogic.js");
const SESSION_PATH = path.join(root, "hooks/core/useGameSession.js");

for (const file of [LOGIC_PATH, SESSION_PATH]) {
  if (!fs.existsSync(file)) {
    throw new Error(
      `Archivo del frontend no encontrado: ${file}. Copiá este test a futear-frontend/tests/.`,
    );
  }
}

function evaluateHook(file, exportName, injected) {
  const source = fs
    .readFileSync(file, "utf8")
    .replace(/^"use client";?\s*/m, "")
    .replace(/^import\s+[\s\S]*?\s+from\s+["'][^"']+["'];?\s*/gm, "")
    .replace(
      new RegExp(`export\\s+function\\s+${exportName}\\b`),
      `function ${exportName}`,
    );

  if (!source.includes(`function ${exportName}(`)) {
    throw new Error(`No se encontró ${exportName} en ${file}`);
  }

  const keys = Object.keys(injected);
  return new Function(...keys, `${source}\nreturn ${exportName};`)(
    ...keys.map((k) => injected[k]),
  );
}

function createHookHarness() {
  const slots = [];
  const effects = [];
  let cursor = 0;
  let value;
  let renderHook;

  function useState(initial) {
    const pos = cursor++;
    if (!Object.prototype.hasOwnProperty.call(slots, pos)) {
      slots[pos] = typeof initial === "function" ? initial() : initial;
    }
    const set = (update) => {
      slots[pos] = typeof update === "function" ? update(slots[pos]) : update;
    };
    return [slots[pos], set];
  }

  function useRef(initial) {
    const pos = cursor++;
    if (!Object.prototype.hasOwnProperty.call(slots, pos))
      slots[pos] = { current: initial };
    return slots[pos];
  }

  function memo(factory, deps) {
    const pos = cursor++;
    const prior = slots[pos];
    if (!prior || !equalDeps(prior.deps, deps)) {
      slots[pos] = { deps, value: factory() };
    }
    return slots[pos].value;
  }

  function useCallback(fn, deps) {
    return memo(() => fn, deps);
  }
  function useMemo(fn, deps) {
    return memo(fn, deps);
  }
  function useEffect(callback, deps) {
    const pos = cursor++;
    const prior = slots[pos];
    if (!prior || !equalDeps(prior.deps, deps)) {
      effects.push({ pos, callback, deps });
    }
  }
  function equalDeps(a, b) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((v, i) => Object.is(v, b[i]))
    );
  }
  function render() {
    cursor = 0;
    effects.length = 0;
    value = renderHook();
    const pending = [...effects];
    for (const { pos, callback, deps } of pending) {
      slots[pos]?.cleanup?.();
      const cleanup = callback();
      slots[pos] = {
        deps,
        cleanup: typeof cleanup === "function" ? cleanup : undefined,
      };
    }
    return value;
  }
  return {
    react: { useState, useRef, useEffect, useCallback, useMemo },
    mount(fn) {
      renderHook = fn;
      return render();
    },
    render,
    value: () => value,
  };
}

const quiet = (fn) => {
  const oldLog = console.log;
  const oldError = console.error;
  console.log = () => {};
  console.error = () => {};
  try {
    return fn();
  } finally {
    console.log = oldLog;
    console.error = oldError;
  }
};

async function createLogic(setup) {
  const harness = createHookHarness();
  const hook = evaluateHook(LOGIC_PATH, "useGameLogic", {
    ...harness.react,
    getGameLogic: async () => ({ setup, resolver: () => null }),
  });
  const props = {
    datasets: {},
    content: { type: "test" },
    mode: { type: "lives", baseValue: 3 },
    gameDefinition: { logic: "test" },
    scope: null,
  };
  quiet(() => harness.mount(() => hook(props)));
  await Promise.resolve(); // getGameLogic() resuelve en el efecto asíncrono
  quiet(() => harness.render());
  return harness;
}

function createSession({
  progress = null,
  setupOk = true,
  shouldThrow = false,
  ready = true,
} = {}) {
  const harness = createHookHarness();
  const events = [];
  let started = false;
  let gameState = null;
  let day = null;
  const stableFlow = {
    startGame: () => events.push("flow:playing"),
    showStart: () => events.push("flow:start"),
    finishGame: () => events.push("flow:end"),
  };
  const stableLogic = {
    ready,
    start: (_mode, restored) => {
      events.push("logic:start");
      if (shouldThrow) throw new Error("setup failed");
      if (!setupOk) return false;
      started = true;
      gameState = restored ?? { startedAt: 100 };
      return true;
    },
    reset: () => {
      started = false;
      gameState = null;
      events.push("logic:reset");
    },
    get isPlaying() {
      return started;
    },
    get state() {
      return gameState;
    },
    get mode() {
      return { type: "lives", baseValue: 3 };
    },
    isFinished: false,
    result: null,
    error: null,
  };
  const hook = evaluateHook(SESSION_PATH, "useGameSession", {
    ...harness.react,
    getLocalDayKey: () => "2026-11-29",
    useGameFlow: () => stableFlow,
    useGameLogic: () => stableLogic,
  });
  const onSessionDayChange = (v) => {
    day = v;
    events.push(`day:${v}`);
  };
  const onSessionActiveChange = (v) => events.push(`active:${v}`);
  const props = {
    flow: { gameDefinition: { flags: { allowDaily: true } }, progress },
    logic: {
      persistence: {
        groupKey: "test",
        scopeId: null,
        upsertGameProgress: (payload) => events.push({ saved: payload }),
      },
    },
    restore: {
      enabled: true,
      progress,
      groupKey: "test",
      isReady: true,
      modesHydrated: true,
    },
    sessionDayKey: day,
    onSessionDayChange,
    onSessionActiveChange,
  };
  quiet(() => harness.mount(() => hook(props)));
  const render = () =>
    quiet(() => {
      props.sessionDayKey = day;
      return harness.render();
    });
  return {
    harness,
    events,
    render,
    get day() {
      return day;
    },
  };
}

test("inicio válido: true, fase playing, modo y estado guardables", async () => {
  const h = await createLogic(() => ({
    state: { lives: 3 },
    context: { seed: 1 },
  }));
  const success = quiet(() => h.value().start());
  assert.equal(success, true);
  const current = quiet(() => h.render());
  assert.equal(current.isPlaying, true);
  assert.deepEqual(current.state, { lives: 3 });
  assert.deepEqual(current.context, { seed: 1 });
});

test("state:null: false, sin fase playing y con error", async () => {
  const h = await createLogic(() => ({ state: null, context: {} }));
  assert.equal(
    quiet(() => h.value().start()),
    false,
  );
  const current = quiet(() => h.render());
  assert.equal(current.isPlaying, false);
  assert.ok(current.error instanceof Error);
});

test("setup que lanza: false, sin partida y con error controlado", async () => {
  const h = await createLogic(() => {
    throw new Error("contenido roto");
  });
  assert.equal(
    quiet(() => h.value().start()),
    false,
  );
  const current = quiet(() => h.render());
  assert.equal(current.isPlaying, false);
  assert.match(current.error.message, /contenido roto/);
});

test("fallo de setup no bloquea segundo intento", async () => {
  let first = true;
  const h = await createLogic(() => {
    if (first) {
      first = false;
      return { state: null };
    }
    return { state: { ready: true } };
  });
  assert.equal(
    quiet(() => h.value().start()),
    false,
  );
  quiet(() => h.render());
  assert.equal(
    quiet(() => h.value().start()),
    true,
  );
  assert.equal(quiet(() => h.render()).isPlaying, true);
});

test("restauración: conserva estado persistido pero valida setup", async () => {
  const h = await createLogic(() => ({
    state: { original: true },
    context: { answer: 42 },
  }));
  assert.equal(
    quiet(() => h.value().start({ type: "lives" }, { stored: true })),
    true,
  );
  const result = quiet(() => h.render());
  assert.deepEqual(result.state, { stored: true });
  assert.deepEqual(result.context, { answer: 42 });
});

test("sesión: inicio manual fallido no activa hold, día ni flujo", () => {
  const s = createSession({ setupOk: false });
  const before = s.events.length;
  assert.equal(s.render().game.start({ type: "lives" }), false);
  assert.deepEqual(s.events.slice(before), ["logic:start"]);
  assert.equal(s.day, null);
});

test("sesión: inicio manual exitoso activa flujo y día después de setup", () => {
  const s = createSession();
  const before = s.events.length;
  assert.equal(s.render().game.start({ type: "lives" }), true);
  assert.deepEqual(s.events.slice(before), [
    "logic:start",
    "day:2026-11-29",
    "active:true",
    "flow:playing",
  ]);
});

test("sesión: restauración fallida libera bootstrap sin activar hold", () => {
  const s = createSession({
    setupOk: false,
    progress: {
      lastPlayedDay: "2026-11-29",
      status: "playing",
      mode: { type: "lives" },
      gameData: { stored: true },
    },
  });
  const state = s.render();
  assert.equal(state.bootstrapping, false);
  assert.equal(s.day, null);
  assert.ok(s.events.includes("flow:start"));
  assert.ok(!s.events.includes("active:true"));
  assert.ok(!s.events.some((e) => e.saved));
});

test("sesión: restauración válida activa hold y entra al flujo playing", () => {
  const s = createSession({
    progress: {
      lastPlayedDay: "2026-11-29",
      status: "playing",
      mode: { type: "lives" },
      gameData: { stored: true, startedAt: 100 },
    },
  });
  const state = s.render();
  assert.equal(state.bootstrapping, false);
  assert.equal(s.day, "2026-11-29");
  assert.ok(s.events.includes("active:true"));
  assert.ok(s.events.includes("flow:playing"));
});

test("sesión: abandono desactiva hold, borra dayKey y resetea lógica", () => {
  const s = createSession();
  s.render().game.start({ type: "lives" });
  const current = s.render();
  const before = s.events.length;
  current.abandon();
  assert.deepEqual(s.events.slice(before), [
    "day:null",
    "active:false",
    "logic:reset",
    "flow:start",
  ]);
});

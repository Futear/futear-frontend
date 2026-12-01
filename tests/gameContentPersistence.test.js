/**
 * Migracion del estado persistido del store de contenidos:
 *   - conserva contentsByScope (compatibilidad con v4)
 *   - descarta errorScopes/loadingScopes heredados
 *   - un retryAt de 1 h de un 429 antiguo no sobrevive
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  GAME_CONTENT_STORE_VERSION,
  migrateGameContentPersistedState,
} from "@/lib/game-content/gameContentPersistence";

const DAY = "2026-11-09";

test("version persistida: 5 (migracion desde v4)", () => {
  assert.equal(GAME_CONTENT_STORE_VERSION, 5);
});

test("migracion: conserva el contenido cacheado del scope", () => {
  const contentsByScope = {
    global: {
      version: DAY,
      data: { bingo: { seed: "conservado" } },
    },
  };

  const migrated = migrateGameContentPersistedState({ contentsByScope });

  assert.deepEqual(migrated, { contentsByScope });
  assert.notEqual(migrated.contentsByScope, contentsByScope, "copia, no muta");
});

test("migracion: descarta errorScopes heredados con retryAt de 1 h", () => {
  const now = Date.UTC(2026, 10, 9, 12, 0, 0);

  const migrated = migrateGameContentPersistedState({
    contentsByScope: { global: { version: DAY, data: {} } },
    errorScopes: {
      global: { day: DAY, retryAt: now + 60 * 60 * 1000 },
    },
    loadingScopes: { global: true },
  });

  assert.deepEqual(migrated, {
    contentsByScope: { global: { version: DAY, data: {} } },
  });
  assert.equal("errorScopes" in migrated, false);
  assert.equal("loadingScopes" in migrated, false);
});

test("migracion: estado ausente o corrupto -> store vacio pero valido", () => {
  for (const persisted of [null, undefined, {}, { contentsByScope: null }, { contentsByScope: [1, 2] }]) {
    assert.deepEqual(migrateGameContentPersistedState(persisted), {
      contentsByScope: {},
    });
  }
});

/**
 * Team Local (team-local): el club del scope NUNCA puede ser
 * candidato a objetivo.
 *
 * Regresión QA de la beta:
 *   - FutCuervo  -> entityId 68429af7587b60bfbe49342b (San Lorenzo)
 *   - FutGallina -> entityId 68435729425fafbd36307057 (River Plate)
 *   - FutBostero -> entityId 6845d1a12a6508b8040e8cda (Boca Juniors)
 *
 * Cubre:
 *   1. teamBuilderLogic.setup entrega targets sin el entityId
 *      (wiring datasets.scopeId -> getBaseData).
 *   2. getBaseData excluye el entityId (no el _id del scope)
 *      por ID normalizado en TODOS los pasos de fallback.
 *   3. getNextTarget / getNextCoachTarget jamás devuelven el
 *      entityId, ni agotando los demás targets.
 *   4. Contexto global intacto.
 *   5. Jugadores que pasaron por el club del scope siguen en
 *      la base del juego.
 *   6. Un reinicio (nuevo setup) vuelve a excluirlo.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { localRules } from "@/hooks/game-logic/teamBuilder/localRules";
import { teamBuilderLogic } from "@/hooks/game-logic/teamBuilder/index";
import { normalizeId } from "@/hooks/game-logic/teamBuilder/utilsCore";

const SCOPE_SLUGS = ["futcuervo", "futgallina", "futbostero"];

function loadScope(slug) {
  return JSON.parse(
    readFileSync(
      fileURLToPath(
        new URL(`../config/scopes/club/${slug}.json`, import.meta.url),
      ),
      "utf8",
    ),
  );
}

const POSITIONS = ["PO", "LD", "CT", "LI", "MC", "MI", "PI", "PD", "CA"];

const RIVAL_A = "111111111111111111111111";
const RIVAL_B = "222222222222222222222222";
const RIVAL_OTHER_LEAGUE = "333333333333333333333333";

/*
 * El club del scope va en la posición 1 (nunca en0): con el
 * bug previo el fallback elegía clubs[0] y el club del scope
 * quedaba como candidato a objetivo.
 */
function buildClubs({ entityId, _id: scopeDocId }) {
  return [
    { _id: RIVAL_A, name: "Rival A", leagueId: "liga-1", probability: 80 },
    {
      _id: entityId,
      name: "Club del scope",
      leagueId: "liga-1",
      probability: 90,
    },
    { _id: RIVAL_B, name: "Rival B", leagueId: "liga-1", probability: 70 },
    {
      _id: RIVAL_OTHER_LEAGUE,
      name: "Rival otra liga",
      leagueId: "liga-2",
      probability: 60,
    },
    /* Decoy: _id del documento de scope (nunca es un Club real).
       Demuestra que la exclusión usa el entityId y no el _id. */
    {
      _id: scopeDocId,
      name: "Decoy scope doc",
      leagueId: "liga-1",
      probability: 50,
    },
  ];
}

function buildPlayers({ entityId }) {
  return [
    {
      _id: "p-scope",
      fullName: "Pasó por el scope",
      shortName: "Scope",
      positions: POSITIONS,
      clubs: [entityId],
    },
    {
      _id: "p-dual",
      fullName: "Scope y rival",
      shortName: "Dual",
      positions: POSITIONS,
      clubs: [entityId, RIVAL_A],
    },
    {
      _id: "p-rival",
      fullName: "Solo rival",
      shortName: "Rival",
      positions: POSITIONS,
      clubs: [RIVAL_A],
    },
  ];
}

function baseDataFor(scope, context = "club") {
  return localRules.getBaseData({
    scopeId: context === "club" ? scope.entityId : null,
    players: buildPlayers(scope),
    coaches: [],
    clubs: buildClubs(scope),
    context,
  });
}

function runTeamLocalSetup(scope, context) {
  return teamBuilderLogic.setup({
    datasets: {
      players: buildPlayers(scope),
      coaches: [],
      clubs: buildClubs(scope),
      competitions: [],
      nationalTeams: [],
      scopeId: context === "club" ? scope.entityId : null,
      context,
    },
    gameDefinition: { gameType: "team-local" },
    mode: null,
    content: null,
  });
}

/* =========================================================
   1. WIRING COMPLETO (setup -> getBaseData)
   ========================================================= */

test("setup de team-local: los tres clubes nunca reciben su entityId como target", () => {
  for (const slug of SCOPE_SLUGS) {
    const scope = loadScope(slug);
    const result = runTeamLocalSetup(scope, "club");

    const targetIds = result.context.baseData.clubs.map((c) =>
      normalizeId(c._id),
    );

    assert.ok(
      !targetIds.includes(normalizeId(scope.entityId)),
      `${slug}: el entityId no debe estar entre los candidatos`,
    );

    /* El _id del documento de scope NO es la clave de exclusion. */
    assert.ok(
      targetIds.includes(normalizeId(scope._id)),
      `${slug}: el _id del scope no se usa para excluir clubes`,
    );

    assert.ok(
      result.state.currentTarget,
      `${slug}: debe existir un target inicial`,
    );
    assert.notEqual(
      normalizeId(result.state.currentTarget._id),
      normalizeId(scope.entityId),
      `${slug}: el target inicial no puede ser el club del scope`,
    );
  }
});

/* =========================================================
   2. SELECCION CONSECUTIVA DE OBJETIVOS
   ========================================================= */

test("getNextTarget: jamás devuelve el entityId (los tres clubes)", () => {
  for (const slug of SCOPE_SLUGS) {
    const scope = loadScope(slug);
    const baseData = baseDataFor(scope);
    const usedTargets = [];

    for (let i = 0; i < 50; i++) {
      const target = localRules.getNextTarget({
        baseData,
        usedTargets: [...usedTargets],
        usedPlayers: [],
        vacantPositions: POSITIONS,
      });

      assert.notEqual(
        normalizeId(target?._id),
        normalizeId(scope.entityId),
        `${slug}: getNextTarget devolvió el club del scope`,
      );

      if (target) usedTargets.push(target._id);
    }
  }
});

test("getNextCoachTarget: jamás devuelve el entityId (los tres clubes)", () => {
  for (const slug of SCOPE_SLUGS) {
    const scope = loadScope(slug);

    const coaches = [
      { _id: "c-1", fullName: "DT scope", clubs: [scope.entityId] },
      { _id: "c-2", fullName: "DT rival", clubs: [RIVAL_A] },
      {
        _id: "c-3",
        fullName: "DT scope y rival",
        clubs: [scope.entityId, RIVAL_B],
      },
    ];

    const baseData = localRules.getBaseData({
      scopeId: scope.entityId,
      players: buildPlayers(scope),
      coaches,
      clubs: buildClubs(scope),
      context: "club",
    });

    const usedTargets = [];

    for (let i = 0; i < 50; i++) {
      const target = localRules.getNextCoachTarget({
        baseData,
        usedTargets: [...usedTargets],
      });

      assert.notEqual(
        normalizeId(target?._id),
        normalizeId(scope.entityId),
        `${slug}: getNextCoachTarget devolvió el club del scope`,
      );

      if (target) usedTargets.push(target._id);
    }
  }
});

/* =========================================================
   3. FALLBACKS: NUNCA REINTEGRA EL CLUB DEL SCOPE
   ========================================================= */

test("fallback último recurso no reintegra el club del scope", () => {
  const scope = loadScope("futcuervo");

  const onlyScopeClub = [
    {
      _id: scope.entityId,
      name: "San Lorenzo",
      leagueId: "liga-1",
      probability: 90,
    },
  ];

  const baseData = localRules.getBaseData({
    scopeId: scope.entityId,
    players: buildPlayers(scope),
    coaches: [],
    clubs: onlyScopeClub,
    context: "club",
  });

  /* Sin candidatos posibles: lista vacía, jamás el club del scope. */
  assert.deepEqual(baseData.clubs, []);

  const target = localRules.getNextTarget({
    baseData,
    usedTargets: [],
    usedPlayers: [],
    vacantPositions: POSITIONS,
  });

  assert.equal(target, null);
});

test("fallback por liga no reintegra el club del scope", () => {
  const scope = loadScope("futgallina");

  /* Ningún otro club de la liga del scope: el paso 2 (todos
     menos el scope) debe seguir excluyéndolo. */
  const clubs = [
    {
      _id: scope.entityId,
      name: "River",
      leagueId: "liga-1",
      probability: 90,
    },
    {
      _id: RIVAL_OTHER_LEAGUE,
      name: "Rival otra liga",
      leagueId: "liga-2",
      probability: 60,
    },
  ];

  const baseData = localRules.getBaseData({
    scopeId: scope.entityId,
    players: [],
    coaches: [],
    clubs,
    context: "club",
  });

  assert.deepEqual(
    baseData.clubs.map((c) => c._id),
    [RIVAL_OTHER_LEAGUE],
  );
});

/* =========================================================
   4. CONTEXTO GLOBAL INTACTO
   ========================================================= */

test("contexto global sin cambios: el entityId sigue siendo candidato", () => {
  const scope = loadScope("futbostero");

  const baseData = baseDataFor(scope, "global");
  const targetIds = baseData.clubs.map((c) => c._id);

  /* Comportamiento previo: en global solo rige el fallback clubs[0]. */
  assert.ok(
    !targetIds.includes(RIVAL_A),
    "en global clubs[0] sigue excluido (comportamiento previo)",
  );
  assert.ok(
    targetIds.includes(scope.entityId),
    "en global el entityId NO se excluye (no hay club de scope)",
  );

  const result = runTeamLocalSetup(scope, "global");

  assert.ok(
    result.context.baseData.clubs.some((c) => c._id === scope.entityId),
    "setup global conserva al entityId como candidato",
  );
});

/* =========================================================
   5. JUGADORES DEL CLUB DEL SCOPE (REGLAS EXISTENTES)
   ========================================================= */

test("jugadores que pasaron por el club del scope siguen en la base", () => {
  for (const slug of SCOPE_SLUGS) {
    const scope = loadScope(slug);
    const baseData = baseDataFor(scope);

    const ids = baseData.players.map((p) => p._id);

    assert.ok(
      ids.includes("p-scope"),
      `${slug}: quien pasó por el club del scope queda en la base`,
    );
    assert.ok(
      ids.includes("p-dual"),
      `${slug}: el dual scope+rival queda en la base`,
    );
    assert.ok(
      !ids.includes("p-rival"),
      `${slug}: solo-rival queda filtrado por el entityId`,
    );
  }
});

/* =========================================================
   6. REINICIO (NUEVO SETUP)
   ========================================================= */

test("reinicio (nuevo setup) vuelve a excluir al club del scope", () => {
  const scope = loadScope("futcuervo");

  const first = runTeamLocalSetup(scope, "club");
  const second = runTeamLocalSetup(scope, "club");

  for (const [label, result] of [
    ["primera partida", first],
    ["reinicio", second],
  ]) {
    const ids = result.context.baseData.clubs.map((c) => normalizeId(c._id));

    assert.ok(
      !ids.includes(normalizeId(scope.entityId)),
      `${label}: sin el club del scope en candidatos`,
    );
    assert.notEqual(
      normalizeId(result.state.currentTarget._id),
      normalizeId(scope.entityId),
      `${label}: target sin el club del scope`,
    );
  }
});

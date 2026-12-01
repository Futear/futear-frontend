"use client";

import { useMemo } from "react";

import { useGameDatasets } from "@/hooks/useGameDatasets";
import { useGameDatasetStore } from "@/stores/gameDatasetStore";
import { GLOBAL_READ_STATUS } from "@/lib/db/globalReadRunner";
import { computeGlobalReadsPending } from "@/lib/datasets/globalReads";
import { useAllPlayers } from "@/hooks/useAllPlayers";
import { useAllCoaches } from "@/hooks/useAllCoaches";
import {
  computeDatasetsReady,
  getRequiredGlobalDatasets,
} from "@/lib/datasets/globalDatasetNeeds";
import { isGlobalReadEnabled } from "@/lib/datasets/globalReads";
import { resolveRequiredDatasets } from "@/lib/datasets/scopedDatasetNeeds";

function buildScopeKey(context, scopeId) {
  if (context === "global") return "global";

  if (!context || !scopeId) return null;

  return `${context}:${scopeId}`;
}

function normalizeGlobalPlayers(players) {
  if (!Array.isArray(players)) return [];

  return players.map((p) => ({
    _id: p._id,
    fullName: p.fullName,
    shortName: p.shortName || p.fullName,
    profileImage: p.profileImage || null,
    positions: p.positions || [],
    leagues: p.stats?.map((s) => s.leagueId).filter(Boolean) || [],
  }));
}

export function useGameResources({
  gameDefinition,
  context,
  datasetScopeId,
  datasetRetryToken = 0,
  globalReadsRetryToken = 0,
}) {
  /* Datasets EFECTIVOS del juego para el contexto actual.
     Caso acotado (FutMundial): los dos More or Less en
     competition no piden "players" porque su fuente es el
     contenido diario generado (ver
     lib/datasets/scopedDatasetNeeds.js). Global y club
     conservan exactamente lo declarado en config. */
  const requiredDatasets = useMemo(() => {
    return resolveRequiredDatasets({
      datasets: gameDefinition.datasets || [],
      gameDefinition,
      context,
    });
  }, [gameDefinition, context]);

  const needsPlayers = requiredDatasets.includes("players");
  const needsCoaches = requiredDatasets.includes("coaches");

  const datasetScopeKey = buildScopeKey(context, datasetScopeId);

  /*
   * Datasets globales que este motor realmente consume
   * (lógica + autocompletados + fallbacks de bingo). Motor
   * desconocido => los tres (conservador).
   */
  const engineKey = gameDefinition?.engine ?? null;

  const requiredGlobalDatasets = useMemo(
    () => getRequiredGlobalDatasets(engineKey),
    [engineKey],
  );

  const { datasetsLoading, datasetsFailed } = useGameDatasets({
    datasets: requiredDatasets,
    requiredGlobalDatasets,
    context,
    entityId: datasetScopeId,
    retryToken: datasetRetryToken,
  });

  const clubsLoaded = useGameDatasetStore((s) => s.clubsLoaded);
  const competitionsLoaded = useGameDatasetStore((s) => s.competitionsLoaded);
  const nationalTeamsLoaded = useGameDatasetStore((s) => s.nationalTeamsLoaded);

  const scopedPlayers = useGameDatasetStore(
    (s) => s.playersByScope[datasetScopeKey],
  );

  const scopedCoaches = useGameDatasetStore(
    (s) => s.coachesByScope[datasetScopeKey],
  );

  const clubs = useGameDatasetStore((s) => s.clubs);
  const competitions = useGameDatasetStore((s) => s.competitions);
  const nationalTeams = useGameDatasetStore((s) => s.nationalTeams);

  /*
   * Lectura global de IndexedDB SOLO cuando el resultado se
   * usa: players/coaches declarados por config EN contexto
   * global (fallbacks de grid/bingo/moreOrLess incluidos).
   * Hooks SIEMPRE montados; el effect interno decide.
   */
  const globalPlayersEnabled = isGlobalReadEnabled({
    needs: needsPlayers,
    context,
  });

  const globalCoachesEnabled = isGlobalReadEnabled({
    needs: needsCoaches,
    context,
  });

  const {
    players: rawGlobalPlayers,
    loaded: globalLoaded,
    error: globalPlayersError,
    settledToken: globalPlayersSettledToken,
  } = useAllPlayers({
    enabled: globalPlayersEnabled,
    retryToken: globalReadsRetryToken,
  });

  const globalPlayers = useMemo(() => {
    if (!needsPlayers || context !== "global") return [];

    return normalizeGlobalPlayers(rawGlobalPlayers);
  }, [rawGlobalPlayers, needsPlayers, context]);

  const {
    coaches: rawGlobalCoaches,
    loaded: globalCoachesLoaded,
    error: globalCoachesError,
    settledToken: globalCoachesSettledToken,
  } = useAllCoaches({
    enabled: globalCoachesEnabled,
    retryToken: globalReadsRetryToken,
  });

  const globalCoaches = useMemo(() => {
    if (!needsCoaches || context !== "global") return [];

    return rawGlobalCoaches;
  }, [rawGlobalCoaches, needsCoaches, context]);

  const players = context === "global" ? globalPlayers : scopedPlayers;

  const coaches = context === "global" ? globalCoaches : scopedCoaches;

  const ready = useMemo(
    () =>
      computeDatasetsReady({
        requiredGlobalDatasets,
        clubsLoaded,
        competitionsLoaded,
        nationalTeamsLoaded,
        needsPlayers,
        needsCoaches,
        context,
        players,
        coaches,
        globalLoaded,
        globalCoachesLoaded,
      }),
    [
      requiredGlobalDatasets,
      clubsLoaded,
      competitionsLoaded,
      nationalTeamsLoaded,
      players,
      coaches,
      needsPlayers,
      needsCoaches,
      context,
      globalLoaded,
      globalCoachesLoaded,
    ],
  );

  /*
   * datasetsFailed es el estado REAL del pipeline de
   * useGameDatasets: una corrida TERMINO (loading=false) y aun
   * faltan datasets requeridos por este motor.
   *
   * NO se deriva de !ready: ready tambien depende de las
   * lecturas async de IndexedDB (useAllPlayers/useAllCoaches),
   * que pueden seguir cargando DESPUES de que los datasets
   * terminaron bien. Derivarlo mostraria un falso error.
   */

  /*
   * Estados de las lecturas globales (useAllPlayers/useAllCoaches).
   * INDEPENDIENTES de datasetsFailed: otros pipeline, otro error.
   *
   *   - pending:    habilitada, sin terminar y sin error (en curso)
   *   - failed:     alguna habilitada termino en ERROR real
   *   - unavailable: alguna falla es de IDB no utilizable
   *                  (reintentar no puede funcionar sin recargar)
   * Solo cuentan hooks HABILITADOS: en club/competition o juegos
   * sin players/coaches declarados no hay lectura ni fallo.
   */
  const globalReadsFailed = Boolean(globalPlayersError || globalCoachesError);

  const globalReadsUnavailable =
    globalPlayersError === GLOBAL_READ_STATUS.UNAVAILABLE ||
    globalCoachesError === GLOBAL_READ_STATUS.UNAVAILABLE;

  /* Pending por confirmacion de token (epochs), NO por
     !loaded && !error: con error anterior visible el derivado
     daba false y el ciclo "Reintentando" se cortaba antes de
     que la nueva lectura arrancara. */
  const globalReadsPending = computeGlobalReadsPending({
    retryToken: globalReadsRetryToken,
    playersEnabled: globalPlayersEnabled,
    playersSettledToken: globalPlayersSettledToken,
    coachesEnabled: globalCoachesEnabled,
    coachesSettledToken: globalCoachesSettledToken,
  });

  const globalReadsEnabled = globalPlayersEnabled || globalCoachesEnabled;

  return {
    ready,

    datasetsLoading,
    datasetsFailed,

    globalReadsEnabled,
    globalReadsPending,
    globalReadsFailed,
    globalReadsUnavailable,

    players,
    coaches,

    clubs,
    competitions,
    nationalTeams,
  };
}

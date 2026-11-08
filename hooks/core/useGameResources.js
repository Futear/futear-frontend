"use client";

import { useMemo } from "react";

import { useGameDatasets } from "@/hooks/useGameDatasets";
import { useGameDatasetStore } from "@/stores/gameDatasetStore";
import { useAllPlayers } from "@/hooks/useAllPlayers";
import { useAllCoaches } from "@/hooks/useAllCoaches";
import {
  computeDatasetsReady,
  getRequiredGlobalDatasets,
} from "@/lib/datasets/globalDatasetNeeds";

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

export function useGameResources({ gameDefinition, context, datasetScopeId }) {
  const requiredDatasets = useMemo(() => {
    return gameDefinition.datasets || [];
  }, [gameDefinition.datasets]);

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

  useGameDatasets({
    datasets: requiredDatasets,
    requiredGlobalDatasets,
    context,
    entityId: datasetScopeId,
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

  const { players: rawGlobalPlayers, loaded: globalLoaded } = useAllPlayers();

  const globalPlayers = useMemo(() => {
    if (!needsPlayers || context !== "global") return [];

    return normalizeGlobalPlayers(rawGlobalPlayers);
  }, [rawGlobalPlayers, needsPlayers, context]);

  const { coaches: rawGlobalCoaches, loaded: globalCoachesLoaded } =
    useAllCoaches();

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

  return {
    ready,

    players,
    coaches,

    clubs,
    competitions,
    nationalTeams,
  };
}

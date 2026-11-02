"use client";

import { useEffect, useMemo, useState } from "react";

import { useGameModes } from "@/hooks/core/useGameModes";
import { loadGameEngine } from "@/lib/loadGameEngine";

import { useGameContentStore } from "@/stores/gameContentStore";
import { useGameProgressStore } from "@/stores/gameProgressStore";

import LoadingScreen from "@/components/screens/LoadingScreen";
import StartScreen from "@/components/screens/StartScreen";

import { getLocalDayKey } from "@/lib/date/dayKey";

import { useGameSession } from "@/hooks/core/useGameSession";
import { useGameResources } from "@/hooks/core/useGameResources";
import { useGameContents } from "@/hooks/core/useGameContents";

import { resolveRotatingGame } from "@/lib/rotation/resolveRotatingGame";

import {
  fetchGlobalPlayers,
  fetchGlobalCoaches,
} from "@/lib/fetchSearchGlobal";

/* =========================================================
   LOCKED ROTATING GAME
========================================================= */

function LockedRotatingGame({ gameDefinition, todayGame, homeUrl }) {
  const title =
    gameDefinition?.presentation?.title ||
    gameDefinition?.gameType ||
    "Este juego";

  const todayTitle =
    todayGame?.presentation?.title || todayGame?.gameType || "otro juego";

  return (
    <div className="flex min-h-full items-center justify-center p-6">
      <div className="w-full max-w-md text-center">
        <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-8 shadow-xl">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-white/5 text-3xl">
            🔒
          </div>

          <h1 className="text-xl font-bold">{title}</h1>

          <p className="mt-3 text-sm text-muted-foreground">
            Este juego forma parte de la rotación diaria, pero hoy no está
            disponible.
          </p>

          <p className="mt-4 text-sm">
            Hoy toca <span className="font-semibold">{todayTitle}</span>.
          </p>

          <p className="mt-2 text-xs text-muted-foreground">
            Volvé mañana para jugar este desafío.
          </p>

          {homeUrl ? (
            <a
              href={homeUrl}
              className="mt-6 inline-flex items-center justify-center rounded-xl bg-white px-5 py-3 text-sm font-semibold text-black transition-opacity hover:opacity-90"
            >
              Volver a los juegos
            </a>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   GAME RUNTIME
========================================================= */

function GameRuntime(props) {
  const { gameDefinition, allScopeGames, groupKey, scope, context, homeUrl } =
    props;

  /* ================= SCOPE ================= */

  const datasetScopeId = context === "global" ? null : scope?.entityId || null;

  /* =========================================================
     SEARCH
  ========================================================= */

  /*
   * IMPORTANTE:
   *
   * CLUB:
   *   autocomplete utiliza exclusivamente el dataset local.
   *
   * GLOBAL / COMPETITION / OTROS:
   *   autocomplete NO utiliza el dataset local.
   *   Busca exclusivamente mediante Worker/API.
   *
   * Esto evita que, por ejemplo, una búsqueda global de
   * "Rodri" termine mostrando Rodríguez de San Lorenzo
   * simplemente porque existe en cachedPlayers.
   */
  const useGlobalSearch = context !== "club";

  /* ================= DATASETS ================= */

  const {
    ready: datasetsReady,
    players,
    coaches,
    clubs,
    competitions,
    nationalTeams,
  } = useGameResources({
    gameDefinition,
    context,
    datasetScopeId,
  });

  /* ================= CONTENT ================= */

  const contentHydrated = useGameContentStore((s) => s.hydrated);

  const { ready: contentReady, content } = useGameContents({
    gameDefinition,
    context,
    scope,
    games: allScopeGames,
  });

  /* ================= PROGRESS ================= */

  const hydrated = useGameProgressStore((s) => s.hydrated);

  const upsertGameProgress = useGameProgressStore((s) => s.upsertGameProgress);

  const progress = useGameProgressStore((s) => s.progress[groupKey]);

  console.log("CURRENT PROGRESS", progress);

  const localDayKey = getLocalDayKey();

  const isTodayProgress = progress?.lastPlayedDay === localDayKey;

  const isModeLocked =
    isTodayProgress &&
    (progress?.status === "playing" || progress?.status === "finished");

  /* ================= MODES ================= */

  const { selectedMode, setMode, modesHydrated } = useGameModes(gameDefinition);

  const modeConfig = useMemo(() => {
    return gameDefinition?.modes?.find((m) => m.key === selectedMode) ?? null;
  }, [gameDefinition, selectedMode]);

  console.log("MODE CONFIG", modeConfig);

  /* ================= READY ================= */

  const isReady = modesHydrated && datasetsReady && contentReady;

  /* ================= SESSION ================= */

  const session = useGameSession({
    flow: {
      gameDefinition,
      progress,
    },

    logic: {
      datasets: {
        players,
        clubs,
        competitions,
        nationalTeams,
        coaches,
        scopeId: datasetScopeId,
        context,
      },

      content,

      mode: modeConfig,

      gameDefinition,

      scope,

      persistence: {
        groupKey,
        scopeId: datasetScopeId,
        upsertGameProgress,
      },
    },

    restore: {
      enabled: true,
      progress,
      groupKey,
      isReady,
      modesHydrated,
    },
  });

  const { bootstrapping, flow, game, endResult, endState, logicError } =
    session;

  /* ================= ENGINE ================= */

  const Engine = useMemo(() => {
    return loadGameEngine(gameDefinition.engine);
  }, [gameDefinition.engine]);

  /* ================= RENDER ================= */

  if (logicError) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="text-center">
          <h2 className="text-lg font-semibold">Error cargando juego</h2>

          <p className="mt-2 text-muted-foreground">
            No se pudo cargar la lógica {gameDefinition.logic}.
          </p>
        </div>
      </div>
    );
  }

  if (!contentHydrated) {
    return <LoadingScreen message="Cargando..." />;
  }

  if (!isReady || !hydrated) {
    return <LoadingScreen message="Cargando..." />;
  }

  if (bootstrapping) {
    return <LoadingScreen message="Restaurando partida..." />;
  }

  if (flow.screen === "loading") {
    return <LoadingScreen message="Cargando..." />;
  }

  /* ================= START ================= */

  if (flow.screen === "start" && game.phase !== "playing") {
    return (
      <StartScreen
        gameDefinition={gameDefinition}
        selectedMode={selectedMode}
        isModeLocked={isModeLocked}
        setMode={setMode}
        onStart={() => game.start(modeConfig)}
        canPlayToday={flow.canPlayToday}
      />
    );
  }

  /* ================= PLAYING ================= */

  if (flow.screen === "playing") {
    if (!game.state) {
      return <LoadingScreen message="Iniciando juego..." />;
    }

    /*
     * IMPORTANTE:
     *
     * En global NO pasamos players/coaches como cache.
     *
     * Los datasets siguen existiendo para la lógica del juego,
     * pero el autocomplete global no los utiliza.
     */
    const autocompletePlayers = useGlobalSearch ? [] : players || [];

    const autocompleteCoaches = useGlobalSearch ? [] : coaches || [];

    return (
      <Engine.Playing
        game={game}
        gameDefinition={gameDefinition}
        cachedPlayers={autocompletePlayers}
        cachedCoaches={autocompleteCoaches}
        cachedClubs={clubs || []}
        cachedCompetitions={competitions || []}
        cachedNationalTeams={nationalTeams || []}
        /*
         * SEARCH
         *
         * club:
         *   cache local
         *
         * global:
         *   Worker/API
         */
        useGlobalSearch={useGlobalSearch}
        fetchPlayers={useGlobalSearch ? fetchGlobalPlayers : undefined}
        fetchCoaches={useGlobalSearch ? fetchGlobalCoaches : undefined}
        context={context}
      />
    );
  }

  /* ================= END ================= */

  if (flow.screen === "end") {
    return (
      <Engine.End
        result={endResult?.win ?? progress?.win}
        state={endState ?? progress?.gameData}
        homeUrl={homeUrl}
        context={context}
        gameType={gameDefinition.gameType}
      />
    );
  }

  return <LoadingScreen />;
}

/* =========================================================
   MAIN CONTAINER
========================================================= */

export default function GameContainer(props) {
  const { gameDefinition, homeUrl } = props;

  const [mounted, setMounted] = useState(false);

  const [localDayKey, setLocalDayKey] = useState(null);

  /* =======================================================
     CLIENT MOUNT
  ======================================================= */

  useEffect(() => {
    setMounted(true);
    setLocalDayKey(getLocalDayKey());
  }, []);

  /* =======================================================
     HYDRATION GUARD
  ======================================================= */

  if (!mounted || !localDayKey) {
    return <LoadingScreen message="Cargando..." />;
  }

  /* =======================================================
     FIXED / EVENT
  ======================================================= */

  const isRotating = gameDefinition?.source === "rotating";

  if (!isRotating) {
    return <GameRuntime {...props} />;
  }

  /* =======================================================
     ROTATING
  ======================================================= */

  const rotatingResult = resolveRotatingGame(
    gameDefinition.rotationConfig,
    localDayKey,
  );

  if (!rotatingResult) {
    return (
      <div className="flex min-h-full items-center justify-center p-6">
        <div className="text-center">
          <h1 className="text-xl font-bold">Juego no disponible</h1>

          <p className="mt-2 text-sm text-muted-foreground">
            No hay un juego rotativo disponible para este día.
          </p>

          {homeUrl ? (
            <a
              href={homeUrl}
              className="mt-6 inline-flex rounded-xl bg-white px-5 py-3 text-sm font-semibold text-black"
            >
              Volver
            </a>
          ) : null}
        </div>
      </div>
    );
  }

  const todayGame = rotatingResult.currentGame;

  const isAvailableToday = gameDefinition.gameType === todayGame?.gameType;

  if (!isAvailableToday) {
    return (
      <LockedRotatingGame
        gameDefinition={gameDefinition}
        todayGame={todayGame}
        homeUrl={homeUrl}
      />
    );
  }

  return <GameRuntime {...props} />;
}

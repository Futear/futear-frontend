"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { useRouter } from "next/navigation";

import { useGameModes } from "@/hooks/core/useGameModes";
import { loadGameEngine } from "@/lib/loadGameEngine";

import { useGameContentStore } from "@/stores/gameContentStore";
import { useGameProgressStore } from "@/stores/gameProgressStore";

import LoadingScreen from "@/components/screens/LoadingScreen";
import StartScreen from "@/components/screens/StartScreen";

import { useLocalDayKey } from "@/lib/date/useLocalDayKey";

import { useGameSession } from "@/hooks/core/useGameSession";
import { useGameResources } from "@/hooks/core/useGameResources";
import { useGameContents } from "@/hooks/core/useGameContents";

import { resolveRotatingGame } from "@/lib/rotation/resolveRotatingGame";
import { buildGameUrl } from "@/lib/gameUrl";

import {
  fetchGlobalPlayers,
  fetchGlobalCoaches,
} from "@/lib/fetchSearchGlobal";

/* =========================================================
   DAY CHANGE BANNER (partida iniciada antes de medianoche)
   =========================================================
   Aparece SOLO cuando la partida activa arranco en el dia
   anterior (sessionDayKey distinto del dia actual). No corta
   la partida en curso: ofrece una transicion controlada al
   nuevo desafio.
========================================================= */

function DayChangeBanner({ onSwitchToNewGame }) {
  return (
    <div className="fixed left-1/2 top-16 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 rounded-xl border border-white/10 bg-black/80 px-4 py-3 shadow-xl backdrop-blur">
      <p className="text-sm font-medium">
        Hay un nuevo desafio disponible.
      </p>

      <p className="mt-1 text-xs text-muted-foreground">
        Podes terminar la partida actual sin perderla.
      </p>

      <button
        type="button"
        onClick={onSwitchToNewGame}
        className="mt-2 w-full rounded-lg bg-white px-3 py-2 text-sm font-semibold text-black transition-opacity hover:opacity-90"
      >
        Jugar el nuevo desafio
      </button>
    </div>
  );
}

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
  const {
    gameDefinition,
    allScopeGames,
    groupKey,
    scope,
    context,
    homeUrl,

    /*
     * Opcional: transicion al desafio nuevo cuando el juego de
     * hoy CAMBIO (rotativos con otra URL). Si no viene, la
     * transicion es local (abandon, mismo juego).
     */
    onSwitchToNewChallenge,

    onSessionActiveChange,
  } = props;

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

  /* Reintento MANUAL (tokens consumidos como dependencias):
     datasets descargados + lecturas globales IndexedDB. Cada
     pipeline re-ejecuta solo lo que fallo (los hooks ya
     exitosos no repiten su lectura). */
  const [datasetsRetryToken, setDatasetsRetryToken] = useState(0);

  const [globalReadsRetryToken, setGlobalReadsRetryToken] = useState(0);

  const [datasetsRetrying, setDatasetsRetrying] = useState(false);

  /* Reintento MANUAL de contenidos diarios (misma convencion
     que datasets: token + bandera visual; el hook decide si
     corre una peticion real, bypassando el retryAt de 1 h). */
  const [contentRetryToken, setContentRetryToken] = useState(0);

  const [contentRetrying, setContentRetrying] = useState(false);

  const {
    ready: datasetsReady,
    datasetsLoading,
    datasetsFailed,
    globalReadsPending,
    globalReadsFailed,
    globalReadsUnavailable,
    players,
    coaches,
    clubs,
    competitions,
    nationalTeams,
  } = useGameResources({
    gameDefinition,
    context,
    datasetScopeId,
    datasetRetryToken: datasetsRetryToken,
    globalReadsRetryToken,
  });

  const retryDatasets = useCallback(() => {
    setDatasetsRetrying(true);
    setDatasetsRetryToken((t) => t + 1);
    setGlobalReadsRetryToken((t) => t + 1);
  }, []);

  /* Fin de la espera visual del reintento manual: cuando TODOS
     los pipelines reintentados terminen (datasetsLoading y
     globalReadsPending caen). Hooks deshabilitados (club/
     competition, juegos sin players/coaches) no sostienen la
     pantalla: globalReadsPending es false para ellos. */
  useEffect(() => {
    if (!datasetsLoading && !globalReadsPending) {
      setDatasetsRetrying(false);
    }
  }, [datasetsLoading, globalReadsPending]);

  /* ================= PROGRESS ================= */

  /*
   * El progreso se suscribe ANTES del contenido para poder
   * congelarlo durante una partida activa (cambio de dia a
   * mitad de partida no debe reemplazar el contenido).
   */

  const contentHydrated = useGameContentStore((s) => s.hydrated);

  const hydrated = useGameProgressStore((s) => s.hydrated);

  const upsertGameProgress = useGameProgressStore((s) => s.upsertGameProgress);

  const progress = useGameProgressStore((s) => s.progress[groupKey]);

  console.log("CURRENT PROGRESS", progress);

  const isPlayingActive = progress?.status === "playing";

  /*
   * DAYKEY DE LA PARTIDA (afuera de la sesion):
   *
   * useGameContents lo necesita ANTES de crear la sesion con
   * useGameSession (orden de hooks), para congelar contenido.
   */
  const [sessionDayKey, setSessionDayKey] = useState(null);

  /*
   * IMPORTANTE (preserve de contenido):
   *
   * preserve aplica SOLO si existe una sesion viva en este
   * mount (sessionDayKey fijado por start()/restore). Un
   * registro stale "playing" del dia anterior (usuario cerro
   * la pestaña sin terminar) NO restauro sesion: preserve
   * queda false y el contenido del dia nuevo puede pedirse.
   */
  const isSessionLive = Boolean(sessionDayKey);

  /* ================= CONTENT ================= */

  const {
    ready: contentReady,
    content,
    contentLoading,
    contentFailed,
  } = useGameContents({
    gameDefinition,
    context,
    scope,
    games: allScopeGames,

    /*
     * IMPORTANTE (partidas a traves de medianoche):
     *
     * Si la partida arranco antes de las 00:00 locales y sigue
     * activa, NO re-fetcheamos y NO reemplazamos el contenido:
     * la partida conserva su dayKey y su contenido original.
     */
    preserve: isPlayingActive && isSessionLive,

    retryToken: contentRetryToken,
  });

  /* -----------------------------------------------------
     LIMITE DOCUMENTADO (caché del Worker, no corregir aqui):

     El reintento manual genera EXACTAMENTE la misma URL que el
     intento original (mismos params: context, day, games,
     scopeId, entityId). Si la respuesta anterior quedo cacheada
     en el Content Worker / Cloudflare, el reintento puede
     recibir OTRA VEZ la misma respuesta cacheada (p. ej. un 200
     con batch parcial) hasta que expire el TTL de la entrada.

     El frontend ya se defiende del contenido: un 200 con un
     juego generated obligatorio ausente se rechaza con code
     "incomplete" (fetchDailyContents) y vuelve a mostrar la
     pantalla de error. Pero NO forzamos cache-busting ni
     modificamos el Worker/Cloudflare en esta etapa: la
     correccion propia (TTL corto / cache key con intento /
     no-cache para 200 parciales) pertenece a la capa de cache.
  ------------------------------------------------------- */

  const retryContent = useCallback(() => {
    setContentRetrying(true);
    setContentRetryToken((token) => token + 1);
  }, []);

  /* Fin de la espera visual del reintento manual de contenido:
     cuando la peticion (nueva o ya enviada) termine. */
  useEffect(() => {
    if (!contentLoading) {
      setContentRetrying(false);
    }
  }, [contentLoading]);

  const localDayKey = useLocalDayKey();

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

    sessionDayKey,

    onSessionDayChange: setSessionDayKey,

    onSessionActiveChange,
  });

  const { bootstrapping, flow, game, endResult, endState, logicError, abandon } =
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

  /* ================= DATASETS + LECTURAS GLOBALES: FALLA VISIBLE
     Solo cuando las corridas TERMINARON (datasetsLoading=false y
     globalReadsPending=false) y aún hay un error REAL:
       - datasetsFailed:      pipeline Worker/datasets descargados
       - globalReadsFailed:   reconstruccion IndexedDB
     Ambos son errores de pipelines SEPARADOS; nunca se deduce
     uno desde !ready. Wordle/connections/etc. (sin datasets
     declarados en context global) nunca entran aqui. */

  const resourcesFailedNow =
    (datasetsFailed || globalReadsFailed) &&
    !datasetsLoading &&
    !globalReadsPending;

  if (!datasetsRetrying && resourcesFailedNow) {
    /*
     * IndexedDB no utilizable (guard envenenado o soporte
     * ausente): reintentar NO puede tener exito. No mostramos
     * un botón Reintentar que nunca funcionaría: la unica
     * via es recargar (progreso y partidas persisten en
     * localStorage).
     */
    if (globalReadsUnavailable) {
      return (
        <div className="flex items-center justify-center p-8">
          <div className="text-center">
            <h2 className="text-lg font-semibold">
              Los datos locales no están disponibles
            </h2>

            <p className="mt-2 text-muted-foreground">
              Recargá la página para reintentar la carga.
            </p>

            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 inline-flex items-center justify-center rounded-xl bg-white px-5 py-3 text-sm font-semibold text-black transition-opacity hover:opacity-90"
            >
              Recargar página
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="flex items-center justify-center p-8">
        <div className="text-center">
          <h2 className="text-lg font-semibold">
            No se pudieron cargar los datos del juego
          </h2>

          <p className="mt-2 text-muted-foreground">
            Verificá tu conexión e intentá nuevamente.
          </p>

          <button
            type="button"
            onClick={retryDatasets}
            className="mt-6 inline-flex items-center justify-center rounded-xl bg-white px-5 py-3 text-sm font-semibold text-black transition-opacity hover:opacity-90"
          >
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  if (datasetsRetrying) {
    return <LoadingScreen message="Reintentando..." />;
  }

  /* ================= CONTENIDO DIARIO: FALLA VISIBLE
     misma pantalla que datasets: el error del lote del dia
     (por instancia del hook: errorScopes del scope con dia
     vigente) JAMAS queda en "Cargando..." indefinido. Solo
     si falta contenido servible del juego actual: contenido
     valido ya guardado NUNCA se reemplaza por el error. */

  if (contentFailed && !contentReady && !contentRetrying) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="text-center">
          <h2 className="text-lg font-semibold">
            No se pudieron cargar los contenidos del juego
          </h2>

          <p className="mt-2 text-muted-foreground">
            Verificá tu conexión e intentá nuevamente.
          </p>

          <button
            type="button"
            onClick={retryContent}
            className="mt-6 inline-flex items-center justify-center rounded-xl bg-white px-5 py-3 text-sm font-semibold text-black transition-opacity hover:opacity-90"
          >
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  if (contentRetrying) {
    return <LoadingScreen message="Reintentando..." />;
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

    const dayChangedMidGame =
      Boolean(sessionDayKey) && sessionDayKey !== localDayKey;

    return (
      <>
        {dayChangedMidGame ? (
          <DayChangeBanner
            onSwitchToNewGame={() => {
              /*
               * - Rotativo cuyo pool ya paso a otro juego ->
               *     navegar a la URL del juego de hoy (nueva
               *     pagina, estado limpio, sin mezcla de dias).
               * - Juego fijo/disponible -> transicion local:
               *     limpiar la sesion y pedir contenido nuevo.
               */
              if (onSwitchToNewChallenge) {
                onSwitchToNewChallenge();

                return;
              }

              abandon();
            }}
          />
        ) : null}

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
      </>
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
  const { gameDefinition, homeUrl, context } = props;

  const [mounted, setMounted] = useState(false);

  /*
   * Hold de SESION (no persiste tras navegar):
   *
   * Se marca DESDE el inicio o restauracion de la partida (el
   * hook de sesion avisa aca) y permanece vigente tambien
   * durante la EndScreen: el candado NO reemplaza el resultado
   * de una partida que cruzo la medianoche. NO depende de
   * useEffects del hijo ejecutandose a tiempo: el estado vive
   * en el contenedor desde el arranque de la sesion.
   *
   * - Nueva visita (sin start/restore en el mount): false ->
   *   progreso stale "playing" del dia anterior NO desbloquea
   *   la ruta: corresponde el candado.
   */
  const [sessionActive, setSessionActive] = useState(false);

  const router = useRouter();

  /*
   * Dia local REAL del usuario, sincronizado por el watcher
   * compartido (useLocalDayKey): al cambiar la medianoche local
   * este componente se re-renderiza y re-resuelve el juego del
   * dia sin recargar la pagina.
   */
  const watchedDayKey = useLocalDayKey();

  /* =======================================================
     HOLD DE SESION (ver comentario en sessionActive)
  ======================================================= */

  const isMatchActive = sessionActive;

  useEffect(() => {
    setMounted(true);
  }, []);

  /* =======================================================
     HYDRATION GUARD
  ======================================================= */

  if (!mounted || !watchedDayKey) {
    return <LoadingScreen message="Cargando..." />;
  }

  const localDayKey = watchedDayKey;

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

  /*
   * IMPORTANTE (partidas a traves de medianoche):
   *
   * Si este juego del pool dejo de ser el de hoy, NO lo
   * cortamos con el candado mientras haya una SESION REAL en
   * este mount (sessionActive desde start()/restore):
   *
   *  - partida activa cruzando medianoche, o
   *  - partida terminada DESPUES de la medianoche con su
   *    EndScreen visible.
   *
   * El progreso persistido status "playing" SIN sesion en este
   * mount NO desbloquea la ruta: candado (ver punto 3).
   */
  if (!isAvailableToday && !isMatchActive) {
    return (
      <LockedRotatingGame
        gameDefinition={gameDefinition}
        todayGame={todayGame}
        homeUrl={homeUrl}
      />
    );
  }

  /*
   * URL del juego que toca HOY: para el banner "Jugar el nuevo
   * desafio" cuando el pool ya roto a otro juego (cross-day).
   */
  const todayGameUrl = todayGame
    ? buildGameUrl({
        context,
        homeUrl,
        gameType: todayGame.gameType,
      })
    : null;

  const switchToNewChallenge =
    !isAvailableToday && todayGameUrl
      ? () => {
          /*
           * El juego del nuevo dayKey tiene OTRA URL: navegar a
           * su pagina (estado de sesion limpio, sin mezclar
           * progreso de dos fechas). La pagina nueva montara
           * GameContainer desde cero.
           */
          router.push(todayGameUrl);
        }
      : undefined;

  return (
    <GameRuntime
      {...props}
      onSwitchToNewChallenge={switchToNewChallenge}

      /*
       * El contenedor sostiene el hold de sesion propia: start()
       * y la restauracion valida marcan sesionActive=true, el
       * abandono (banner) la baja a false.
       */
      onSessionActiveChange={setSessionActive}
    />
  );
}

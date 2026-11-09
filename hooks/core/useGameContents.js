"use client";

import { useEffect, useMemo, useRef } from "react";
import { useGameContentStore } from "@/stores/gameContentStore";
import { gameUsesContent } from "@/lib/gameContent";
import { resolveRotatingGame } from "@/lib/rotation/resolveRotatingGame";
import { useLocalDayKey } from "@/lib/date/useLocalDayKey";
import { runDailyContentsLoad } from "@/lib/game-content/dailyContentsLoadCycle";
import {
  createDailyContentsRequestGate,
  findMissingGeneratedGames,
  isDailyContentRetryAtBlocking,
  isForeignDayFetchInFlight,
} from "@/lib/game-content/dailyContentsGate";

const CONTENT_WORKER_URL =
  "https://content-cache-worker.lucadev-arg.workers.dev";


/*
 * Resolucion de contenido:
 *
 * - Sin preserve: version del scope === dia local actual.
 * - Con preserve (partida activa): se devuelve el contenido
 *   guardado del dia en que arranco la partida, aunque su
 *   version sea de ayer (NUNCA contenido mezclado).
 * - preserve SIN contenido disponible: null (normal: la
 *   partida solo puede estar activa si ya tenia contenido).
 */
function resolveContent(version, data, gameType, { localDay, preserve }) {
  if (!version) {
    return null;
  }

  const normalizedVersion = typeof version === "string"
    ? version.slice(0, 10)
    : null;

  if (normalizedVersion === localDay) {
    return data?.[gameType] ?? null;
  }

  if (preserve) {
    /* Partida activa cruzando medianoche: contenido original. */
    return data?.[gameType] ?? null;
  }

  return null;
}

export function useGameContents({
  gameDefinition,
  context,
  scope,
  games,
  preserve = false,

  /*
   * Reintento MANUAL (debeReintentar presionado): incrementa
   * cada click. Un token nuevo BYPASEA el retryAt anterior
   * (1 h) del mismo dia y ejecuta una peticion real nueva.
   */
  retryToken = 0,
}) {
  const loadingRef = useRef(false);

  /* Gate de secuencia: una respuesta tardia de un intento
     obsoleto (reintento nuevo, cambio de dia o desmontaje)
     ya no es "actual" y NO se aplica al store. */
  const requestGateRef = useRef(null);

  if (requestGateRef.current === null) {
    requestGateRef.current = createDailyContentsRequestGate();
  }

  /* Dia del fetch EN VUELO de esta instancia: el guard de
     carga lo usa para distinguir "esperar" (mismo dia, sin
     duplicados) de "fetch de otro dia en vuelo" (cambio de
     localDay a mitad de peticion: no debe omitir el fetch
     del dia nuevo). */
  const inFlightDayRef = useRef(null);

  /* Cancelacion SOLO por desmontaje: el flip de isLoading
     provocado por la propia peticion re-ejecuta el efecto y
     NO es una cancelacion del intento activo (fix ciclo 1). */
  const mountedRef = useRef(true);

  /* Ultimo token visto: su cambio marca el reintento manual
     vigente (patron retryToken de useGameDatasets). */
  const lastRetryTokenRef = useRef(retryToken);

  /* =========================================================
     STORE
  ========================================================= */

  const hydrated = useGameContentStore((s) => s.hydrated);

  const setLoadingScope = useGameContentStore((s) => s.setLoadingScope);

  const setScopeContents = useGameContentStore((s) => s.setScopeContents);

  const setErrorScope = useGameContentStore((s) => s.setErrorScope);

  const clearErrorScope = useGameContentStore((s) => s.clearErrorScope);


  /* =========================================================
     CONTENT CONFIG
  ========================================================= */

  const usesContent = gameUsesContent(gameDefinition, context);

  /* =========================================================
     SCOPE
  ========================================================= */

  const scopeKey = context === "global" ? "global" : `${context}:${scope?._id}`;

  const contentScopeId = context === "global" ? null : scope?._id;

  const entityId = context === "global" ? null : scope?.entityId;

  /* =========================================================
     LOCAL DAY
  ========================================================= */

  /*
   * Dia local del usuario sincronizado por el watcher compartido:
   * al cambiar la medianoche local este hook re-evalua el cache
   * del dia y, si corresponde, trae el contenido nuevo.
   */
  const localDay = useLocalDayKey();

  /* =========================================================
     STORE CONTENTS
  ========================================================= */

  const scopeContents = useGameContentStore(
    (s) => s.contentsByScope?.[scopeKey],
  );

  const scopeVersion = scopeContents?.version ?? null;

  const isLoading = useGameContentStore((s) => s.loadingScopes?.[scopeKey]);

  const errorScope = useGameContentStore((s) => s.errorScopes?.[scopeKey]);

  /* =========================================================
     CONTENT GAMES
  ========================================================= */

  const contentGames = useMemo(() => {
    if (!usesContent) {
      return [];
    }

    return games
      .map((game) => {
        if (game.source !== "rotating") {
          return game;
        }

        const resolved = resolveRotatingGame(game.rotationConfig, localDay);

        return resolved?.currentGame || null;
      })
      .filter(Boolean)
      .filter((game) => gameUsesContent(game, context))
      .map((game) => ({
        gameType: game.gameType,
        source: game.content?.source || "manual",
      }));
  }, [games, context, usesContent, localDay]);

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
    };
  }, []);

  /* =========================================================
     LOAD CONTENTS
  ========================================================= */

  useEffect(() => {
    if (!hydrated) return;
    if (!usesContent) return;
    if (!contentGames.length) return;

    /* -------------------------------------------------------
       Already have today's contents
    ------------------------------------------------------- */

    const currentVersion = scopeVersion;

    /* Validez por COMPLETITUD: el batch del dia solo sirve si
       contiene TODOS los juegos generated obligatorios
       solicitados (los manuales pueden faltar legitimamente:
       sin documento admin para el dia). Un batch parcial
       guardado en localStorage con version=day NO congelara
       el LoadingScreen: cae al fetch y se recupera del
       backend, sin invalidar el resto del contenido ni tocar
       sesiones/progreso/partidas. */
    if (currentVersion === localDay) {
      const storedMissingGenerated = findMissingGeneratedGames(
        scopeContents?.data,
        contentGames,
      );

      if (storedMissingGenerated.length === 0) {
        return;
      }

      console.warn("[GameContent] Batch del dia parcial: recuperando", {
        scopeKey,
        missingGames: storedMissingGenerated,
      });
    }

    /* -------------------------------------------------------
       Already loading
    ------------------------------------------------------- */

    /* -------------------------------------------------------
       Partida activa: NO re-solicitar contenido a medianoche.

       Si la partida arranco antes de las 00:00 locales y sigue
       en curso, no reemplazamos su contenido original. El
       contenido del dia nuevo se pide apenas termina la partida.
    ------------------------------------------------------- */

    if (preserve && scopeVersion) {
      return;
    }

    /* Carga en curso del MISMO dia: esperar (sin peticiones
       duplicadas). Un fetch en vuelo de OTRO dia (el usuario
       cruzo medianoche durante la peticion) NO omite el fetch
       del dia nuevo: el gate de secuencia obsoleto aquel
       intento y la carga del dia vigente arranca ya. */
    if (
      (isLoading || loadingRef.current) &&
      !isForeignDayFetchInFlight({
        isLoading,
        loadingInFlight: loadingRef.current,
        inFlightDay: inFlightDayRef.current,
        localDay,
      })
    ) {
      return;
    }

    /* -------------------------------------------------------
       Retry protection
       ---------------------------------------------------------

       El retryAt (1 h) solo se aplica a la carga AUTOMATICA.
       Un reintento manual (retryToken recien incrementado)
       ignora la espera: el usuario presiono Reintentar y
       espera una peticion real nueva.
    ------------------------------------------------------- */

    const manualRetry = lastRetryTokenRef.current !== retryToken;

    lastRetryTokenRef.current = retryToken;

    if (
      isDailyContentRetryAtBlocking({
        errorScope,
        localDay,
        now: Date.now(),
        manualRetry,
      })
    ) {
      return;
    }

    /* -------------------------------------------------------
       Fetch
    ------------------------------------------------------- */

    const requiredGeneratedGameTypes = contentGames
      .filter((game) => game.source === "generated")
      .map((game) => game.gameType);

    const params = new URLSearchParams({
      context,
      day: localDay,
      games: JSON.stringify(contentGames),
    });

    if (context !== "global" && contentScopeId) {
      params.append("scopeId", String(contentScopeId));
    }

    if (context !== "global" && entityId) {
      params.append("entityId", String(entityId));
    }

    /* Ciclo de la peticion (transporte + estado de la
       peticion). El policy ya fijo el dia localDay.
       - Sin cancelacion por cleanup del efecto: el flip de
         isLoading del propio loading NO invalida la respuesta
         activa (antes: 1er fetch descartado + fetch duplicado;
         la obsolescencia la resuelve el gate).
       - El intento superseded por el fetch del dia nuevo no
         libera el estado de carga que pertenece al vigente
         (fix ciclo 2).
    */
    runDailyContentsLoad({
      gate: requestGateRef.current,
      loadingRef,
      inFlightDayRef,
      localDay,
      scopeKey,
      url: `${CONTENT_WORKER_URL}/api/game-contents/batch?${params.toString()}`,
      requiredGeneratedGameTypes,
      setLoadingScope,
      setScopeContents,
      clearErrorScope,
      setErrorScope,
      isMounted: () => mountedRef.current,
    });

    return undefined;
  }, [
    hydrated,
    usesContent,
    contentGames,
    context,
    contentScopeId,
    entityId,
    scopeKey,
    localDay,
    preserve,
    scopeVersion,
    scopeContents?.data,
    isLoading,
    errorScope,
    setLoadingScope,
    setScopeContents,
    setErrorScope,
    clearErrorScope,
    retryToken,
  ]);

  /* =========================================================
     CURRENT GAME CONTENT

     No usar useMemo aquí: necesitamos leer los contenidos
     actualizados después de que Zustand reciba la respuesta.
  ========================================================= */

  /*
   * Contenido del juego:
   *  - dia vigente: version del store === dayKey local actual.
   *  - partida activa cruzando medianoche (preserve): se
   *    retorna el contenido original aun si su version es del
   *    dia de arranque de la partida (no se mezclan dias).
   */
  const content = resolveContent(
    scopeVersion,
    scopeContents?.data,
    gameDefinition.gameType,
    { localDay, preserve },
  );

  /* =========================================================
     READY
  ========================================================= */

  const ready = !usesContent || !!content;

  /* Estados del lote (por scope, no por juego):
     - contentLoading: hay una peticion en curso (esta u otra
       instancia del mismo scope).
     - contentFailed: la ultima carga del scope fallo (el
       error vigente es del dia actual y no hay version del
       dia servible). El contenedor decide la UI combinando
       con ready. */
  const contentLoading = Boolean(isLoading);

  const hasValidDayContents = scopeVersion === localDay;

  /* Un batch parcial del dia JAMAS es "sin error": su
     contenido servible se conserva, pero si la recuperacion
     del backend fallo, el error es visible (Reintentar) en
     lugar de un LoadingScreen indefinido. */
  const missingGeneratedNow = useMemo(
    () => findMissingGeneratedGames(scopeContents?.data, contentGames),
    [scopeContents?.data, contentGames],
  );

  const batchIncompleteForDay =
    hasValidDayContents && missingGeneratedNow.length > 0;

  const contentFailed =
    Boolean(errorScope) &&
    errorScope.day === localDay &&
    (!hasValidDayContents || batchIncompleteForDay);

  return {
    ready,
    content,
    contentLoading,
    contentFailed,
  };
}

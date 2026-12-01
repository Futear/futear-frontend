"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useGameContentStore } from "@/stores/gameContentStore";
import { gameUsesContent } from "@/lib/gameContent";
import { resolveRotatingGame } from "@/lib/rotation/resolveRotatingGame";
import { useLocalDayKey } from "@/lib/date/useLocalDayKey";
import { runDailyContentsLoad } from "@/lib/game-content/dailyContentsLoadCycle";
import { getGameFeaturesVersion } from "@/lib/gameFeatures";
import {
  createDailyContentsRequestGate,
  findMissingGeneratedGames,
  isDailyContentRetryAtBlocking,
  isDailyContentsRecoveryExhausted,
  isForeignDayFetchInFlight,
  isSameDailyContentsError,
  scheduleDailyContentsRecovery,
} from "@/lib/game-content/dailyContentsGate";
import {
  CONTENT_BATCH_URL_PREFIX,
  CONTENT_BATCH_VIA_PROXY,
  CONTENT_BATCH_PROXY_TIMEOUT_MS,
} from "@/lib/workerUrls";

/* Version de features vigente (config/gameFeatures.json):
   viaja como fv en la URL del batch y se persiste en el store
   junto al contenido para no servir contenido generado con
   otra configuracion (ach0 <-> ach1). */
const GAME_FEATURES_VERSION = getGameFeaturesVersion();

/*
 * Resolucion de contenido:
 *
 * - Sin preserve: version del scope === dia local actual Y
 *   version de features === vigente (un batch del dia con
 *   features incompatibles NO se entrega: se esta
 *   refetcheando con fv actualizado).
 * - Con preserve (partida activa): se devuelve el contenido
 *   guardado del dia en que arranco la partida, aunque su
 *   version sea de ayer o su features sea de otra configuracion
 *   (NUNCA contenido mezclado, la partida conserva lo suyo).
 * - preserve SIN contenido disponible: null (normal: la
 *   partida solo puede estar activa si ya tenia contenido).
 */
function resolveContent(
  version,
  data,
  gameType,
  { localDay, preserve, featuresMatch },
) {
  if (!version) {
    return null;
  }

  const normalizedVersion = typeof version === "string"
    ? version.slice(0, 10)
    : null;

  if (normalizedVersion === localDay) {
    if (!featuresMatch && !preserve) {
      /* Contenido del dia con otra version de features: no se
         sirve mientras el fetch con fv vigente lo reemplaza. */
      return null;
    }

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

  /* Tick de recuperacion automatica: al vencer retryAt se
     incrementa UNA vez para re-evaluar el efecto de carga (que
     vuelve a pasar por el gate ya liberado). */
  const [retryTick, setRetryTick] = useState(0);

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

  /* Version de features con la que llego el contenido
     guardado. Entradas antiguas (sin el campo) quedan en
     null: incompatibles -> se refetchean una vez. */
  const featuresMatch =
    (scopeContents?.features ?? null) === GAME_FEATURES_VERSION;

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
    if (currentVersion === localDay && featuresMatch) {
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
    /* Lectura FRESCA del store (no el valor del render): si
       otra instancia del mismo scope arranco la carga en este
       mismo commit, el valor renderizado puede estar atrasado y
       el pedido se duplicaria. */
    const loadingNow =
      useGameContentStore.getState().loadingScopes?.[scopeKey] ?? false;

    if (
      (loadingNow || loadingRef.current) &&
      !isForeignDayFetchInFlight({
        isLoading: loadingNow,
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

    /* Version de features: distingue la URL en las caches
       HTTP (edge/CDN, s-maxage 1800 por URL) al flippear
       config/gameFeatures.json. */
    params.append("fv", GAME_FEATURES_VERSION);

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
      url: `${CONTENT_BATCH_URL_PREFIX}?${params.toString()}`,
      timeoutMs: CONTENT_BATCH_VIA_PROXY
        ? CONTENT_BATCH_PROXY_TIMEOUT_MS
        : undefined,
      requiredGeneratedGameTypes,
      features: GAME_FEATURES_VERSION,
      setLoadingScope,
      setScopeContents,
      clearErrorScope,
      setErrorScope,
      isMounted: () => mountedRef.current,
      /* Episodio 429: el reintento manual lo reinicia; un ciclo
         automatico suma la recuperacion que acaba de hacer. */
      resetEpisode: manualRetry,
      getPrevErrorScope: () =>
        useGameContentStore.getState().errorScopes?.[scopeKey] ?? null,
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
    featuresMatch,
    scopeContents?.data,
    isLoading,
    errorScope,
    setLoadingScope,
    setScopeContents,
    setErrorScope,
    clearErrorScope,
    retryToken,
    retryTick,
  ]);

  /* =========================================================
     RECUPERACION AUTOMATICA AL VENCER retryAt (SOLO 429)
     =========================================================

     Un UNICO timer por instancia/scope, programado por
     scheduleDailyContentsRecovery (politica de 429 y tope de
     recuperaciones en el gate). Al disparar solo destraba la
     carga (retryTick): no crea peticiones por si mismo y los
     guards de carga en vuelo siguen evitando duplicados.
     - error distinto o episodio agotado -> no se programa nada.
     - el reloj salto y aun no vence -> vuelve a programar sin
       emitir pedidos.
     Se limpia al desmontar y al cambiar de dia/scope/error. */
  useEffect(() => {
    if (!hydrated || !usesContent) return undefined;

    const expectedRetryAt = errorScope?.retryAt;

    const cancelTimer = scheduleDailyContentsRecovery({
      errorScope,
      localDay,
      now: Date.now(),
      onFire: () => {
        if (!mountedRef.current) return;

        const state = useGameContentStore.getState();

        /* Otra peticion del scope sigue en vuelo: no duplicar. */
        if (state.loadingScopes?.[scopeKey]) return;

        const current = state.errorScopes?.[scopeKey];

        /* El error cambio (exito, reintento manual, dia nuevo):
           este timer ya no corresponde: el efecto nuevo programa
           el suyo (si corresponde). */
        if (
          !isSameDailyContentsError({
            errorScope: current,
            expectedRetryAt,
            localDay,
          })
        ) {
          return;
        }

        /* Episodio 429 agotado: recuperacion SOLO manual. */
        if (isDailyContentsRecoveryExhausted(current)) return;

        setRetryTick((tick) => tick + 1);
      },
    });

    return cancelTimer || undefined;
  }, [hydrated, usesContent, scopeKey, localDay, errorScope, retryTick]);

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
    { localDay, preserve, featuresMatch },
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

  /* Batch del dia solo es servible si su version de features
     es la vigente: con otra, el contenido incompatible no
     cuenta como valido (evita Loading eterno si el refetch
     falla: contentFailed se activa y muestra Reintentar). */
  const hasValidDayContents =
    scopeVersion === localDay && featuresMatch;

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

// lib/game-content/dailyContentsLoadCycle.js
//
// Ciclo REAL de una peticion de contenidos diarios,
// extraido del hook para poder probar el ciclo completo
// (peticiones superpuestas, obsolescencia, desmontaje,
// reintentos automaticos) sin entorno React. El POLICY
// (cuando se dispara un fetch, con que dia y que juegos)
// queda en el hook; este modulo es solo transporte + estado
// de la peticion.
//
// Contrato compartido con el hook:
//   - gate: { start(), isCurrent(id) } (secuencia de ciclos)
//   - loadingRef / inFlightDayRef: refs compartidas con los
//     guards del hook
//   - isMounted: cancelacion SOLO por desmontaje.
//
// Invariantes de esta revision:
//   1. La cancelacion de una respuesta NO depende del cleanup
//      del effect: el flip de isLoading provocado por la
//      propia peticion re-ejecuta el efecto y su cleanup,
//      pero la peticion ACTIVA sigue vigente (la respuesta
//      aplica). La obsolescencia entre reintentos/cambios de
//      dia la resuelve el gate de secuencia.
//   2. El finally SOLO libera el estado de carga que pertenece
//      a ESTE ciclo (gate.isCurrent): un ciclo superseded por
//      el fetch del dia nuevo no pisa el estado de la
//      peticion vigente ni puede provocar un fetch duplicado.
//   3. AUTO-RETRY ACOTADO: ante un error TRANSITORIO
//      (502/503/504, timeout del fetch, batch incomplete) el
//      MISMO ciclo reintenta hasta 2 veces (3 solicitudes en
//      total) con esperas cortas, SIEMPRE secuencial y con el
//      MISMO requestId del gate (un ciclo logico = una
//      generacion del gate). Mientras queden reintentos NO se
//      escribe errorScope (sin bloqueo de 1 h prematuro) y el
//      estado de carga se conserva. Al agotarse: errorScope +
//      retryAt (comportamiento previo: pantalla + Reintentar).
//      Cancelaciones (desmontaje, cambio de dia/scope,
//      supersede) abortan la espera y no disparan nuevas
//      peticiones ni escriben estados obsoletos.
//
// Inyectable en tests: fetchImpl, handlers del store, refs,
// delays de reintento y sleep.

import {
  DAILY_CONTENTS_RATE_LIMIT_DEFAULT_MS,
  fetchDailyContents,
} from "./fetchDailyContents";
import {
  DAILY_CONTENTS_RATE_LIMITED_CODE,
  isTransientDailyContentsError,
} from "./dailyContentsGate";

export const DAILY_CONTENTS_RETRY_AFTER_MS = 60 * 60 * 1000;

/* Vencimiento FIJO del bloqueo tras agotar los intentos:
   - 429: Retry-After acotado (default 60 s), NUNCA 1 h, y
     conteo de recuperaciones automaticas del episodio
     (autoRetries). El conteo se conserva entre escrituras del
     mismo episodio y se reinicia en: dia nuevo, scope nuevo,
     exito, o reintento manual explicito (resetEpisode).
   - resto: comportamiento previo (1 h), sin autoRetries.
   retryAt se calcula UNA sola vez, al escribir el error. */
export function resolveDailyContentsErrorRetry({
  error,
  now,
  localDay = null,
  prevErrorScope = null,
  resetEpisode = false,
}) {
  if (error?.status === 429) {
    const retryAfterMs = Number.isFinite(error.retryAfterMs)
      ? error.retryAfterMs
      : DAILY_CONTENTS_RATE_LIMIT_DEFAULT_MS;

    /* Episodio vigente: conservar y sumar 1 recuperacion ya
       hecha. Sin episodio previo (o tras reinicio): 0 = solo
       fallo inicial, quedan 2 recuperaciones automaticas. */
    const sameEpisode =
      !resetEpisode &&
      prevErrorScope?.day === localDay &&
      prevErrorScope?.code === DAILY_CONTENTS_RATE_LIMITED_CODE;

    const prevAutoRetries = Number(prevErrorScope?.autoRetries);

    const autoRetries = sameEpisode
      ? (Number.isFinite(prevAutoRetries) ? prevAutoRetries : 0) + 1
      : 0;

    return {
      code: DAILY_CONTENTS_RATE_LIMITED_CODE,
      retryAt: now + retryAfterMs,
      autoRetries,
    };
  }

  return {
    code: error?.code || "http",
    retryAt: now + DAILY_CONTENTS_RETRY_AFTER_MS,
  };
}

/* Esperas entre reintentos automaticos: 1er reintento tras
   1500 ms, 2do tras 2500 ms. */
export const DAILY_CONTENTS_RETRY_DELAYS_MS = [1500, 2500];

/* La espera se rebanada: sin timers largos pendientes y la
   cancelacion se detecta como maximo 100 ms despues de
   ocurrir (desmontaje, cambio de dia/scope, supersede). */
const RETRY_WAIT_SLICE_MS = 100;

const defaultSleep = (ms) =>
  new Promise((resolve) => setTimeout(resolve, ms));

async function waitBeforeRetry({ totalMs, isCancelled, sleepImpl }) {
  let remaining = totalMs;

  while (remaining > 0) {
    if (isCancelled()) {
      return false;
    }

    const slice = Math.min(remaining, RETRY_WAIT_SLICE_MS);

    await sleepImpl(slice);

    remaining -= slice;
  }

  return !isCancelled();
}

export async function runDailyContentsLoad({
  gate,
  loadingRef,
  inFlightDayRef,
  localDay,
  scopeKey,
  url,
  requiredGeneratedGameTypes = null,
  /* Version de features (ach0/ach1) con la que se piden los
     datos: se persiste junto al contenido para no servir
     contenido de otra configuracion. undefined = caller sin
     control de features (flujos previos: payload identico). */
  features = undefined,
  setLoadingScope,
  setScopeContents,
  clearErrorScope,
  setErrorScope,
  isMounted = () => true,
  fetchImpl = undefined,
  timeoutMs = undefined,
  retryDelaysMs = DAILY_CONTENTS_RETRY_DELAYS_MS,
  sleepImpl = defaultSleep,
  nowFn = Date.now,
  /* Episodio de errores 429: el reintento manual lo REINICIA
     (autoRetries vuelve a 0); los ciclos automaticos lo suman. */
  resetEpisode = false,
  /* Estado previo del scope, leido del store AL MOMENTO de
     escribir el error (nunca en el render). */
  getPrevErrorScope = null,
}) {
  loadingRef.current = true;
  inFlightDayRef.current = localDay;

  const requestId = gate.start();

  try {
    setLoadingScope(scopeKey, true);

    /* =====================================================
       CICLO DE INTENTOS (1 inicial + hasta 2 reintentos
       automaticos, SIEMPRE secuenciales y con el MISMO
       requestId: un ciclo logico del efecto = una generacion
       del gate).
    ====================================================== */

    let attempt = 0;
    let contents = null;
    let exhaustedError = null;

    while (true) {
      /* Cancelado u obsoleto (desmontaje, cambio de dia o
         scope, reintento manual posterior): NO seguir y NO
         tocar el store. */
      if (!isMounted() || !gate.isCurrent(requestId)) {
        return;
      }

      try {
        contents = await fetchDailyContents({
          url,
          day: localDay,
          requiredGeneratedGameTypes,
          ...(fetchImpl ? { fetchImpl } : {}),
          ...(timeoutMs ? { timeoutMs } : {}),
        });

        break;
      } catch (err) {
        console.error("[useGameContents]", err);

        if (!isMounted() || !gate.isCurrent(requestId)) {
          return;
        }

        const canAutoRetry =
          attempt < retryDelaysMs.length &&
          isTransientDailyContentsError(err);

        if (!canAutoRetry) {
          exhaustedError = err;

          break;
        }

        const delayMs = retryDelaysMs[attempt];

        console.warn("[GameContent] Reintento automatico", {
          scopeKey,
          attempt: attempt + 1,
          delayMs,
          code: err?.code,
          status: err?.status,
        });

        /* Espera corta rebanada: si el ciclo queda obsoleto o
           el componente se desmonta DURANTE la espera, se
           corta sin nueva peticion y sin estados obsoletos. */
        const completed = await waitBeforeRetry({
          totalMs: delayMs,
          isCancelled: () => !isMounted() || !gate.isCurrent(requestId),
          sleepImpl,
        });

        if (!completed) {
          return;
        }

        attempt += 1;
      }
    }

    /* Resultado del ciclo ya resuelto (exito o agotamiento):
       re-verificar vigencia antes de escribir. */
    if (!isMounted() || !gate.isCurrent(requestId)) {
      return;
    }

    if (contents) {
      setScopeContents(scopeKey, {
        version: contents.version,
        data: contents.data,
        ...(features !== undefined ? { features } : {}),
      });

      clearErrorScope(scopeKey);
    } else if (exhaustedError) {
      /* Error del dia con vencimiento FIJO: un 429 respeta
         Retry-After (acotado, code "rate_limited") en lugar de
         bloquear el scope 1 h; el resto conserva el 1 h.
         Pantalla de error + Reintentar manual (bypasea retryAt). */
      const retry = resolveDailyContentsErrorRetry({
        error: exhaustedError,
        now: nowFn(),
        localDay,
        prevErrorScope: getPrevErrorScope ? getPrevErrorScope() : null,
        resetEpisode,
      });

      setErrorScope(scopeKey, {
        day: localDay,
        code: retry.code,
        retryAt: retry.retryAt,
        ...(retry.autoRetries !== undefined
          ? { autoRetries: retry.autoRetries }
          : {}),
      });
    }
  } finally {
    /* Solo el ciclo VIGENTE es dueno del estado de carga
       compartido: un ciclo superseded no limpia refs ni loading
       del ciclo que sigue en vuelo. */
    if (gate.isCurrent(requestId)) {
      loadingRef.current = false;
      inFlightDayRef.current = null;
      setLoadingScope(scopeKey, false);
    }
  }
}

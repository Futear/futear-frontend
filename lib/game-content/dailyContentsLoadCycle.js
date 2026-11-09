// lib/game-content/dailyContentsLoadCycle.js
//
// Ciclo REAL de una peticion de contenidos diarios,
// extraido del hook para poder probar el ciclo completo
// (peticiones superpuestas, obsolescencia, desmontaje) sin
// entorno React. El POLICY (cuando se dispara un fetch, con
// que dia y que juegos) queda en el hook; este modulo es solo
// transporte + estado de la peticion.
//
// Contrato compartido con el hook:
//   - gate: { start(), isCurrent(id) } (secuencia de intentos)
//   - loadingRef / inFlightDayRef: refs compartidas con los
//     guards del hook
//   - isMounted: cancelacion SOLO por desmontaje.
//
// Invariantes de esta revision pre-commit:
//   1. La cancelacion de una respuesta NO depende del cleanup
//      del effect: el flip de isLoading provocado por la
//      propia peticion re-ejecuta el efecto y su cleanup,
//      pero la peticion ACTIVA sigue vigente (la respuesta
//      aplica). La obsolescencia entre reintentos/cambios de
//      dia la resuelve el gate de secuencia.
//   2. El finally SOLO libera el estado de carga que pertenece
//      a ESTE intento (gate.isCurrent): un intento superseded
//      por el fetch del dia nuevo no pisa el estado de la
//      peticion vigente ni puede provocar un tercer fetch duplicado.
//
// Inyectable en tests: fetchImpl, handlers del store y refs.

import { fetchDailyContents } from "./fetchDailyContents";

export const DAILY_CONTENTS_RETRY_AFTER_MS = 60 * 60 * 1000;

export async function runDailyContentsLoad({
  gate,
  loadingRef,
  inFlightDayRef,
  localDay,
  scopeKey,
  url,
  requiredGeneratedGameTypes = null,
  setLoadingScope,
  setScopeContents,
  clearErrorScope,
  setErrorScope,
  isMounted = () => true,
  fetchImpl = undefined,
}) {
  loadingRef.current = true;
  inFlightDayRef.current = localDay;

  const requestId = gate.start();

  try {
    setLoadingScope(scopeKey, true);

    const contents = await fetchDailyContents({
      url,
      day: localDay,
      requiredGeneratedGameTypes,
      ...(fetchImpl ? { fetchImpl } : {}),
    });

    /* Respuesta obsoleta: intento superseded (reintento
       posterior, cambio de dia) o componente desmontado ->
       NO aplica contenido al store. */
    if (!isMounted() || !gate.isCurrent(requestId)) {
      return;
    }

    setScopeContents(scopeKey, {
      version: contents.version,
      data: contents.data,
    });

    clearErrorScope(scopeKey);
  } catch (err) {
    console.error("[useGameContents]", err);

    if (!isMounted() || !gate.isCurrent(requestId)) {
      return;
    }

    setErrorScope(scopeKey, {
      day: localDay,
      retryAt: Date.now() + DAILY_CONTENTS_RETRY_AFTER_MS,
    });
  } finally {
    /* Solo el intento VIGENTE es dueno del estado de carga
       compartido: un intento superseded no limpia refs ni
       loading del intento que sigue en vuelo. */
    if (gate.isCurrent(requestId)) {
      loadingRef.current = false;
      inFlightDayRef.current = null;
      setLoadingScope(scopeKey, false);
    }
  }
}

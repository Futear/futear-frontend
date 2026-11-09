// lib/game-content/dailyContentsGate.js
//
// Logica PURA de la decision de carga/reintento de contenidos
// diarios y gate de secuencia entre reintentos. Extraidas del
// hook para poder probarlas sin entorno React (convencion del
// repo: helpers inyectables + validacion manual de hooks).
//
// isDailyContentRetryAtBlocking:
//   - retryAt vigente del mismo dia -> la carga automatica
//     espera (proteccion anti-spam del 1 h).
//   - manualRetry (reintento del usuario) -> NUNCA bloqueada
//     por el retryAt anterior: puede salir de inmediato.
//   - error de otro dia o retryAt vencido -> no bloquea.
//
// createDailyContentsRequestGate:
//   - secuencia por instancia del hook: cada intento toma un
//     id; una respuesta tardia de un intento supersedado
//     (reintento posterior, cambio de dia, desmontaje) ya no
//     es "actual" y NO se aplica al store.

export function isDailyContentRetryAtBlocking({
  errorScope,
  localDay,
  now,
  manualRetry = false,
}) {
  if (manualRetry) {
    return false;
  }

  if (!errorScope || errorScope.day !== localDay) {
    return false;
  }

  return Boolean(errorScope.retryAt) && now < errorScope.retryAt;
}

export function createDailyContentsRequestGate() {
  let current = 0;

  return {
    start() {
      current += 1;

      return current;
    },

    isCurrent(id) {
      return id === current;
    },
  };
}

/* =========================================================
   COMPLETITUD DEL BATCH DEL DIA
   =========================================================

   El batch del dia solo es VALIDO si contiene TODOS los
   juegos generated obligatorios solicitados. Los juegos
   manuales pueden faltar legitimamente (sin documento admin
   para el dia) y NO invalidan el batch.

   Aplica por igual al contenido recuperado de localStorage
   y a una respuesta HTTP 200 recibida: si falta un generated
   obligatorio, el snapshot es PARCIAL y hay que recuperar el
   batch del backend. (Correlato del gate HTTP 500/503 del
   backend: un 200 solo viaja con el batch completo.)
========================================================= */

export function findMissingGeneratedGames(data, contentGames) {
  const generatedTypes = contentGames
    .filter((game) => game.source === "generated")
    .map((game) => game.gameType);

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return generatedTypes;
  }

  return generatedTypes.filter((gameType) => !data[gameType]);
}

/* =========================================================
   CARGA EN VUELO DE OTRO DIA (cambio de localDay a mitad de
   peticion)
   =========================================================

   Una carga en curso del MISMO dia hace esperar el efecto
   (sin duplicados). Una carga de OTRO dia (mantener fetch
   arrancado antes de la medianoche) NO debe omitir el fetch
   del dia nuevo: el llamador supersede ese intento con el
   gate de secuencia y arranca el fetch del dia vigente.
========================================================= */

export function isForeignDayFetchInFlight({
  isLoading,
  loadingInFlight,
  inFlightDay,
  localDay,
}) {
  if (!isLoading && !loadingInFlight) {
    return false;
  }

  if (!inFlightDay || inFlightDay === localDay) {
    return false;
  }

  return true;
}

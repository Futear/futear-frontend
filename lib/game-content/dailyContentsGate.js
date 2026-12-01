// lib/game-content/dailyContentsGate.js
//
// Logica PURA de la decision de carga/reintento de contenidos
// diarios y gate de secuencia entre reintentos. Extraidas del
// hook para poder probarlas sin entorno React (convencion del
// repo: helpers inyectables + validacion manual de hooks).
//
// isDailyContentRetryAtBlocking:
//   - retryAt vigente del mismo dia -> la carga automatica
//     espera (anti-spam: corto para 429, 1 h para el resto).
//   - episodio 429 AGOTADO (autoRetries >= 2) -> la carga
//     automatica queda bloqueada aunque el retryAt este
//     vencido: recuperacion SOLO manual, sin bloqueo por tiempo.
//   - manualRetry (reintento del usuario) -> NUNCA bloqueada
//     por el retryAt anterior: puede salir de inmediato.
//   - error de otro dia o retryAt vencido -> no bloquea.
//
// createDailyContentsRequestGate:
//   - secuencia por instancia del hook: cada intento toma un
//     id; una respuesta tardia de un intento supersedado
//     (reintento posterior, cambio de dia, desmontaje) ya no
//     es "actual" y NO se aplica al store.

/* Code del error de rate limiting (429) en errorScope. */
export const DAILY_CONTENTS_RATE_LIMITED_CODE = "rate_limited";

/* Tope de recuperaciones AUTOMATICAS por episodio de 429:
   solicitud inicial + maximo 2 recuperaciones = 3 pedidos.
   Agotado el tope, el error queda en recuperacion SOLO manual
   (el reintento manual lo reinicia). */
export const DAILY_CONTENTS_RATE_LIMIT_MAX_AUTO_RECOVERIES = 2;

/* Episodio 429 agotado: sin timer y sin carga automatica,
   aunque el retryAt este vencido. */
export function isDailyContentsRecoveryExhausted(errorScope) {
  if (errorScope?.code !== DAILY_CONTENTS_RATE_LIMITED_CODE) {
    return false;
  }

  const autoRetries = Number(errorScope.autoRetries);

  return (
    Number.isFinite(autoRetries) &&
    autoRetries >= DAILY_CONTENTS_RATE_LIMIT_MAX_AUTO_RECOVERIES
  );
}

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

  /* Recuperacion exclusivamente manual: NO depende del tiempo
     (aqui no se reintroduce el bloqueo de 1 h). */
  if (isDailyContentsRecoveryExhausted(errorScope)) {
    return true;
  }

  return Boolean(errorScope.retryAt) && now < errorScope.retryAt;
}

/* Tiempo restante del bloqueo automatico (ms) o null si no hay
   bloqueo vigente. Sirve para programar UN timer de
   recuperacion; NO modifica ni acorta el retryAt guardado. */
export function getDailyContentsRetryDelayMs({
  errorScope,
  localDay,
  now,
}) {
  if (!errorScope || errorScope.day !== localDay) {
    return null;
  }

  const retryAt = Number(errorScope.retryAt);

  if (!Number.isFinite(retryAt)) {
    return null;
  }

  const remainingMs = retryAt - now;

  return remainingMs > 0 ? remainingMs : null;
}

/* Chequeo del timer antes de destrabar la carga: debe seguir
   el MISMO error que lo programo, del dia vigente. Evita
   disparar tras un reintento manual exitoso, un cambio de dia
   o una escritura posterior del store. El vencimiento NO se
   exige aca: si el reloj salto hacia atras, el llamador vuelve
   a programar el timer con el restante (sin peticion nueva). */
export function isSameDailyContentsError({
  errorScope,
  expectedRetryAt,
  localDay,
}) {
  if (!errorScope || errorScope.day !== localDay) {
    return false;
  }

  return errorScope.retryAt === expectedRetryAt;
}

/* =========================================================
   RECUPERACION AUTOMATICA AL VENCER retryAt (solo 429)
   =========================================================

   Politica del timer (H2): SOLO los errores 429 tienen
   recuperacion automatica. Los demas conservan el comportamiento
   previo (sin timer: pantalla de error + Reintentar manual).

   Politica del tope (H1): con el episodio agotado no se
   programa nada; ademas isDailyContentRetryAtBlocking() bloquea
   la carga automatica aunque el retryAt este vencido, de modo
   que ni un render ni un cambio de dependencias puede emitir
   un nuevo pedido automatico.
========================================================= */

export function resolveDailyContentsRecoveryPlan({
  errorScope,
  localDay,
  now,
}) {
  if (errorScope?.code !== DAILY_CONTENTS_RATE_LIMITED_CODE) {
    return null;
  }

  if (errorScope.day !== localDay) {
    return null;
  }

  if (isDailyContentsRecoveryExhausted(errorScope)) {
    return null;
  }

  const delayMs = getDailyContentsRetryDelayMs({ errorScope, localDay, now });

  if (delayMs === null) {
    return null;
  }

  return { delayMs };
}

/* UN timer por plan: devuelve la funcion de limpieza (o null si
   no hay nada que programar). setTimeout/clearTimeout son
   inyectables para poder testear la limpieza sin entorno React. */
export function scheduleDailyContentsRecovery({
  errorScope,
  localDay,
  now,
  onFire,
  marginMs = 250,
  setTimeoutImpl = setTimeout,
  clearTimeoutImpl = clearTimeout,
}) {
  const plan = resolveDailyContentsRecoveryPlan({ errorScope, localDay, now });

  if (!plan) {
    return null;
  }

  const timerId = setTimeoutImpl(() => onFire(), plan.delayMs + marginMs);

  return () => clearTimeoutImpl(timerId);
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

/* =========================================================
   ERRORES TRANSITORIOS (auto-retry acotado)
   =========================================================

   Solo estos errores justifican un reintento automatico del
   MISMO ciclo (maximo 2 reintentos, 3 solicitudes en total):

     - HTTP 502 / 503 / 504 : el backend sigue generando el
       snapshot del dia (el orquestador publica incluso si el
       Worker aborto); un request posterior lo encuentra ready.
     - timeout del fetch    : mismo caso visto desde el cliente.
     - incomplete           : HTTP 200 con un juego generated
       obligatorio ausente (batch parcial detectado por la
       validacion estricta): el backend puede completar el
       snapshot en el proximo request.

   NO se reintentan automaticamente (permanentes o fuera del
   ciclo): 400/401/403/404 y demas HTTP, JSON invalido
   (code "invalid"), errores de red (code "network") y
   cancelaciones intencionales (no son errores del ciclo:
   el gate/isMounted corta ANTES de clasificar).

   HTTP 429 tampoco es transitorio: reintentarlo a los 1,5 s /
   2,5 s ignoraria Retry-After y agravaria el rate limiting.
========================================================= */

export const DAILY_CONTENTS_TRANSIENT_HTTP_STATUSES = [502, 503, 504];

export function isTransientDailyContentsError(error) {
  const code = error?.code;

  if (code === "timeout" || code === "incomplete") {
    return true;
  }

  if (code === "http") {
    return DAILY_CONTENTS_TRANSIENT_HTTP_STATUSES.includes(error?.status);
  }

  return false;
}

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

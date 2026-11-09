// lib/game-content/fetchDailyContents.js
//
// Fetch de un lote de contenidos diarios con validacion
// estricta de la respuesta y deteccion clasificada de errores:
//
//   - HTTP no 2xx (500/503/etc)      -> DailyContentsFetchError code "http"
//   - fallo de red / socket muerto   -> code "network"
//   - timeout del cliente            -> code "timeout"
//   - respuesta con forma invalida   -> code "invalid"
//     (JSON no objeto, version ausente o distinta del dia
//     pedido, data no objeto)
//   - batch incompleto               -> code "incomplete"
//     (con requiredGeneratedGameTypes: falta un juego
//     generated obligatorio en data, incluso con HTTP 200)
//
// El backend responde 200 con { version: day, data } unicamente
// cuando el batch esta COMPLETO, y 500/503 (no cacheables)
// cuando falta un juego generado obligatorio: validar
// version === dia garantiza que nunca se acepte como exito
// una respuesta fuera del contrato.
//
// Inyectable en tests: fetchImpl y timeoutMs son parametros.

export const DAILY_CONTENTS_TIMEOUT_MS = 10_000;

const CODE_HTTP = "http";
const CODE_NETWORK = "network";
const CODE_TIMEOUT = "timeout";
const CODE_INVALID = "invalid";
const CODE_INCOMPLETE = "incomplete";

export class DailyContentsFetchError extends Error {
  constructor(message, { code, status = null, cause = null } = {}) {
    super(message);

    this.name = "DailyContentsFetchError";
    this.code = code;
    this.status = status;

    if (cause !== null && cause !== undefined) {
      this.cause = cause;
    }
  }
}

export function validateDailyContentsResponse(json, { day }) {
  if (!json || typeof json !== "object" || Array.isArray(json)) {
    throw new DailyContentsFetchError("Respuesta sin cuerpo de contenido", {
      code: CODE_INVALID,
    });
  }

  /* El backend responde version = day: una version distinta
     o ausente no es contenido del dia solicitado. */
  const version =
    typeof json.version === "string" ? json.version.slice(0, 10) : null;

  if (!version || version !== day) {
    throw new DailyContentsFetchError(
      "Respuesta con version distinta del dia solicitado",
      { code: CODE_INVALID },
    );
  }

  if (!json.data || typeof json.data !== "object" || Array.isArray(json.data)) {
    throw new DailyContentsFetchError("Respuesta sin data de juegos", {
      code: CODE_INVALID,
    });
  }

  return { version, data: json.data };
}

/* Un HTTP 200 con un juego generated obligatorio ausente
   (batch parcial cacheado antes del 500/503 del backend) NO
   es un exito: los backends modernos jamas envian un 200
   incompleto; esta validacion es defensa contra caches
   viejas del Worker. */
export function assertGeneratedGamesPresent(data, requiredGeneratedGameTypes) {
  if (!requiredGeneratedGameTypes?.length) {
    return;
  }

  const missing = requiredGeneratedGameTypes.filter(
    (gameType) => !data[gameType],
  );

  if (missing.length) {
    throw new DailyContentsFetchError(
      `Batch incompleto: faltan juegos generated (${missing.join(", ")})`,
      { code: CODE_INCOMPLETE },
    );
  }
}

export async function fetchDailyContents({
  url,
  day,
  requiredGeneratedGameTypes = null,
  fetchImpl = fetch,
  timeoutMs = DAILY_CONTENTS_TIMEOUT_MS,
}) {
  const controller =
    typeof AbortController === "function" ? new AbortController() : null;

  const timer =
    controller && timeoutMs > 0
      ? setTimeout(() => controller.abort(), timeoutMs)
      : null;

  try {
    let res;

    try {
      res = await fetchImpl(
        url,
        controller ? { signal: controller.signal } : undefined,
      );
    } catch (err) {
      if (controller?.signal?.aborted) {
        throw new DailyContentsFetchError(
          "Timeout consultando contenidos diarios",
          { code: CODE_TIMEOUT, cause: err },
        );
      }

      throw new DailyContentsFetchError("Error de red", {
        code: CODE_NETWORK,
        cause: err,
      });
    }

    if (!res.ok) {
      throw new DailyContentsFetchError(`HTTP ${res.status}`, {
        code: CODE_HTTP,
        status: res.status,
      });
    }

    let json;

    try {
      json = await res.json();
    } catch (err) {
      throw new DailyContentsFetchError("Respuesta no JSON", {
        code: CODE_INVALID,
        cause: err,
      });
    }

    const contents = validateDailyContentsResponse(json, { day });

    assertGeneratedGamesPresent(
      contents.data,
      requiredGeneratedGameTypes,
    );

    return contents;
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

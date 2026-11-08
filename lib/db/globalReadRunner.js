// lib/db/globalReadRunner.js
//
// Ejecuta una lectura completa de IndexedDB (getAll*FromDB) y
// clasifica el RESULTADO en uno de tres estados explicitos:
//
//   SUCCESS          "success"     -> exito con datos o [] legitimo
//   RECOVERABLE      "recoverable" -> DB accesible: error de
//                                     transaccion o reconstrucción;
//                                     un reintento puede funcionar
//   UNAVAILABLE      "unavailable" -> DB no utilizable (guard
//                                     dbAvailable envenenado o soporte
//                                     ausente): reintentar NO puede
//                                     tener exito sin recargar
//
// Clasificacion fiable: no depende de mensajes de error del
// navegador (ambiguos). Usa isDBAvailable() (lib/db/indexedDB),
// que devuelve false exactamente cuando openDB enveneno el guard
// (indexedDB.js:116-123) o no existe indexedDB (16-19). Mientras
// el guard siga activo, openDB rechaza sin reintentar el open,
// por lo que "unavailable" = "sin recarga no hay recuperacion".
//
// Sin reintentos automaticos (aun no aprobados) y sin logging:
// los hooks que lo consumen conservan sus console.log/error
// originales y sus guardas active/requestId.
import { isDBAvailable } from "./indexedDB";

export const GLOBAL_READ_STATUS = Object.freeze({
  SUCCESS: "success",
  RECOVERABLE_ERROR: "recoverable",
  UNAVAILABLE: "unavailable",
});

export async function runGlobalRead({
  readFn,
  isDBAvailableFn = isDBAvailable,
}) {
  try {
    const data = await readFn();

    /* El [] de una IDB vacia (primera visita) es exito legitimo:
       el runner NO reintenta ni lo marca como error. */
    return {
      status: GLOBAL_READ_STATUS.SUCCESS,
      data: data || [],
    };
  } catch (error) {
    /* isDBAvailable es sincronico; await tambien permite inyectar
       fakes async en los tests sin Promise-truthy accidental. */
    if (await isDBAvailableFn()) {
      return {
        status: GLOBAL_READ_STATUS.RECOVERABLE_ERROR,
        error,
      };
    }

    return {
      status: GLOBAL_READ_STATUS.UNAVAILABLE,
      error,
    };
  }
}

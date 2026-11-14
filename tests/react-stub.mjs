/**
 * Wrapper de "react" SOLO para el runner de tests (node --test).
 *
 * Los modulos de lib/config usan `cache()` de React (19 canary
 * dentro de Next) para memoizar por request. El react instalado
 * (18.3.1) NO provee ese export, y los tests corren fuera del
 * runtime de Next: `cache` en tests es la identidad (la
 * memoizacion por request no aplica).
 *
 * Este wrapper re-exporta TODO el react real (hooks usados por
 * tests como datasetRetry) y agrega `cache`.
 *
 * El import usa la ruta CJS directa del paquete (especificador
 * relativo, resuelto por el propio alias-loader) para que el
 * loader no reescriba "react" recursivamente.
 *
 * No forma parte del bundle de Next; nunca se resuelve en
 * produccion (el mapeo vive unicamente en alias-loader.mjs).
 */
export * from "../node_modules/react/cjs/react.development.js";

export function cache(fn) {
  return fn;
}

/* Default anonimo no permitido por import/no-anonymous-default-export. */
const stubDefault = {};

export default stubDefault;

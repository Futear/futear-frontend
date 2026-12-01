// lib/gameFeatures.js
//
// Configuracion central y reversible de features de juegos.
// El JSON (config/gameFeatures.json) es la fuente de verdad:
// mismo enfoque local de config/ que el resto del proyecto.
//
// "achievements" = uso de logros/titulos de jugadores en la
// generacion, seleccion y validacion de contenidos (grid-mixed
// y bingo). MongoDB tiene informacion incompleta: arranca en
// false para la Beta publica Guest.
//
//   - false (default): los motores locales excluyen los
//     candidatos/entidades que dependan de achievements. Los
//     jugadores NUNCA se filtran por logros incompletos: siguen
//     siendo elegibles por goles, partidos, asistencias,
//     clubes, selecciones, ligas, nacionalidades, posiciones,
//     etc.
//   - true: comportamiento original.
//
// REACTIVACION: cambiar "achievements" a true en el JSON y
// deployar (sin cambios de codigo). El backend tiene su propio
// flag GAME_FEATURES_ACHIEVEMENTS: ambos deben flipiarse
// juntos (ver informe de implementacion).
//
// VERSION: getGameFeaturesVersion() devuelve "ach0"/"ach1".
// Viaja como fv en la URL del batch (distingue versiones en
// las caches HTTP) y se persiste en el store junto al
// contenido para no servir contenido de otra configuracion.
//
// RELACION CON EL SCRAPER: los flags del scraper
// (UPDATE_ACHIEVEMENTS, etc.) gobiernan la POBLACION de la
// coleccion Achievement; este flag gobierna el USO de esos
// datos en los juegos. Responsabilidades diferentes.

import gameFeaturesConfig from "@/config/gameFeatures.json";

export function isAchievementsEnabled() {
  return gameFeaturesConfig?.achievements === true;
}

export function getGameFeaturesVersion() {
  return isAchievementsEnabled() ? "ach1" : "ach0";
}

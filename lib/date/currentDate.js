export function getCurrentDate() {
  /*
   * =======================================================
   * SERVER
   * =======================================================
   *
   * En servidor no existe localStorage.
   *
   * No usamos esta fecha para decidir qué juego
   * rotativo puede abrir el usuario.
   */

  if (typeof window === "undefined") {
    return new Date();
  }

  /*
   * =======================================================
   * CLIENT
   * =======================================================
   *
   * Si existe debug-date, la utilizamos.
   *
   * Esto permite probar manualmente diferentes días
   * sin modificar el reloj del sistema.
   */

  const debugDate = localStorage.getItem("debug-date");

  if (debugDate) {
    const parsed = new Date(debugDate);

    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }

  /*
   * Fecha local real del usuario.
   */

  return new Date();
}

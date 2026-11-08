"use client";

import { useEffect, useState, useRef } from "react";
import { getAllCoachesFromDB } from "@/lib/db/getAllCoaches";
import {
  GLOBAL_READ_STATUS,
  runGlobalRead,
} from "@/lib/db/globalReadRunner";

/*
 * Referencia estable: devuelve el MISMO array vacio, evita
 * crear un [] nuevo (nueva identidad) en cada render disabled.
 */
const EMPTY_COACHES = [];

/*
 * Lectura global de entrenadores desde IndexedDB. Mismo contrato
 * y guardas que useAllPlayers (ver comentario ahi): llamada
 * incondicional, effect condicionado por `enabled` (default true),
 * requestId + active para descartar resultados obsoletos,
 * retryToken para re-ejecutar SOLO lecturas falladas (reintento
 * manual, sin reintentos automaticos) y error explicito:
 * "recoverable" (DB accesible, transaccion/reconstruccion) o
 * "unavailable" (IndexedDB no utilizable sin recargar la pagina).
 * El [] de una IDB vacia es exito legitimo (loaded true).
 * CONFIRMACION POR TOKEN: settledToken = token cuya corrida
 * termino (exito, error, skip o disabled). Mientras
 * settledToken !== retryToken hay una corrida VIGENTE: es la
 * senal de loading real del reintento, independiente del error
 * de la corrida anterior. Una corrida cancelada NUNCA confirma.
 */
export function useAllCoaches({
  enabled = true,
  retryToken = 0,
} = {}) {
  const [coaches, setCoaches] = useState(EMPTY_COACHES);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(null);

  /*
   * Token cuya corrida TERMINO (confirmacion). null = ninguna
   * corrida completa para este mount (lectura inicial en
   * curso). setState con el mismo valor no re-renderiza.
   */
  const [settledToken, setSettledToken] = useState(null);

  const requestRef = useRef(0);

  /*
   * Exito vigente de esta activacion. Un retryToken nuevo solo
   * re-lee lecturas FALLADAS: una ya exitosa no se repite.
   */
  const loadedRef = useRef(false);

  useEffect(() => {
    let active = true;

    if (enabled && loadedRef.current) {
      /* Ya exitosa para esta activacion: nada que esperar para
         este token. Confirmacion inmediata. */
      setSettledToken(retryToken);

      return;
    }

    const requestId = ++requestRef.current;

    if (!enabled) {
      if (requestId === requestRef.current) {
        setCoaches(EMPTY_COACHES);
        setLoaded(false);
        setError(null);
        loadedRef.current = false;

        /* Deshabilitada: sin lectura pendiente para este token. */
        setSettledToken(retryToken);
      }

      return () => {
        active = false;
      };
    }

    const load = async () => {
      const result = await runGlobalRead({
        readFn: getAllCoachesFromDB,
      });

      /* Cancelacion/desmontaje/epoch viejo: SIN confirmacion.
         La corrida mas reciente confirmara su propio token. */
      if (!active || requestId !== requestRef.current) {
        return;
      }

      if (result.status === GLOBAL_READ_STATUS.SUCCESS) {
        console.log("🌍 IndexedDB coaches:", result.data.length);
        setCoaches(result.data);
        setLoaded(true);
        setError(null);
        loadedRef.current = true;
      } else {
        console.error("❌ Error loading global coaches", result.error);
        setLoaded(false);
        setError(result.status);
      }

      /* Confirmacion del ciclo: el pending global depende de
         este token, no del error/loaded de corridas previas. */
      setSettledToken(retryToken);
    };

    load();

    return () => {
      active = false;
    };
  }, [enabled, retryToken]);

  return { coaches, loaded, error, settledToken };
}

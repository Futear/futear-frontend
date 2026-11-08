"use client";

import { useEffect, useState, useRef } from "react";
import { getAllPlayersFromDB } from "@/lib/db/getAllPlayers";
import {
  GLOBAL_READ_STATUS,
  runGlobalRead,
} from "@/lib/db/globalReadRunner";

/*
 * Referencia estable: devuelve el MISMO array vacio, evita
 * crear un [] nuevo (nueva identidad) en cada render disabled.
 */
const EMPTY_PLAYERS = [];

/*
 * Lectura global de jugadores desde IndexedDB.
 *
 * - La llamada al hook SIEMPRE es incondicional (Rules of Hooks);
 *   el EFFECT interno decide si la lectura ocurre via `enabled`.
 * - `enabled` default true: compatibilidad retro con cualquier
 *   consumidor que no pase el parametro.
 * - Guard antirace: cada corrida del effect obtiene un requestId;
 *   un resultado async viejo solo se aplica si su token sigue
 *   vigente (enabled flipseando / montaje rapido) y si el mount
 *   sigue activo (proteccion contra setState post-unmount).
 * - disabled => players vacios, loaded false y error null: no
 *   quedan datos ni flags de una activacion previa que
 *   desbloqueen ready.
 *
 * CONTRATO DE RESULTADO:
 *   - lectura exitosa (datos o [] legitimo) -> loaded true,
 *     error null. El [] de una IDB vacia NO es error.
 *   - error real (transaccion/reconstruccion con DB accesible)
 *     -> loaded false, error "recoverable": re-ejecutable con
 *     retryToken (reintento manual), SIN reintentos automaticos.
 *   - IndexedDB no utilizable (guard dbAvailable envenenado /
 *     soporte ausente) -> loaded false, error "unavailable":
 *     reintentar NO puede funcionar sin recargar la pagina.
 * - Con una lectura ya exitosa y enabled, un retryToken NO
 *   vuelve a leer: solo las lecturas falladas se re-ejecutan.
 * - CONFIRMACION POR TOKEN: settledToken = token cuya corrida
 *   termino (exito, error, skip o disabled). Mientras
 *   settledToken !== retryToken hay una corrida VIGENTE en
 *   vuelo o sin confirmar: es la senal de loading real del
 *   reintento. NO depende del error de la corrida anterior.
 *   Una corrida cancelada NUNCA confirma su token.
 */
export function useAllPlayers({
  enabled = true,
  retryToken = 0,
} = {}) {
  const [players, setPlayers] = useState(EMPTY_PLAYERS);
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
        setPlayers(EMPTY_PLAYERS);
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
        readFn: getAllPlayersFromDB,
      });

      /* Cancelacion/desmontaje/epoch viejo: SIN confirmacion.
         La corrida mas reciente confirmara su propio token. */
      if (!active || requestId !== requestRef.current) {
        return;
      }

      if (result.status === GLOBAL_READ_STATUS.SUCCESS) {
        console.log("🌍 IndexedDB players:", result.data.length);
        setPlayers(result.data);
        setLoaded(true);
        setError(null);
        loadedRef.current = true;
      } else {
        console.error("❌ Error loading global players", result.error);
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

  return { players, loaded, error, settledToken };
}

"use client";

import { useEffect, useState, useRef } from "react";
import { getAllPlayersFromDB } from "@/lib/db/getAllPlayers";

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
 * - disabled => players vacios y loaded false: no quedan datos ni
 *   flags de una activacion previa que desbloqueen ready.
 */
export function useAllPlayers({ enabled = true } = {}) {
  const [players, setPlayers] = useState(EMPTY_PLAYERS);
  const [loaded, setLoaded] = useState(false);

  const requestRef = useRef(0);

  useEffect(() => {
    let active = true;

    const requestId = ++requestRef.current;

    if (!enabled) {
      if (requestId === requestRef.current) {
        setPlayers(EMPTY_PLAYERS);
        setLoaded(false);
      }

      return () => {
        active = false;
      };
    }

    const load = async () => {
      try {
        const data = await getAllPlayersFromDB();

        if (active && requestId === requestRef.current) {
          console.log("🌍 IndexedDB players:", data.length);
          setPlayers(data || EMPTY_PLAYERS);
        }
      } catch (err) {
        console.error("❌ Error loading global players", err);
      } finally {
        if (active && requestId === requestRef.current) setLoaded(true);
      }
    };

    load();

    return () => {
      active = false;
    };
  }, [enabled]);

  return { players, loaded };
}

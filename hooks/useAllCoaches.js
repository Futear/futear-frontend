"use client";

import { useEffect, useState, useRef } from "react";
import { getAllCoachesFromDB } from "@/lib/db/getAllCoaches";

const EMPTY_COACHES = [];

/*
 * Lectura global de entrenadores desde IndexedDB.
 * Mismo contrato y guardas que useAllPlayers (ver comentario ahi):
 * llamada incondicional, effect condicionado por `enabled`
 * (default true) y requestId para descartar resultados obsoletos.
 */
export function useAllCoaches({ enabled = true } = {}) {
  const [coaches, setCoaches] = useState(EMPTY_COACHES);
  const [loaded, setLoaded] = useState(false);

  const requestRef = useRef(0);

  useEffect(() => {
    let active = true;

    const requestId = ++requestRef.current;

    if (!enabled) {
      if (requestId === requestRef.current) {
        setCoaches(EMPTY_COACHES);
        setLoaded(false);
      }

      return () => {
        active = false;
      };
    }

    const load = async () => {
      try {
        const data = await getAllCoachesFromDB();

        if (active && requestId === requestRef.current) {
          console.log("🌍 IndexedDB coaches:", data.length);
          setCoaches(data || EMPTY_COACHES);
        }
      } catch (err) {
        console.error("❌ Error loading global coaches", err);
      } finally {
        if (active && requestId === requestRef.current) setLoaded(true);
      }
    };

    load();

    return () => {
      active = false;
    };
  }, [enabled]);

  return { coaches, loaded };
}

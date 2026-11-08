"use client";

import { useEffect, useRef, useState } from "react";

import { useGameDatasetStore } from "@/stores/gameDatasetStore";
import { fetchDataset } from "@/lib/datasets/fetchDataset";
import { getMissingRequiredGlobals } from "@/lib/datasets/globalDatasetNeeds";
import {
  DATASET_MAX_AUTO_RETRIES,
  DATASET_RETRY_DELAY_MS,
  fetchDatasetWithRetry,
} from "@/lib/datasets/fetchDatasetRetry";

/* =============================
   HELPERS
============================= */

const buildScopeKey = (context, entityId) => {
  if (context === "global") return "global";

  if (!context || !entityId) {
    return null;
  }

  return `${context}:${entityId}`;
};

/* =============================
   GLOBAL DATASETS
============================= */

const GLOBAL_DATASETS = ["clubs", "competitions", "nationalTeams"];

/* =============================
   SOLICITUDES SIMULTANEAS
   =============================

   Deduplica fetches CONCURRENTES por clave. NO cachea
   resultados: solo reutiliza la promesa viva.
============================= */

const inFlightDatasetRequests = new Map();

const buildRequestKey = ({ dataset, context, entityId }) =>
  `${dataset}::${context}::${entityId ?? ""}`;

/* fetchDatasetFn inyectable: usado por los tests de
   deduplicacion sin tocar el pipeline real. */
export function fetchDatasetShared(args, fetchDatasetFn = fetchDataset) {
  const key = buildRequestKey(args);

  const inFlight = inFlightDatasetRequests.get(key);

  if (inFlight) {
    console.log("🧵 DATASET SHARED:", key);
    return inFlight;
  }

  const request = fetchDatasetFn(args).finally(() => {
    inFlightDatasetRequests.delete(key);
  });

  inFlightDatasetRequests.set(key, request);

  return request;
}

/* =============================
   HOOK
============================= */

export const useGameDatasets = ({
  datasets = [],
  requiredGlobalDatasets = [],
  context,
  entityId,
  retryToken = 0,
}) => {
  const prevScopeRef = useRef(null);

  const scopeKey = buildScopeKey(context, entityId);

  /*
   * Estado de avance del pipeline de datasets para este mount:
   *   - loading: existe una corrida activa (con o sin reintento)
   *   - persisted: una corrida TERMINO y aun faltan datasets
   *     necesarios (exito falso eliminado).
   */
  const [datasetsLoading, setDatasetsLoading] = useState(true);

  const [datasetsFailed, setDatasetsFailed] = useState(false);

  /* =============================
     🔥 STORE SELECTORS
  ============================= */

  const clubsLoaded = useGameDatasetStore((s) => s.clubsLoaded);

  const competitionsLoaded = useGameDatasetStore((s) => s.competitionsLoaded);

  const nationalTeamsLoaded = useGameDatasetStore((s) => s.nationalTeamsLoaded);

  const setClubs = useGameDatasetStore((s) => s.setClubs);

  const setCompetitions = useGameDatasetStore((s) => s.setCompetitions);

  const setNationalTeams = useGameDatasetStore((s) => s.setNationalTeams);

  const hasPlayers = useGameDatasetStore((s) => s.hasPlayers);

  const hasCoaches = useGameDatasetStore((s) => s.hasCoaches);

  const setPlayers = useGameDatasetStore((s) => s.setPlayers);

  const setCoaches = useGameDatasetStore((s) => s.setCoaches);

  /* =============================
     EFFECT
  ============================= */

  useEffect(() => {
    /* =============================
       🔥 GLOBAL NO NECESITA entityId
    ============================= */

    if (context !== "global" && !scopeKey) {
      return;
    }

    /* =============================
       🔥 DATASETS SCOPED REALES
       (NO GLOBALS)
    ============================= */

    const scopedDatasets = datasets.filter((d) => !GLOBAL_DATASETS.includes(d));

    const needsClubs = requiredGlobalDatasets.includes("clubs");
    const needsCompetitions = requiredGlobalDatasets.includes("competitions");
    const needsNationalTeams = requiredGlobalDatasets.includes("nationalTeams");

    /* =============================
       🔥 RETRY LOGIC
    ============================= */

    /*
       Globals NECESARIOS para este motor que aun no estan
       cargados. Un juego sin globals requeridos (wordle,
       career, teamBuilder...) NO condiciona el retry.
       */
    const missingGlobals = getMissingRequiredGlobals({
      requiredGlobalDatasets,
      clubsLoaded,
      competitionsLoaded,
      nationalTeamsLoaded,
    });

    const missingScopedDatasets = scopedDatasets.some((d) => {
      if (d === "players") {
        return !hasPlayers(context, entityId);
      }

      if (d === "coaches") {
        return !hasCoaches(context, entityId);
      }

      return false;
    });

    if (prevScopeRef.current === scopeKey) {
      const needsRetry = missingGlobals.length > 0 || missingScopedDatasets;

      if (!needsRetry) {
        /*
         * Todo lo requerido de este motor ya esta: limpiar un
         * fallo obsoleto de una corrida anterior (p.ej. los
         * datasets se completaron por una promesa compartida de
         * otro mount mientras este fallaba).
         */
        setDatasetsFailed(false);

        return;
      }
    }

    prevScopeRef.current = scopeKey;

    let cancelled = false;

    setDatasetsLoading(true);

    /* Nueva corrida: sin fallo heredado. El fallo solo puede
       re-aparecer cuando esta corrida TERMINE y aun falte algo. */
    setDatasetsFailed(false);

    const load = async () => {
      try {
        /* =============================
           🌍 GLOBAL DATASETS
        ============================= */

        if (needsClubs && !clubsLoaded) {
          const raw = await fetchDatasetWithRetry({
            params: { dataset: "clubs", context: "global" },
            fetchDatasetFn: fetchDatasetShared,
            retries: DATASET_MAX_AUTO_RETRIES,
            delayMs: DATASET_RETRY_DELAY_MS,
            shouldContinue: () => !cancelled,
          });

          if (!cancelled && raw !== null) {
            setClubs(raw || []);
          }
        }

        if (needsCompetitions && !competitionsLoaded) {
          const raw = await fetchDatasetWithRetry({
            params: { dataset: "competitions", context: "global" },
            fetchDatasetFn: fetchDatasetShared,
            retries: DATASET_MAX_AUTO_RETRIES,
            delayMs: DATASET_RETRY_DELAY_MS,
            shouldContinue: () => !cancelled,
          });

          if (!cancelled && raw !== null) {
            setCompetitions(raw || []);
          }
        }

        if (needsNationalTeams && !nationalTeamsLoaded) {
          const raw = await fetchDatasetWithRetry({
            params: { dataset: "nationalTeams", context: "global" },
            fetchDatasetFn: fetchDatasetShared,
            retries: DATASET_MAX_AUTO_RETRIES,
            delayMs: DATASET_RETRY_DELAY_MS,
            shouldContinue: () => !cancelled,
          });

          if (!cancelled && raw !== null) {
            setNationalTeams(raw || []);
          }
        }

        /* =============================
           🌍 GLOBAL TERMINA ACÁ
        ============================= */

        if (context === "global") {
          return;
        }

        /* =============================
           🎯 SCOPED DATASETS
        ============================= */

        for (const d of scopedDatasets) {
          /* =============================
             PLAYERS
          ============================= */

          if (d === "players") {
            const alreadyHasPlayers = hasPlayers(context, entityId);

            if (!alreadyHasPlayers) {
              const players = await fetchDatasetWithRetry({
                params: { dataset: "players", context, entityId },
                fetchDatasetFn: fetchDatasetShared,
                retries: DATASET_MAX_AUTO_RETRIES,
                delayMs: DATASET_RETRY_DELAY_MS,
                shouldContinue: () => !cancelled,
              });

              if (!cancelled && players !== null) {
                setPlayers(context, entityId, players || []);
              }
            }
          }

          /* =============================
             COACHES
          ============================= */

          if (d === "coaches") {
            const alreadyHasCoaches = hasCoaches(context, entityId);

            if (!alreadyHasCoaches) {
              const coaches = await fetchDatasetWithRetry({
                params: { dataset: "coaches", context, entityId },
                fetchDatasetFn: fetchDatasetShared,
                retries: DATASET_MAX_AUTO_RETRIES,
                delayMs: DATASET_RETRY_DELAY_MS,
                shouldContinue: () => !cancelled,
              });

              if (!cancelled && coaches !== null) {
                setCoaches(context, entityId, coaches || []);
              }
            }
          }
        }
      } catch (err) {
        console.error("❌ useGameDatasets error:", err);
      }
    };

    load()
      .catch((err) => console.error("❌ load() unhandled:", err))
      .finally(() => {
        /* Corrida terminada (con o sin reintento): evaluar si
           AUN faltan datasets requeridos de este motor. Un
           error ya NO deja exito falso persistido. */
        if (cancelled) {
          return;
        }

        const store = useGameDatasetStore.getState();

        const missingGlobalsNow = getMissingRequiredGlobals({
          requiredGlobalDatasets,
          clubsLoaded: store.clubsLoaded,
          competitionsLoaded: store.competitionsLoaded,
          nationalTeamsLoaded: store.nationalTeamsLoaded,
        });

        const scopedMissingNow =
          context !== "global" &&
          scopedDatasets.some((d) => {
            if (d === "players") {
              return !store.hasPlayers(context, entityId);
            }

            if (d === "coaches") {
              return !store.hasCoaches(context, entityId);
            }

            return false;
          });

        setDatasetsFailed(missingGlobalsNow.length > 0 || scopedMissingNow);

        setDatasetsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    scopeKey,

    context,
    entityId,

    datasets,

    requiredGlobalDatasets,

    retryToken,

    clubsLoaded,
    competitionsLoaded,
    nationalTeamsLoaded,

    hasPlayers,
    hasCoaches,

    setPlayers,
    setCoaches,

    setClubs,
    setCompetitions,
    setNationalTeams,
  ]);

  return {
    datasetsLoading,
    datasetsFailed,
  };
};

"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { getLocalDayKey } from "@/lib/date/dayKey";
import {
  GAME_CONTENT_STORE_VERSION,
  migrateGameContentPersistedState,
} from "@/lib/game-content/gameContentPersistence";

export const useGameContentStore = create(
  persist(
    (set, get) => ({
      hydrated: false,

      setHydrated: () =>
        set({
          hydrated: true,
        }),

      contentsByScope: {},

      loadingScopes: {},

      errorScopes: {},

      setLoadingScope: (scopeKey, value) =>
        set((state) => ({
          loadingScopes: {
            ...state.loadingScopes,
            [scopeKey]: value,
          },
        })),

      setErrorScope: (scopeKey, value) =>
        set((state) => ({
          errorScopes: {
            ...state.errorScopes,
            [scopeKey]: value,
          },
        })),

      clearErrorScope: (scopeKey) =>
        set((state) => {
          const errorScopes = {
            ...state.errorScopes,
          };

          delete errorScopes[scopeKey];

          return {
            errorScopes,
          };
        }),

      setScopeContents: (scopeKey, payload) =>
        set((state) => ({
          contentsByScope: {
            ...state.contentsByScope,
            [scopeKey]: {
              version: payload?.version || null,
              data: payload?.data || {},
              /* Version de features (ach0/ach1) con la que
                 llego el contenido. Entradas persistidas
                 ANTES de este campo quedan en null: el hook
                 las detecta como incompatibles y refetchea
                 una vez (invalidacion no destructiva: sin
                 borrar nada del store ni de IndexedDB). */
              features: payload?.features ?? null,
            },
          },
        })),

      hasValidContents: (scopeKey) => {
        const current = get().contentsByScope?.[scopeKey];

        if (!current) {
          return false;
        }

        return current.version === getLocalDayKey();
      },

      getContentForGame: (scopeKey, gameType) => {
        const scope = get().contentsByScope?.[scopeKey];

        if (!scope) {
          return null;
        }

        if (scope.version !== getLocalDayKey()) {
          return null;
        }

        return scope.data?.[gameType] ?? null;
      },

      clearScopeContents: (scopeKey) =>
        set((state) => {
          const contentsByScope = {
            ...state.contentsByScope,
          };

          delete contentsByScope[scopeKey];

          return {
            contentsByScope,
          };
        }),
    }),
    {
      name: "game-content-store",

      version: GAME_CONTENT_STORE_VERSION,

      /* Solo contentsByScope se persiste. La migracion conserva
         ese contenido y descarta cualquier errorScope heredado
         (un bloqueo 429 antiguo no debe sobrevivir a la recarga). */
      migrate: (persistedState) =>
        migrateGameContentPersistedState(persistedState),

      partialize: (state) => ({
        contentsByScope: state.contentsByScope,
      }),

      onRehydrateStorage: () => (state) => {
        state?.setHydrated();
      },
    },
  ),
);

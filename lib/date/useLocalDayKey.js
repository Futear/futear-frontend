"use client";

import { useEffect, useState } from "react";

import { getLocalDayKey } from "./dayKey";

/* =========================================================
   WATCHER DE CAMBIO DE DIA (singleton compartido)
   =========================================================

   Detecta el paso a la medianoche local del usuario:

   - UN solo setTimeout programado para la proxima medianoche
     local (0h00 del calendario del dispositivo). No hay
     setInterval ni polls con fecha.
   - Sin solicitudes a Railway/Vercel/Mongo/Workers: todo es
     calculo local.
   - Al dispararse, re-programa el siguiente timer (tambien
     cubre cambios de reloj manual del dispositivo).
   - visibilitychange + focus: al volver a la pestaña se
     recalcula de inmediato (cubre suspension del navegador,
     equipos dormidos y cambios de zona horaria del sistema).
   - Si las componentes ocultos: mientras pestaña oculta NO se
     notifica el cambio (por lo tanto no se disparan
     solicitudes de contenido en background). El cambio queda
     diferido y se confirma al volver a visible.
   - Un unico timer compartido por todos los consumidores
     (ref counting); al desmontar el ultimo, se limpia timer
     y listeners.
   ========================================================= */

const subscribers = new Set();

let timerId = null;
let listenersAttached = false;

let currentKey = null;
let currentZone = null;

/* =========================================================
   HELPERS
   ========================================================= */

function resolvedZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}

function msToNextLocalMidnight(reference) {
  const next = new Date(
    reference.getFullYear(),
    reference.getMonth(),
    reference.getDate() + 1,
    0,
    0,
    0,
    0,
  );

  /* Margen minimo: evita un loop sincrono si el reloj se movio. */
  return Math.max(1000, next.getTime() - reference.getTime());
}

function isTabHidden() {
  return typeof document !== "undefined" && document.visibilityState === "hidden";
}

function scheduleTimer() {
  if (timerId !== null) {
    clearTimeout(timerId);
  }

  timerId = setTimeout(() => {
    timerId = null;

    checkDayChange(true);

    /*
     * Siempre re-armar: cubre reloj modificado por el usuario,
     * drift, y el caso en que el commit quedo diferido por
     * pestaña oculta (el proximo tick volvera a intentarlo).
     */
    scheduleTimer();
  }, msToNextLocalMidnight(new Date()));
}

function checkDayChange(fromTimer = false) {
  /* No notificar (ni impulsar re-renders) con la pestaña oculta:
     el cambio queda diferido y se confirma en visibilitychange. */
  if (isTabHidden()) {
    return false;
  }

  const zone = resolvedZone();
  const dayKey = getLocalDayKey();

  if (dayKey === currentKey && zone === currentZone) {
    return true;
  }

  currentKey = dayKey;
  currentZone = zone;

  scheduleTimer();

  for (const notify of subscribers) {
    try {
      notify(dayKey);
    } catch (error) {
      console.error("[useLocalDayKey] subscriber error", error);
    }
  }

  return true;
}

/* =========================================================
   LIFECYCLE
   ========================================================= */

function attach() {
  if (currentKey) {
    return;
  }

  currentKey = getLocalDayKey();
  currentZone = resolvedZone();

  scheduleTimer();

  document.addEventListener("visibilitychange", onVisibilityChange);
  window.addEventListener("focus", onFocus);

  listenersAttached = true;
}

function detach() {
  if (timerId !== null) {
    clearTimeout(timerId);
    timerId = null;
  }

  if (listenersAttached) {
    document.removeEventListener("visibilitychange", onVisibilityChange);
    window.removeEventListener("focus", onFocus);
    listenersAttached = false;
  }

  currentKey = null;
  currentZone = null;
}

function onVisibilityChange() {
  if (document.visibilityState === "visible") {
    checkDayChange(false);
  }
}

function onFocus() {
  checkDayChange(false);
}

export function subscribeToDayKey(notify) {
  attach();

  subscribers.add(notify);

  return () => {
    subscribers.delete(notify);

    if (subscribers.size === 0) {
      detach();
    }
  };
}

/* =========================================================
   HOOK
   ========================================================= */

export function useLocalDayKey() {
  const [dayKey, setDayKey] = useState(() => getLocalDayKey());

  useEffect(() => {
    /*
     * Sincronizacion al montar: SSR pudo renderizar con la zona
     * del servidor; el cliente toma su zona local real.
     */
    setDayKey(getLocalDayKey());

    /* El singleton notifica a este consumidor desde ahora en adelante. */
    return subscribeToDayKey((next) => setDayKey(next));
  }, []);

  return dayKey;
}

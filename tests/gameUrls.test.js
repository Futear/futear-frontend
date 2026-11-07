/**
 * URLs de paginas de juego por scope (global / futcuervo /
 * mundial). buildGameUrl no debe producir barras dobles.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { buildGameUrl } from "@/lib/gameUrl";

/* =========================================================
   GLOBAL
   ========================================================= */

test("global: /games/{gameType} con homeUrl \"/\"", () => {
  assert.equal(
    buildGameUrl({ context: "global", homeUrl: "/", gameType: "wordle-player" }),
    "/games/wordle-player",
  );
  assert.equal(
    buildGameUrl({ context: "global", homeUrl: "/", gameType: "career" }),
    "/games/career",
  );
});

test("competicion global SIN slug real (homeUrl \"/\" o null): /games/{gameType}", () => {
  assert.equal(
    buildGameUrl({ context: "competition", homeUrl: "/", gameType: "wordle-player" }),
    "/games/wordle-player",
  );
  assert.equal(
    buildGameUrl({ context: "competition", homeUrl: null, gameType: "top" }),
    "/games/top",
  );
});

/* =========================================================
   SCOPES: futcuervo (club) y mundial (competicion)
   ========================================================= */

test("club futcuervo: /futcuervo/{gameType} sin doble barra", () => {
  assert.equal(
    buildGameUrl({ context: "club", homeUrl: "/futcuervo", gameType: "career" }),
    "/futcuervo/career",
  );
  assert.equal(
    buildGameUrl({ context: "club", homeUrl: "/futcuervo/", gameType: "shirt" }),
    "/futcuervo/shirt",
  );
});

test("competicion mundial: /mundial/{gameType} sin doble barra", () => {
  assert.equal(
    buildGameUrl({ context: "competition", homeUrl: "/mundial", gameType: "wordle-player" }),
    "/mundial/wordle-player",
  );
  assert.equal(
    buildGameUrl({ context: "competition", homeUrl: "mundial", gameType: "career" }),
    "/mundial/career",
  );
});

/* =========================================================
   NORMALIZACION ROBUSTA
   ========================================================= */

test("normaliza slashes extra en base y gameType", () => {
  assert.equal(
    buildGameUrl({ context: "club", homeUrl: "/futcuervo//", gameType: "/career" }),
    "/futcuervo/career",
  );
  assert.equal(
    buildGameUrl({ context: "global", homeUrl: "/games/", gameType: "/link" }),
    "/games/link",
  );
});

test("string siempre con prefijo / y sin doble barra en ruta completa", () => {
  for (const [input, expected] of [
    [{ context: "global", homeUrl: "/", gameType: "x" }, "/games/x"],
    [{ context: "club", homeUrl: "/futcuervo", gameType: "x" }, "/futcuervo/x"],
    [{ context: "competition", homeUrl: "/mundial", gameType: "x" }, "/mundial/x"],
  ]) {
    const url = buildGameUrl(input);

    assert.ok(url.startsWith("/"), `${url} debe empezar con /`);
    assert.ok(!url.includes("//"), `${url} no debe tener doble barra`);
    assert.equal(url, expected);
  }
});

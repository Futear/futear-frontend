/* =========================================================
   GAME URL BUILDER
   =========================================================
   URLs de paginas de juego del scope:

   - global:       /games/{gameType}
   - club / comp:  /{homeUrl}/{gameType}

   El contenedor de juego recibe homeUrl:
   - global:  "/"
   - scope:   "/{slug}"  (puede ser "/futcuervo", "/mundial")

   buildGameUrl nunca produce barras dobles: si homeUrl llegara
   con sufijo "/" o el gameType con prefijo "/", se normalizan.
   ========================================================= */

export function buildGameUrl({ context = "global", homeUrl = null, gameType }) {
  /*
   * homeUrl "/" o ausente => el juego vive bajo /games (global;
   * algunas competiciones globales reciben "/" como home).
   */
  const base =
    context === "global" || !homeUrl || homeUrl === "/"
      ? "/games"
      : String(homeUrl);

  const cleanBase = base.replace(/^\/+/, "").replace(/\/+$/, "");

  const cleanType = String(gameType || "").replace(/^\/+/, "");

  return `/${cleanBase}/${cleanType}`;
}

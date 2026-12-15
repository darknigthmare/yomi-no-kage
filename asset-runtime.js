(() => {
  "use strict";

  /*
   * Les banques d'animation complètes dépassent la taille d'un déploiement
   * Vercel Hobby. Elles restent versionnées avec le jeu dans GitHub et sont
   * servies depuis un commit immuable en production. En local, les chemins restent
   * inchangés afin que l'édition et les validateurs travaillent sur les sources.
   */
  const releaseRef = "b23e772ff2dbf8a1cc00859261389a0263cdba10";
  const repositoryRoot = `https://raw.githubusercontent.com/darknigthmare/yomi-no-kage/${releaseRef}/`;
  const hostname = typeof location === "object" ? String(location.hostname || "") : "";
  const remoteAssets = /(^|\.)vercel\.app$/i.test(hostname);

  function resolve(path) {
    const value = String(path || "");
    // Les panoramas propres à cette version accompagnent le moteur.
    if (!remoteAssets || !value.startsWith("assets/") || value.startsWith("assets/scenery/")) return value;
    return `${repositoryRoot}${value}`;
  }

  window.KageAssets = Object.freeze({
    releaseRef,
    repositoryRoot,
    compressedRegistry: true,
    remoteAssets,
    resolve,
  });
})();

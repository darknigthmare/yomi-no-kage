"use strict";

// Ces audits repèrent chaque pose par sa place dans la planche d'origine.
// Retirer la retouche des cases (liseré, teinture, agrandissement) leur rend
// ces coordonnées. tools/test-wardrobe-browser.cjs vérifie à part que les
// cases retouchées gardent exactement la même place et la même silhouette.
module.exports = page => page.addInitScript(() => {
  let wardrobe;
  Object.defineProperty(window, "KageWardrobe", {
    get: () => wardrobe,
    set: value => { wardrobe = { ...value, frame: () => null }; },
  });
});

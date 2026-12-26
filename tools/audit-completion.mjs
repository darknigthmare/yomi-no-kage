// Inventaire de la route et du registre livrés. Les tests de jeu sont séparés.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";
import { createHash } from "node:crypto";

const root = fileURLToPath(new URL("../", import.meta.url));
const require = createRequire(import.meta.url);
const { KageLevels: levels } = require("../level-data.js");
const registry = JSON.parse(readFileSync(resolve(root, "assets/modular/registry.json"), "utf8"));
const browser = {};
runInNewContext(readFileSync(resolve(root, "arsenal.js"), "utf8"), { window: browser });
const arsenal = browser.KageArsenal;
const coverage = JSON.parse(execFileSync(process.execPath,
  ["tools/audit-fps-authored-coverage.mjs", "--json", "--check"], { cwd: root, encoding: "utf8" }));
const remaining = new Map(coverage.queue.map(c => [c.id, c.missing.length]));
const roster = new Set(registry.characters.filter(c => c.category !== "player").map(c => c.id));
const missions = levels.campaignFpsMissions;
const mandatory = new Set(missions.flatMap(m => m.rosterIds));
const annexes = levels.annexFpsMissions;
const distribution = m => m.bossRosterId ? [...m.rosterIds, m.bossRosterId] : m.rosterIds;
const annexEnemies = new Set(annexes.flatMap(distribution));
const rescues = levels.rescueFpsMissions;
const rescueEnemies = new Set(rescues.flatMap(distribution));
const encounters = new Set([...mandatory, ...annexEnemies, ...rescueEnemies]);
const duelists = new Set(levels.duelists.map(d => d.id));
const procession = new Set(levels.bossRush.map(boss => boss.id));
const oaths = new Set(levels.oaths.map(boss => boss.id));
const pairs = new Set(levels.alliances.flatMap(a => a.fighters.map(f => f.id)));
const hunts = new Set(levels.hunts.map(h => h.id));
const playable = new Set([...encounters, ...duelists, ...procession, ...oaths, ...pairs, ...hunts]);
const route = levels.campaignRuntime.linearRoute.map(id => levels.areas[id]);
const errors = [];
const percentage = (ready, total) => total ? Math.round(10000 * ready / total) / 100 : 0;
const format = ({ ready, total, percent }) =>
  `${ready}/${total} (${percent.toLocaleString("fr-FR")} %)`;
const views = ids => {
  let missing = 0;
  for (const id of ids) {
    if (!roster.has(id)) errors.push("Identité FPS inconnue " + id);
    missing += roster.has(id) ? (remaining.get(id) || 0) : 6;
  }
  const total = ids.size * 6;
  const ready = total - missing;
  return { ready, total, missing, percent: percentage(ready, total) };
};
// Union des largeurs sur la portion praticable, sans les murs et les
// bâtiments lointains. Deux objets superposés ne comptent qu'une fois.
function roadsideCoverage(areas) {
  let length = 0, empty = 0, longGaps = 0, longest = 0, placements = 0;
  for (const area of areas) {
    let cursor = Math.max(0, area.minX);
    const end = Math.min(area.width, area.maxX);
    length += end - cursor;
    const props = area.props.filter(p => p.depthBias > -35).sort((a, b) => a.x - b.x);
    placements += props.length;
    for (const { x, width } of [...props, { x: end, width: 0 }]) {
      const gap = Math.max(0, Math.min(end, x) - cursor);
      if (gap >= 128) longGaps++;
      longest = Math.max(longest, gap);
      empty += gap;
      cursor = Math.max(cursor, x + width);
      if (cursor >= end) break;
    }
  }
  return { length, placements, percent: percentage(length - empty, length), longGaps, longest };
}
const totals = areas => ({
  zones: areas.length,
  objectives: areas.flatMap(a => a.objectives).length,
  bosses: areas.flatMap(a => a.objectives).filter(o => o.completionMethod === "enemy-death").length,
  targets: areas.flatMap(a => a.objectiveTargets || []).length,
  checkpoints: areas.flatMap(a => a.checkpoints).length,
  fragments: areas.flatMap(a => a.pickups).filter(p => p.kind === "fragment").length,
  placements2D: areas.flatMap(a => a.enemies).length,
  platforms: areas.flatMap(a => a.platforms).length,
  highRoutes: areas.filter(a => a.upperRoute?.length).length,
  highRouteJumps: areas.reduce((n, a) => n + (a.upperRoute?.length || 0), 0),
  rescueRoutes: areas.filter(a => a.rescueRoute?.length).length,
  landscapes: areas.filter(a => a.scenery).length,
  props: areas.flatMap(a => a.props).length,
  supplies: areas.filter(a => a.supply && a.props.some(p => p.id === a.supply.propId)).length,
  propModels: new Set(areas.flatMap(a => a.props.map(p => p.file))).size,
  roadside: roadsideCoverage(areas),
  portals: areas.flatMap(a => a.portals).filter(p => p.id.startsWith("campaign-")).length,
});
const acts = Object.values(levels.campaignActs).sort((a, b) => a.order - b.order).map(act => {
  const areas = route.filter(a => a.actId === act.id);
  const fps = missions.filter(m => m.actId === act.id);
  const counts = totals(areas);
  if (fps.length !== 1 || counts.fragments !== 3 || counts.zones !== act.areaIds.length
      || counts.highRoutes < 2 || counts.landscapes !== counts.zones || counts.supplies !== counts.zones
      || !fps[0].detour?.id || !fps[0].detour.shortcut) {
    errors.push("Contenu incomplet " + act.id);
  }
  return {
    act: act.order, ...counts,
    missions: fps.length, placementsFPS: fps.flatMap(m => m.enemies).length,
    caches: fps.filter(m => m.detour).length,
    shortcuts: fps.filter(m => m.detour?.shortcut).length,
    views: views(new Set(fps.flatMap(m => m.rosterIds))),
  };
});
const checkFile = file => {
  if (file && existsSync(resolve(root, file))) return true;
  errors.push("Fichier absent " + file);
  return false;
};
const baseSideSheets = registry.characters.flatMap(c =>
  registry.fps.animations.map(animation => c.animations[animation])).filter(checkFile).length;
const playerSheets = registry.characters.filter(c => c.category === "player").flatMap(c =>
  registry.fps.animations.map(animation => c.fpsAnimations[animation])).filter(checkFile).length;
const actions = registry.characters.find(c => c.id === "akio").actions;
const playerActions = Object.fromEntries(["side", "fps"].map(view => [view,
  Object.keys(actions[view]).filter(name => checkFile(actions[view][name].sheet))
]));
const sideSheets = baseSideSheets + playerActions.side.length;
const playerPoses = {
  side: (registry.fps.animations.length + playerActions.side.length) * registry.fps.framesPerAnimation,
  fps: (playerSheets + playerActions.fps.length) * registry.fps.framesPerAnimation,
};
const equipment = registry.weapons.filter(w => checkFile(w.file)).length;
const scenery = registry.environments.filter(e => checkFile(e.file)).length;
const panoramas = JSON.parse(readFileSync(resolve(root, "assets/scenery/manifest.json"), "utf8")).images;
for (const image of panoramas) {
  if (!checkFile(image.file)) continue;
  const sha = createHash("sha256").update(readFileSync(resolve(root, image.file))).digest("hex");
  if (image.file !== `assets/scenery/${image.id}.png` || sha !== image.sha256) errors.push(image.file);
}
for (const area of route) {
  const name = area.scenery?.panorama;
  if (name && !panoramas.some(image => image.id === name)) errors.push("Panorama absent " + name);
}
let sheets = 0;
for (const character of registry.characters.filter(c => roster.has(c.id))) {
  for (const direction of registry.fps.directions) {
    const bank = character.fpsDirections?.[direction];
    for (const animation of registry.fps.animations) {
      const file = bank?.animations?.[animation];
      if (!file || !existsSync(resolve(root, file))) errors.push([character.id, direction, animation].join("/"));
      else sheets++;
    }
  }
}
const report = {
  acts, route: totals(route), missions: missions.length,
  annexes: annexes.map(m => ({
    id: m.id, placements: m.enemies.length + Number(Boolean(m.boss)),
    views: views(new Set(distribution(m))),
  })),
  rescues: rescues.map(m => ({
    id: m.id, placements: m.enemies.length, lanterns: m.lanterns.length, views: views(new Set(distribution(m))),
  })),
  rescueViews: views(rescueEnemies),
  annexViews: views(annexEnemies), encounterViews: views(encounters),
  encounterEnemies: [...encounters],
  duels: levels.duelArenas.map(({ label }, index) => {
    const ids = levels.duelists.filter(d => d.arena === index).map(d => d.id);
    return { label, ids, views: views(new Set(ids)) };
  }),
  bossRush: levels.bossRush.map(({ court, id }) => ({
    label: court.label, ids: [id], views: views(new Set([id])),
  })),
  oaths: levels.oaths.map(({ court, id, goal }) => ({
    label: court.label, goal, ids: [id], views: views(new Set([id])),
  })),
  oathViews: views(oaths),
  alliances: levels.alliances.map(({ court, fighters }) => {
    const ids = fighters.map(f => f.id);
    return { label: court.label, ids, views: views(new Set(ids)) };
  }),
  allianceViews: views(pairs),
  hunts: levels.hunts.map(({ court, id }) => ({
    label: court.label, ids: [id], views: views(new Set([id])),
  })),
  huntViews: views(hunts),
  duelViews: views(duelists), bossRushViews: views(procession),
  playableViews: views(playable), playableEnemies: [...playable],
  sideSheets, baseSideSheets, playerSheets, playerActions, playerPoses, scenery, equipment,
  panoramas: panoramas.length, caches: missions.filter(m => m.detour).length,
  shortcuts: missions.filter(m => m.detour?.shortcut).length,
  playableWeapons: arsenal.weapons.filter(w => w.playable).length,
  startingWeapons: arsenal.defaultUnlockedWeapons.length,
  enemies: roster.size, directionBanks: roster.size * registry.fps.directions.length,
  logicalFrames: sheets * registry.fps.framesPerAnimation,
  placementsFPS: missions.flatMap(m => m.enemies).length,
  campaignViews: views(mandatory), rosterViews: views(roster), sheets,
  categoryViews: Object.fromEntries([...new Set(registry.characters.filter(c => roster.has(c.id))
    .map(c => c.category))].map(category => [category, views(new Set(
      registry.characters.filter(c => c.category === category).map(c => c.id)
    ))])),
  campaignEnemies: [...mandatory],
  readyCharacters: coverage.totals.fullCharacters,
  nextCharacters: [...coverage.queue].sort((a, b) => Number(playable.has(b.id)) - Number(playable.has(a.id)))
    .slice(0, 3).map(({ id, name, missing }) => ({ id, name, missing })),
  missingByMission: [...missions, ...annexes, ...rescues].map(m => ({
    id: m.id, enemies: distribution(m).filter(id => remaining.has(id)),
  })),
};
if (report.rosterViews.ready !== coverage.totals.verifiedAuthoredAtlas
    || report.readyCharacters !== registry.fps.authoredDirectionalCharacters) {
  errors.push("Registre et sources incompatibles");
}
const strictCampaign = process.argv.includes("--validate-campaign-art");
const strictMissions = process.argv.includes("--validate-mission-art");
const strictPlayable = process.argv.includes("--validate-playable-art");
if ((strictCampaign || process.argv.includes("--require-campaign-art")) && report.campaignViews.missing) {
  errors.push(`Vues manquantes pour la campagne : ${report.campaignViews.missing}`);
}
if (strictPlayable && report.playableViews.missing) {
  errors.push(`Vues manquantes dans les missions et les épreuves du refuge : ${report.playableViews.missing}`);
}
if (strictMissions && report.encounterViews.missing) {
  errors.push(`Vues manquantes dans les missions FPS : ${report.encounterViews.missing}`);
}
if (errors.length) throw Error(errors.join("\n"));
if (strictCampaign || strictMissions || strictPlayable) {
  const selected = strictPlayable ? report.playableEnemies
    : strictMissions ? report.encounterEnemies : report.campaignEnemies;
  const python = process.env.PYTHON || (process.platform === "win32" ? "py" : "python3");
  const validation = JSON.parse(execFileSync(python, [
    "tools/validate-fps-authored-directions.py",
    ...selected.flatMap(id => ["--only", id]),
  ], { cwd: root, encoding: "utf8", maxBuffer: 8 * 1024 * 1024 }));
  if (validation.status !== "PASS" || validation.summary.charactersReady !== selected.length) {
    throw Error("Contrôle strict des personnages incomplet");
  }
  report.strictValidation = validation.summary;
}
if (process.argv.includes("--json")) {
  console.log(JSON.stringify(report, null, 2));
} else {
  const table = [...acts, {
    act: "Total", ...report.route, missions: report.missions,
    placementsFPS: report.placementsFPS, views: report.campaignViews,
  }];
  console.log("| Acte | Zones | Objectifs | Foyers | Boss ciblés | Fragments | Ennemis 2D | Missions FPS | Ennemis FPS | Vues dessinées |");
  console.log("|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|");
  for (const a of table) {
    console.log(`| ${a.act} | ${a.zones} | ${a.objectives} | ${a.checkpoints} | ${a.bosses} | ${a.fragments} | ${a.placements2D} | ${a.missions} | ${a.placementsFPS} | ${format(a.views)} |`);
  }
  console.log("\nLes placements comptent chaque apparition. Le total des vues déduplique les personnages entre missions.");
  console.log(`Annexes — ${annexes.length} missions, ${report.annexes.reduce((sum, m) => sum + m.placements, 0)} apparitions, ${format(report.annexViews)} vues dessinées.`);
  console.log(`Sauvetages — ${rescues.length} missions, ${rescues.flatMap(m => m.enemies).length} apparitions, ${rescues.flatMap(m => m.lanterns).length} lanternes, ${format(report.rescueViews)} vues dessinées.`);
  console.log(`Ensemble des missions FPS — ${encounters.size} personnages, ${format(report.encounterViews)} vues dessinées.`);
  console.log(`Défi des treize — ${report.duels.length} arènes, ${duelists.size} adversaires, ${format(report.duelViews)} vues dessinées.`);
  console.log(`La procession des six — ${report.bossRush.length} arènes, ${procession.size} boss, ${format(report.bossRushViews)} vues dessinées.`);
  console.log(`Serments de minuit — ${report.oaths.length} arènes, ${oaths.size} boss, ${format(report.oathViews)} vues dessinées.`);
  console.log(`Les cinq alliances — ${report.alliances.length} arènes, ${pairs.size} boss, ${format(report.allianceViews)} vues dessinées.`);
  console.log(`Chasse aux géants — ${report.hunts.length} arènes réutilisées, ${hunts.size} géants, ${format(report.huntViews)} vues dessinées.`);
  console.log(`Missions et épreuves du refuge — ${playable.size} personnages, ${format(report.playableViews)} vues dessinées.`);
  console.log(`2D — ${sideSheets} planches de personnages, ${scenery} éléments de décor. Akio dispose aussi de ${playerSheets} planches FPS de base.`);
  const { props, propModels, roadside } = report.route;
  console.log(`Réserves — ${report.route.supplies}/${route.length} zones, ${route.filter(a => a.supply?.kind === "health").length} soins et ${route.filter(a => a.supply?.kind === "ammo").length} recharges.`);
  console.log(`Décors 2D — ${props} placements, ${propModels} modèles. Hors fonds, ${roadside.placements} objets couvrent ${roadside.percent.toLocaleString("fr-FR")} % de la route. ${roadside.longGaps} intervalles libres d’au moins 128 px, maximum ${roadside.longest} px.`);
  console.log(`Akio — ${playerPoses.side} poses en 2D et ${playerPoses.fps} en FPS, dont ${playerActions.side.length} et ${playerActions.fps.length} actions spécialisées respectivement.`);
  console.log(`Exploration — ${report.route.platforms} plateformes, ${report.route.highRoutes} parcours de fragments (${report.route.highRouteJumps} sauts) et ${report.route.rescueRoutes} accès aux sauvetages, ${report.panoramas} panoramas supplémentaires, ${report.caches} caches et ${report.shortcuts} raccourcis FPS.`);
  console.log(`Dōjō — ${report.playableWeapons} entrées jouables, dont ${report.startingWeapons} au départ. Le catalogue graphique recense ${equipment} sprites d’équipement.`);
  console.log(`\nBestiaire entier — ${sheets} planches FPS présentes, ${format(report.rosterViews)} vues non latérales dessinées et ${report.rosterViews.missing} manquantes.`);
  const families = { legacy: "Historiques", regular: "Ordinaires", special: "Spéciaux", miniboss: "Sous-boss", boss: "Boss", giant: "Géants" };
  for (const [family, counts] of Object.entries(report.categoryViews)) {
    if (counts.missing) console.log(`  ${families[family] || family} — ${format(counts)} vues dessinées, ${counts.missing} à produire.`);
  }
  if (report.nextCharacters.length) {
    console.log("Prochains personnages à illustrer — " + report.nextCharacters.map(c => c.name).join(", ") + ".");
  }
  if (report.strictValidation) console.log(`Contrôle strict réussi pour ${report.strictValidation.charactersReady} personnages et ${report.strictValidation.logicalFramesChecked} poses.`);
}

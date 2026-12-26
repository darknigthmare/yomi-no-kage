"use strict";

// node tools/test-local-impacts-browser.cjs http://127.0.0.1:8765/
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

async function anchors() {
  const { ctx, game: g, enterFps, currentMission, modularRoster, requestBitmap, animationSetForRosterEntry,
    fpsAnimationSetForRosterEntry, opaqueAnimationFrameBounds, footMargin, drawWornArmor,
    reactionPose, impactSocket, projectRoomFragment, ENEMY_HURT_RENDER_SCALE } = impactProbe;
  const stats = { anchors: 0, stages: 0, maxOffset: 0, maxAngle: 0 };
  const views = ["side", "front", "front-left", "left", "back-left", "back", "back-right", "right", "front-right"];
  enterFps(11, false);
  const m = currentMission();
  g.fps.zBuffer.fill(100);
  g.settings.reducedMotion = false;
  const yaw = 0.37;
  Object.assign(m.player, { angle: yaw, x: 2, y: 1.8 });
  for (const id of impactProbe.PLATED_FIGHTERS) {
    const row = modularRoster.characters.find(r => r.id === id);
    for (const view of views) {
      const fps = view !== "side";
      const direction = fps && KageLevels.fpsArtDirection(id, view);
      const rear = !fps || direction.startsWith("back");
      const set = fps ? fpsAnimationSetForRosterEntry(row, direction) : animationSetForRosterEntry(row);
      const e = { modularEntry: row, hp: 15, maxHp: 15, facing: 1,
        x: fps ? m.player.x + Math.cos(yaw) * 2 : 312, y: fps ? m.player.y + Math.sin(yaw) * 2 : 230,
        w: 16, h: 40, reaction: { time: g.elapsed - 0.09, duration: 0.3, strength: 0.8, side: 1 } };
      for (const animation of ["idle", "move", "attack", "hurt"]) {
        const image = requestBitmap(set[animation]);
        await image.decode();
        const scale = !fps && animation === "hurt" ? ENEMY_HURT_RENDER_SCALE : 1;
        const height = fps ? 205 : 66, width = fps ? 154 : 66 * image.naturalWidth / (6 * image.naturalHeight);
        for (let frame = 0; frame < 6; frame++) {
          const bounds = opaqueAnimationFrameBounds(set, animation, frame);
          const margin = footMargin(image, bounds, height * scale);
          const mirror = frame % 2 === 0;
          const signals = [new Set(), new Set()];
          for (let state = 0; state < 3; state++) {
            e.armGuard = e.legGuard = state;
            ctx.resetTransform();
            ctx.clearRect(0, 0, 640, 360);
            const motion = reactionPose(e, 320, 270, height, fps, frame);
            ctx.translate(320, 270 + margin);
            ctx.scale(mirror ? -scale : scale, scale);
            const matrix = ctx.getTransform();
            drawWornArmor(e, set, animation, frame, width, height, rear, mirror, margin, fps ? 2 : 0, motion);
            for (let leg = 0; leg <= 1; leg++) {
              const label = [id, view, animation, frame, state, leg].join(" ");
              const anchor = leg ? bounds.thigh : bounds.shoulder;
              const desired = matrix.transformPoint({
                x: Math.round(((rear ? anchor.rearX : anchor.x) - 0.5) * width),
                y: Math.round((anchor.y - 1) * height),
              });
              const socket = impactSocket(e, leg, fps ? m : null);
              const point = fps ? projectRoomFragment(socket.origin, m.player) : socket.origin;
              const error = Math.hypot(point.x - desired.x, point.y - desired.y);
              if (!(error < 0.01)) throw Error(label + " écart de raccord " + error);
              stats.maxOffset = Math.max(stats.maxOffset, error);
              const tilt = rear ? anchor.rearTilt : anchor.tilt;
              const end = matrix.transformPoint({ x: -Math.sin(tilt), y: Math.cos(tilt) });
              const err = Math.abs(Math.atan2(matrix.e - end.x, end.y - matrix.f) - socket.angle);
              if (!(err < 1e-6)) throw Error(label + " axe de la pièce " + err);
              stats.maxAngle = Math.max(stats.maxAngle, err);
              // Contrôler le contenu du canevas, pas uniquement ses coordonnées.
              const radius = fps ? 14 : 4;
              const data = ctx.getImageData(Math.round(point.x) - radius, Math.round(point.y) - radius,
                2 * radius, 2 * radius).data;
              const signal = data.reduce((sum, v, i) => sum + v * (1 + i % 13), 0);
              if (!signal) throw Error(label + " repère invisible");
              signals[leg].add(signal);
              stats.anchors++;
            }
          }
          if (signals.some(s => s.size !== 3)) throw Error(id + " états visuellement confondus");
          stats.stages += 2;
        }
      }
    }
  }
  ctx.resetTransform();
  return stats;
}

function simulate(dt) {
  const { ctx, game: g, enterFps, currentMission, setCurrentSideArea, hitEnemy, impactSocket,
    armorFinish, modularRoster, reactionPose, advanceProjection, updateLooseArmor, updateParticles, drawGuardNotice,
    applyAuthoredCombatStats: combatStats, sideEnemyCombatProfile, fpsEnemyCombatProfile } = impactProbe;
  const check = (v, msg) => { if (!v) throw Error(msg); };
  const output = { dt, tracks: 0, pressure: 0, marks: 0, debris: 0, landings: 0, blocked: 0 };
  for (const fps of [false, true]) {
    if (fps) enterFps(11, false);
    else {
      g.mode = "side";
      setCurrentSideArea("castle-armory", null, true);
    }
    const m = fps ? currentMission() : null, area = m || g.side, p = area.player;
    if (!fps) {
      const post = area.post;
      area.post = { x: 320, state: "open" };
      ctx.resetTransform();
      ctx.clearRect(0, 0, 640, 360);
      drawGuardNotice({ guardNotice: { label: "BRAS AFFAIBLI", end: g.elapsed + 1 } }, 320, 233);
      const visible = y => ctx.getImageData(314, y, 13, 14).data.some((v, i) => i % 4 !== 3 && v > 0);
      check(visible(201) && !visible(219), "indication recouverte par un poste");
      area.post = post;
    }
    const source = area.enemies.find(a => !a.boss && armorFinish(a));
    const profile = e => combatStats(e, fps ? fpsEnemyCombatProfile(e) : sideEnemyCombatProfile(e));
    const fixture = (id, reducedMotion, blocked = false) => {
      g.settings.reducedMotion = reducedMotion;
      const x = fps ? (blocked ? 6.56 : 4.5) : (blocked ? 340 : 480);
      const e = { ...source, ai: { ...source.ai }, x, y: fps ? 2.5 : 300 - source.h,
        modularEntry: modularRoster.characters.find(r => r.id === id), hp: 100, maxHp: 100,
        attack: 0, armGuard: 0, legGuard: 0, posture: 0, maxPosture: 500, behaviorFamily: "melee" };
      area.enemies = [e];
      if (fps) Object.assign(p, { x: x - 1.6, y: 2.5, angle: 0 });
      else {
        p.x = x - 40;
        area.litPlatforms = blocked ? [{ x: 368, y: 271, w: 42, h: 29, ownerPropId: "test" }] : [];
      }
      area.particles.length = g.looseArmor.length = 0;
      return e;
    };
    for (const id of ["mb-10-forgeron-hibana", "new-modern-riot-host", "new-cyber-oni-frame"]) {
      for (const reduced of [false, true]) {
        const e = fixture(id, reduced);
        const initial = profile(e), score = g.score;
        const strike = (leg, pressure, expected) => {
          const before = e.posture;
          const { origin } = impactSocket(e, leg, m);
          hitEnemy(e, 1, { mode: g.mode, direction: 1, ranged: leg, heavy: !leg, postureDamage: pressure });
          check(e.posture - before === expected, "pression sur la mauvaise pièce " + id + " " + e.posture);
          check(g.hitConfirmPoint.x === origin.x && g.hitConfirmPoint.y === origin.y, "coup mal centré");
          check(e.reaction.leg === leg, "réaction du mauvais membre");
          output.pressure++;
        };
        strike(false, 10, 10);
        check(e.armGuard === 1 && !e.legGuard && profile(e).recovery === initial.recovery, "pièce seule");
        strike(true, 10, 10);
        check(e.legGuard === 1 && profile(e).speed === initial.speed, "cuissard seul");
        strike(false, 10, 12);
        check(e.postureDelay === 1.45 && e.guardNotice.opening && e.armGuard === 2, "ouverture");
        strike(false, 10, 10);
        check(e.postureDelay === 1.15 && e.legGuard === 1, "bonus répété");
        strike(true, 60, 66);
        strike(true, 10, 10);
        check(e.hp === 94 && g.score === score + 150, "inflation des dégâts ou récompenses");
        check(profile(e).speed === initial.speed * 0.72 && profile(e).recovery === initial.recovery + 0.16,
          "blessures indépendantes");
        check(g.looseArmor.length === 2 && !area.particles.some(a => a.kind === "blood"), "débris");
        check(reduced ? !area.particles.length : area.particles.some(a => a.kind === "lace"), "liens épars");
        for (let t = 0; t <= 1.6; t += dt) {
          g.elapsed += dt;
          updateLooseArmor(dt);
          updateParticles(area.particles, dt);
          for (const plate of g.looseArmor) for (const a of plate.parts) {
            check(a.z >= a.floor && (!fps || a.z <= 1), "surface franchie");
            if (reduced) check(a.rest && !a.bounces, "rebond en mouvement réduit");
            output.debris++;
          }
          if (!fps) check(!area.particles.some(a => a.kind === "lace" && a.y > 300), "lien sous le sol");
        }
        e.ai.moveVelocity = 1;
        const poses = [];
        for (let i = 0; i < 6; i++) {
          ctx.resetTransform();
          reactionPose(e, 320, 270, 120, fps, i);
          const mat = ctx.getTransform();
          const point = mat.transformPoint({ x: 300, y: 270 });
          check(Math.hypot(point.x - 300, point.y - 270) < 1e-6, "boiterie non ancrée");
          if (reduced) check(mat.isIdentity, "inclinaison en mouvement réduit");
          poses.push(mat.d);
          output.marks++;
        }
        check(reduced || Math.max(...poses) - Math.min(...poses) > 0.08, "appuis symétriques");
        output.tracks++;
      }
    }
    const inertia = [];
    for (const id of ["mb-10-forgeron-hibana", "new-modern-riot-host", "new-cyber-oni-frame"]) {
      for (const blocked of [false, true]) {
        const e = fixture(id, false, blocked);
        hitEnemy(e, 1, { heavy: true, charged: true, direction: 1 });
        const f = e.flight;
        check(g.looseArmor[0].parts.length === 3 && e.armGuard === 2, "coup chargé");
        if (!blocked) inertia.push(Math.abs(g.looseArmor[0].parts[0].spin));
        let turn = 0;
        for (let t = 0; t < 0.6 && e.flight; t += dt) {
          g.elapsed += dt;
          advanceProjection(e, dt, m);
          ctx.resetTransform();
          reactionPose(e, 320, 270, 120, fps);
          const matrix = ctx.getTransform();
          check(Number.isFinite(matrix.f), "rotation non finie");
          turn = Math.max(turn, Math.abs(matrix.b));
        }
        check(!e.flight && e.reaction.landing && turn > 0.1, "réception");
        check(!!f.blocked === blocked, "obstacle " + fps + " " + id);
        if (blocked) {
          check(f.collisionTime > 0 && e.guardNotice.label === "SONNÉ", "pas de choc à la paroi");
          output.blocked++;
        }
        output.landings++;
      }
    }
    check(inertia[1] < inertia[2] && inertia[2] < inertia[0], "inertie des matériaux");
    const free = fixture("mb-18-onmyoji-renard", false);
    hitEnemy(free, 1, { heavy: true, direction: 1, postureDamage: 10 });
    check(!g.looseArmor.length && free.armGuard === 2 && free.posture === 10, "plaque fictive");
  }
  return output;
}

(async () => {
  const executablePath = process.env.CHROMIUM_PATH || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined);
  const browser = await chromium.launch({ executablePath });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(() => { window.requestAnimationFrame = () => 1; });
    await page.route(/\/game\.js(\?|$)/, async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace("window.KageGame =", `
        window.impactProbe = { get game() { return game; }, ctx, currentMission, enterFps, setCurrentSideArea,
          PLATED_FIGHTERS, modularRoster, requestBitmap, animationSetForRosterEntry, fpsAnimationSetForRosterEntry,
          opaqueAnimationFrameBounds, footMargin, drawWornArmor, reactionPose, impactSocket, projectRoomFragment,
          ENEMY_HURT_RENDER_SCALE, hitEnemy, armorFinish, advanceProjection, updateLooseArmor, updateParticles, drawGuardNotice,
          sideEnemyCombatProfile, fpsEnemyCombatProfile, applyAuthoredCombatStats };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    for (const dt of [0.033, 1 / 60]) {
      await page.goto(process.argv[2] || "http://127.0.0.1:8765/", { timeout: 90000 });
      await page.waitForFunction(() => window.impactProbe?.modularRoster.ready, null, { polling: 100, timeout: 90000 });
      await page.evaluate(() => KageGame.start());
      if (dt === 0.033) {
        const stats = await page.evaluate(anchors);
        assert.equal(stats.stages, 21 * 9 * 4 * 6 * 2);
        assert.equal(stats.anchors, stats.stages * 3);
        console.log("Repères et axes", stats);
      }
      const result = await page.evaluate(simulate, dt);
      assert.equal(result.tracks, 12);
      assert.equal(result.pressure, 72);
      assert.equal(result.blocked, 6);
      assert.equal(result.landings, 12);
      assert.deepEqual(errors, []);
      console.log("Impacts et protections", result);
    }
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });

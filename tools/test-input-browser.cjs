"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

async function exercise() {
  const { debug, getState } = KageGame;
  await KageGame.start();
  const failures = [];
  const check = (ok, label) => { if (!ok) failures.push(label); };
  const key = (type, key, code) => window.dispatchEvent(new KeyboardEvent("key" + type, { key, code }));
  const right = document.querySelector('[data-input="right"]');
  const guard = document.querySelector("#touch-guard");
  const look = document.querySelector("#touch-look");
  // Les pointeurs synthétiques ne sont pas capturables dans Chromium.
  for (const button of [right, guard, look]) button.setPointerCapture = () => {};
  const touch = (element, type, pointerId, clientX = 0) => {
    element.dispatchEvent(new PointerEvent(type, { pointerType: "touch", pointerId, clientX }));
  };
  check(KageControls.translate('"', "Digit3") === "3", "AZERTY · projectile alternatif");
  key("down", "é", "Digit2");
  key("up", "2", "Digit2");
  check(getState().activeWeaponSlot === "secondary", "AZERTY · é");
  key("down", "&", "Digit1");
  key("up", "&", "Digit1");
  check(getState().activeWeaponSlot === "primary", "AZERTY · &");
  touch(right, "pointerdown", 1);
  touch(right, "pointerdown", 2);
  touch(right, "pointercancel", 1);
  check(right.classList.contains("pressed") && debug.step(0.05).player2d.vx > 0, "deux doigts");
  key("down", "d", "KeyD");
  touch(right, "lostpointercapture", 2);
  debug.setPlayer2d({ vx: 0 });
  check(debug.step(0.05).player2d.vx > 0, "touche maintenue après le doigt");
  touch(right, "pointerdown", 3);
  key("up", "d", "KeyD");
  debug.setPlayer2d({ vx: 0 });
  check(debug.step(0.05).player2d.vx > 0, "doigt maintenu après la touche");
  key("down", "u", "KeyU");
  touch(guard, "pointerdown", 4);
  touch(guard, "pointerup", 4);
  debug.setPlayerCombat({ guardTimer: 0 });
  check(getState().guarding, "maintien de garde au clavier");
  key("up", "u", "KeyU");
  check(!getState().guarding, "fin de garde");
  KageGame.pause();
  check(!right.classList.contains("pressed"), "direction visuelle en pause");
  KageGame.pause();
  check(debug.step(0.1).player2d.vx === 0, "arrêt à la reprise");

  debug.setMode("fps");
  debug.clearFps();
  for (let i = 0; i < 4; i++) debug.step(0.25);
  touch(look, "pointerdown", 5, 100);
  touch(look, "pointerdown", 6, 250);
  touch(look, "pointerup", 6);
  const before = getState().playerFps.angle;
  touch(look, "pointermove", 5, 130);
  check(before !== getState().playerFps.angle, "premier doigt de visée");
  window.dispatchEvent(new Event("blur"));
  check(getState().status === "paused" && !look.classList.contains("looking"), "perte de focus");
  KageGame.pause();

  // Le déplacement en diagonale est orienté dans la longueur du couloir.
  debug.setFpsPlayer({ x: 2.5, y: 1.5, angle: -Math.PI / 4 });
  key("down", "w", "KeyW");
  key("down", "d", "KeyD");
  const x = debug.step(0.1).playerFps.x;
  check(Math.abs(x - 2.725) < 1e-6, "vitesse diagonale FPS");
  key("down", "h", "KeyH");
  check(Math.abs(getState().playerFps.x - x - 0.76) < 1e-6, "portée d’esquive diagonale");
  for (const name of ["w", "d", "h"]) key("up", name, "Key" + name.toUpperCase());
  debug.setPlayerCombat({ dodgeCooldown: 0, dodgeTimer: 0 });
  debug.setFpsPlayer({ x: 2.5, y: 1.5, angle: 0 });
  key("down", "ArrowUp", "ArrowUp");
  key("down", "h", "KeyH");
  check(getState().playerFps.x > 3, "esquive avant avec la flèche");

  KageGame.pause();
  const pad = { index: 0, mapping: "standard", axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) };
  let connected = true;
  Object.defineProperty(navigator, "getGamepads", { value: () => connected ? [pad] : [] });
  const now = performance.now();
  pad.buttons[13].pressed = true;
  KageControls.poll(now, false);
  const focused = document.activeElement;
  KageControls.poll(now + 600, false);
  check(focused !== document.body && document.activeElement === focused, "double sélection après une image lente");
  pad.buttons[13].pressed = false;
  pad.axes[2] = 0.23;
  KageControls.reset();
  KageControls.poll(now + 620, true);
  KageControls.poll(now + 640, true);
  check(KageControls.turn() === 0, "rotation résiduelle de la manette");
  pad.axes[2] = 0;
  KageControls.poll(now + 660, true);
  pad.axes[2] = 0.9;
  KageControls.poll(now + 680, true);
  check(KageControls.turn() > 0, "reprise de la visée après retour au neutre");
  connected = false;
  KageControls.poll(now + 700, true, null, null, KageControls.reset);
  connected = true;
  KageControls.poll(now + 720, true);
  check(KageControls.turn() === 0, "stick incliné pendant une reconnexion");
  return failures;
}

async function test() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined) });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/");
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready);
    assert.deepEqual(await page.evaluate(exercise), []);
    assert.deepEqual(errors, []);
    console.log("OK — clavier AZERTY, tactile multipoint, garde, manette et diagonales FPS");
  } finally {
    await browser.close();
  }
}
test().catch(error => { console.error(error); process.exitCode = 1; });

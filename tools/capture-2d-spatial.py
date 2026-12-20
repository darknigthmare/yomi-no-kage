#!/usr/bin/env python3
"""Capture three native 2D views per area and test campaign jumps in Chromium.

Requires the Python Playwright package and either system Chromium or the
Playwright Chromium install. Run from any directory. No existing game profile,
external web server, devtools port or write to level-data.js is needed.
"""

import argparse
import base64
import shutil
import tempfile
from functools import partial
from html import escape
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from time import monotonic

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[1]
VIEWS = ("début", "milieu", "fin")


class GameHandler(SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass


# Inspect the actual source crop on the game canvas. The two sides of the
# transit gate must both survive the transparent gap between them.
INSPECT = """() => {
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (image, ...args) {
        const source = image.kageScenerySource || image;
        if (this.canvas.id === 'game-canvas' && source.src?.includes('/transit-access-gate.png')) {
            if (args.length === 8 && args[2] < source.naturalWidth * .9)
                throw Error('Portique de transit incomplet');
            window.transitDrawn = true;
        }
        return draw.call(this, image, ...args);
    };
}"""


# Frame the beginning, middle and end with the usual camera clamp. Restore
# Akio to an authored spawn while paused so the synthetic camera placement
# cannot put him inside a guard and hide both silhouettes in the capture.
POSITION = """([id, section]) => {
    const area = KageLevels.areas[id];
    const canvas = document.querySelector('#game-canvas');
    const width = canvas.width / canvas.getContext('2d').getTransform().a;
    const minCam = area.cameraMinX || 0;
    const cam = Math.round(minCam + (area.width - width - minCam) * section / 2);
    const x = Math.round(cam + width * 0.32);
    window.transitDrawn = false;
    const spawn = Symbol();
    area.spawns[spawn] = {x};
    try {
        const state = KageGame.debug.setSideArea(id, spawn);
        if (state.sideAreaId !== id || state.mode !== 'side'
            || state.status !== 'paused' || state.player2d.x !== x)
            throw Error("Échec du placement dans " + id);
        const entry = ['campaignWest', 'checkpoint', 'campaignEast'][section];
        const actor = area.spawns[entry];
        if (!actor || actor.x < cam || actor.x + state.player2d.w > cam + width)
            throw Error("Apparition hors champ dans " + id + " / " + entry);
        KageGame.debug.setPlayer2d(actor);
    } finally {
        delete area.spawns[spawn];
    }
    return [cam, width];
}"""


# Search for jumps between already accessible surfaces. The debug placement
# skips the walk to takeoff and clearSide disables combat. Keyboard input,
# gravity, collision and landing are handled by the real game update loop.
CHECK_JUMPS = """async ([areas, dt]) => {
    await KageGame.start();
    const {debug} = KageGame;
    const key = (key, down) => window.dispatchEvent(
        new KeyboardEvent(down ? 'keydown' : 'keyup', {key}));
    const landed = (hero, target) => hero.grounded && hero.y + hero.h === target.y
        && hero.x + hero.w > target.x && hero.x < target.x + target.w;

    // Start on the road and use normal movement for the entire detour.
    // No repositioning between takeoffs, no sprint and no forced pickups.
    function followRoute(area) {
        const entrance = area.portals.find(p => p.rescue);
        const route = (area.rescueRoute || area.upperRoute).map(id => area.platforms.find(p => p.id === id));
        const reward = area.pickups.find(p => p.kind === 'fragment');
        let entered = false;
        const waiting = () => entrance ? !entered : debug.areaSnapshot().remainingPickupIds.includes(reward.id);
        if (!entrance && (!route.some(p => p.id === reward?.platformId) || !waiting()))
            throw Error('Fragment absent du détour ' + area.id);
        const sign = Math.sign(route.at(-1).x - route[0].x);
        const arrow = sign > 0 ? 'ArrowRight' : 'ArrowLeft';
        const edge = p => sign > 0 ? p.x + p.w : -p.x;
        const center = p => sign * (p.x + p.w / 2);
        const ground = area.groundSegments[0].y;
        const start = center(route[0]) - (route[0].w < 30 ? 40 : 48);
        let hero = KageGame.getState().player2d;
        const stand = x => debug.setPlayer2d({x: sign * x - hero.w / 2, y: ground - hero.h,
            vx: 0, vy: 0, grounded: true});
        const tick = () => { hero = debug.step(dt).player2d; };
        // The entire stretch must also be walkable at street level without
        // collecting the optional fragment or requiring a jump.
        stand(start);
        tick();
        key(arrow, true);
        const end = edge(route.at(-1));
        for (let t = 0; t < 15 && center(hero) < end; t += dt) {
            tick();
            if (entrance && KageGame.getState().nearbyPortal === entrance.id)
                throw Error('Entrée accessible depuis la rue dans ' + area.id);
            if (!hero.grounded || hero.y + hero.h !== ground)
                throw Error('Rupture du sol dans ' + area.id);
        }
        key(arrow, false);
        if (center(hero) < end || !waiting())
            throw Error('Sol bloqué ou fragment accessible depuis la rue dans ' + area.id);
        stand(start);
        tick();
        for (const [index, target] of route.entries()) {
            key(arrow, true);
            if (index) {
                const prev = route[index - 1];
                const takeoff = Math.min(edge(prev) - 8, Math.max(center(prev), center(target) - 65));
                for (let n = 0; n < 120 && center(hero) < takeoff; n++) tick();
                if (!landed(hero, prev)) throw Error('Appui perdu sur ' + prev.id);
            }
            key(' ', true);
            key(' ', false);
            for (let n = 0; n < 85; n++) {
                tick();
                if (target.w > 30 && center(hero) > edge(target) - 25) key(arrow, false);
                if (hero.grounded) break;
            }
            if (!landed(hero, target)) throw Error('Saut manqué vers ' + target.id);
            key(arrow, false);
        }
        key(arrow, true);
        for (let n = 0; n * dt < 8 && hero.y + hero.h !== ground; n++) {
            if (entrance && KageGame.getState().nearbyPortal === entrance.id) entered = true;
            tick();
        }
        if (entrance && !entered) throw Error('Entrée haute inaccessible dans ' + area.id);
        key(arrow, false);
        if (!hero.grounded || hero.y + hero.h !== ground || waiting())
            throw Error('Retour au sol avec fragment non vérifié dans ' + area.id);
        return route;
    }

    function land(x, y, target) {
        const {w, h} = KageGame.getState().player2d;
        debug.setPlayer2d({x: x - w / 2, y: y - h, vx: 0, vy: 0, grounded: true});
        const start = debug.step(dt).player2d;
        if (!start.grounded || start.y + h !== y) return false;
        const direction = x + w / 2 < target.x ? 'ArrowRight'
            : x - w / 2 > target.x + target.w ? 'ArrowLeft' : null;
        if (direction) key(direction, true);
        key(' ', true);
        key(' ', false);
        let hero = debug.step(dt).player2d;
        if (hero.vy >= 0) throw Error('Saut non déclenché vers ' + target.id);
        for (let tick = 1; tick < 60 && !hero.grounded; tick++)
            hero = debug.step(dt).player2d;
        if (direction) key(direction, false);
        return landed(hero, target);
    }
    function canJump(from, to) {
        if (from.y - to.y > 48 || from.y < to.y) return false;
        const left = Math.max(from.x, to.x);
        const right = Math.min(from.x + from.w, to.x + to.w);
        if (left - right > 85) return false;
        // Edge takeoffs cover the stacked steps of the castle staircases.
        const starts = left < right
            ? [(left + right) / 2, left + 1, right - 1, left - 3, right + 3, left - 5, right + 5]
            : [from.x < to.x ? right - 2 : left + 2];
        return starts.some(x => x >= from.x - 4 && x <= from.x + from.w + 4
            && land(x, from.y, to));
    }
    let count = 0;
    const detours = new Map(), rescues = new Set();
    let fragments = 0;
    for (const id of areas) {
        debug.setSideArea(id);
        debug.clearSide();
        const area = KageLevels.areas[id];
        const reached = [...area.groundSegments];
        const pending = new Set(area.platforms);
        if (area.upperRoute || area.rescueRoute) {
            for (const surface of followRoute(area)) {
                reached.push(surface);
                pending.delete(surface);
                count++;
            }
            if (area.rescueRoute) rescues.add(area.actId);
            else detours.set(area.actId, (detours.get(area.actId) || 0) + 1);
        }
        while (pending.size) {
            const previousSize = pending.size;
            for (const target of pending) {
                if (!reached.some(source => canJump(source, target))) continue;
                reached.push(target);
                pending.delete(target);
                count++;
            }
            if (previousSize === pending.size)
                throw Error(id + ' sauts non vérifiés : ' + [...pending].map(p => p.id));
        }
        // The long routes already collected their reward via keyboard input.
        // For the other fragments, check pickup from the accessible deck.
        for (const item of area.pickups.filter(p => p.kind === 'fragment')) {
            const deck = reached.find(p => p.id === item.platformId);
            if (!deck || Math.abs(item.x - deck.x - deck.w / 2) > .5 || item.y !== deck.y - 20)
                throw Error('Fragment décalé dans ' + id);
            if (debug.areaSnapshot().remainingPickupIds.includes(item.id)) {
                const {w, h} = KageGame.getState().player2d;
                debug.setPlayer2d({x: item.x - w / 2, y: deck.y - h, vx: 0, vy: 0, grounded: true});
                if (!landed(debug.step(dt).player2d, deck)
                    || debug.areaSnapshot().remainingPickupIds.includes(item.id))
                    throw Error('Fragment inaccessible sur ' + deck.id);
            }
            fragments++;
        }
    }
    KageGame.pause();
    return [count, [...detours.values()], rescues.size, fragments];
}"""


def capture(page, directory, area_id, section, pending, failures):
    cam, width = page.evaluate(POSITION, [area_id, section])
    # Renders can request further bitmaps once the first lazy layers resolve.
    # Require two subsequent frames with the same counter and an idle network.
    deadline = monotonic() + 15
    while monotonic() < deadline:
        ready = page.evaluate("""async () => {
            const tick = () => new Promise(requestAnimationFrame);
            await tick();
            const count = KageGame.debug.assetLoadMetrics().requested;
            await tick();
            await tick();
            const {requested, loaded, failed} = KageGame.debug.assetLoadMetrics();
            if (failed) throw Error('Échec de chargement de ' + failed + ' images');
            return count > 0 && count === requested && requested === loaded;
        }""")
        if failures:
            raise RuntimeError(f"{area_id} / {VIEWS[section]}: {failures}")
        if ready and not pending:
            break
    else:
        raise TimeoutError(f"{area_id}: {pending}")

    frame = page.evaluate("""([left, width]) => {
        const world = KageGame.debug.worldSnapshot();
        const visible = world.props.filter(p => p.x < left + width && p.x + p.w > left);
        const pending = visible.filter(p => world.pendingPropFiles.includes(p.file));
        if (world.propSource !== 'kage-levels' || pending.length || world.missingPropFiles.length)
            throw Error(world.areaId + ': ' + JSON.stringify([world.missingPropFiles, pending]));
        if (visible.some(p => p.file === 'transit-access-gate') && !window.transitDrawn)
            throw Error('Portique de transit non affiché');
        return document.querySelector('#game-canvas').toDataURL('image/png');
    }""", [cam, width])
    path = directory / f"{area_id}-{section}.png"
    path.write_bytes(base64.b64decode(frame.split(",", 1)[1], validate=True))
    return path.name


def run(browser, url, directory, selection):
    page = browser.new_page()
    failures = []
    pending = set()
    page.on("pageerror", lambda error: failures.append(str(error)))
    page.on("request", lambda r: pending.add(r))
    page.on("requestfinished", lambda r: pending.discard(r))
    page.on("requestfailed", lambda r: failures.append((r.url, r.failure)))
    page.on("response", lambda r: failures.append((r.url, r.status)) if r.status >= 400 else None)
    page.goto(url)
    page.wait_for_function("Number(document.body.dataset.rosterCharacters) > 0")
    page.evaluate(INSPECT)
    route = page.evaluate("""async () => {
        await KageGame.start();
        KageGame.pause();
        // The 96px path around each campaign gate must remain readable.
        // Destructible arena barriers are temporary, removed by boss death.
        for (const area of Object.values(KageLevels.areas)) {
            for (const gate of area.portals.filter(p => !p.hideWorldPortal)) {
                const campaignGate = gate.id.startsWith('campaign-');
                const mask = area.props.find(p => (campaignGate ? p.layer !== 'back' : p.layer === 'front')
                    && !p.destructible
                    && Math.abs(gate.x - p.x - p.width / 2) < 48 + p.width * p.perspectiveScale / 2);
                if (mask) throw Error(gate.id + ' masqué par ' + mask.id);
                if (gate.campaignMission && area.portals.some(p => p.id === area.objectivePortalId
                    && p !== gate && p.visual === gate.visual))
                    throw Error('Entrée FPS identique à la sortie dans ' + area.id);
            }
        }
        return KageLevels.campaignRuntime.linearRoute;
    }""")
    if len(route) != 28 or len(set(route)) != len(route):
        raise RuntimeError("La route ne contient pas 28 zones distinctes.")
    if selection and set(selection) - set(route):
        raise ValueError(f"Zones inconnues : {set(selection) - set(route)}")
    areas = [area_id for area_id in route if not selection or area_id in selection]
    rows = []
    for area_id in areas:
        pictures = [capture(page, directory, area_id, i, pending, failures) for i in range(3)]
        links = "".join(
            f'<a href="{name}"><img src="{name}" alt="{view}"></a>'
            for name, view in zip(pictures, VIEWS)
        )
        rows.append(f"<h2>{escape(area_id)}</h2>{links}")
        print(f"{area_id} ✓", flush=True)
    gallery = """<!doctype html><html lang="fr"><meta charset="utf-8">
<title>Yomi no Kage — Contrôle spatial 2D</title>
<style>body{margin:0;background:#151219;color:#efdeb9;font:14px system-ui}
h2{font:inherit;margin:0;padding:5px}img{width:33.333%;vertical-align:top}</style>
<h1>Début · Milieu · Fin</h1>"""
    (directory / "index.html").write_text(gallery + "\n".join(rows) + "</html>", encoding="utf8")
    print(f"{len(rows) * 3} captures Chromium {browser.version} : {directory / 'index.html'}")
    for dt in (0.033, 1 / 60):
        count, detours, rescues, fragments = page.evaluate(CHECK_JUMPS, [areas, dt])
        if not selection and rescues != 5:
            raise RuntimeError(f"Accès aux sauvetages vérifiés dans {rescues} actes sur 5")
        if not selection and (len(detours) != 7 or min(detours) < 2 or fragments != 21):
            raise RuntimeError(f"Détours hauts par acte {detours}, {fragments} fragments sur 21")
        print(f"{count} plateformes atteintes hors combat, {sum(detours)} détours hauts"
              f" dans {len(detours)} actes, {fragments} fragments,"
              f" {rescues} sauvetages, pas de {dt * 1000:.2f} ms")
    if failures:
        raise RuntimeError(failures)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--zone", action="append", help="Identifiant de zone à limiter, répétable")
    parser.add_argument("--output", type=Path, default=ROOT / "tmp")
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    directory = Path(tempfile.mkdtemp(dir=args.output, prefix="spatial-"))
    handler = partial(GameHandler, directory=str(ROOT))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as p:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with p.chromium.launch(executable_path=shutil.which("chromium")) as browser:
                run(browser, f"http://127.0.0.1:{server.server_port}/", directory, args.zone)
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()

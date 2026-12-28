/*
 * Rendu avancé, facultatif. Sans WebGL2, create() renvoie null et le jeu
 * garde son rendu Canvas. Aucune fonction ne lit ni ne modifie la partie.
 *
 * - sky()   : nuages volumétriques parcourus par lancer de rayons.
 * - light() : illumination globale 2D par cascades de radiance.
 * - bakeInterior() : radiosité des salles FPS, mise à jour à l’extinction des lampes.
 */
(function (host) {
  "use strict";

  // Une texel du champ couvre deux pixels logiques. La marge garde les
  // lampes qui viennent de quitter l'écran pour éviter une coupure nette.
  const FIELD_W = 384, FIELD_H = 192, TEXEL = 2, MARGIN = 64;
  const CASCADES = 5;
  const NOISE = 32;

  const TIERS = {
    high: { cloudSteps: 22, cloudHz: 12, march: 10, lightEvery: 1 },
    medium: { cloudSteps: 12, cloudHz: 6, march: 6, lightEvery: 2 },
  };

  const VERTEX = `#version 300 es
    void main() {
      vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
      gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
    }`;

  const CLOUDS = `#version 300 es
    precision highp float;
    precision highp sampler3D;
    uniform sampler3D noise;
    uniform vec2 drift, moon;
    uniform vec3 moonColor, skyTint, glowTint;
    uniform float cover, horizon, time, flash, strike;
    uniform int steps;
    out vec4 color;

    const float BASE = 1.0, TOP = 1.75;

    float density(vec3 p, bool fine) {
      float h = (p.y - BASE) / (TOP - BASE);
      if (h <= 0.0 || h >= 1.0) return 0.0;
      vec3 q = p + vec3(drift.x, 0.0, drift.y);
      vec2 large = texture(noise, q * vec3(0.23, 0.36, 0.23)).rg;
      vec2 mid = texture(noise, q * vec3(0.62, 0.8, 0.62) + 0.37).rg;
      float shape = large.r * 0.6 + mid.g * 0.52;
      // Base plate, sommet arrondi, comme un cumulus.
      float profile = smoothstep(0.0, 0.16, h) * (1.0 - smoothstep(0.35, 1.0, h));
      float d = shape - mix(0.66, 0.4, cover) - (1.0 - profile) * 0.2;
      if (fine && d > 0.0) d -= texture(noise, q * 1.7 + vec3(0.0, -time * 0.004, 0.0)).g * 0.16;
      return clamp(d * 9.0, 0.0, 1.0);
    }

    vec3 ray(vec2 screen) {
      return normalize(vec3((screen.x - 320.0) / 330.0, (horizon - screen.y) / 330.0, 1.0));
    }

    void main() {
      vec2 cell = vec2(gl_FragCoord.x, ${FIELD_H}.0 - gl_FragCoord.y);
      vec2 screen = (floor(cell) + 0.5) * ${TEXEL}.0;
      vec3 dir = ray(screen);
      color = vec4(0.0);
      if (dir.y < 0.02) return;

      ivec2 b = ivec2(cell) & 3;
      int m = (b.x ^ b.y);
      float bayer = float(((m & 1) << 3) | ((b.y & 1) << 2) | (m & 2) | ((b.y & 2) >> 1)) / 16.0;

      vec3 toMoon = ray(moon);
      float mu = dot(dir, toMoon);
      // Lumière plus rasante que la vraie direction, pour garder du relief
      // dans les nuages situés loin de la lune à l'écran.
      vec3 grazing = normalize(vec3(toMoon.xy + vec2(0.0, 0.25), toMoon.z * 0.3));
      // Diffusion vers l'avant : liseré clair autour de l'astre voilé.
      float phase = 0.4 + 0.7 * pow(max(mu, 0.0), 40.0) + 0.45 * pow(max(mu, 0.0), 6.0);
      float near = BASE / dir.y, far = min(TOP / dir.y, near + 5.0);
      float dt = (far - near) / float(steps);
      float trans = 1.0;
      vec3 light = vec3(0.0);
      for (int i = 0; i < steps; i++) {
        vec3 p = dir * (near + (float(i) + bayer) * dt);
        float d = density(p, true);
        if (d <= 0.0) continue;
        float shade = 0.0;
        for (int j = 1; j <= 3; j++) shade += density(p + grazing * 0.075 * float(j), j < 2);
        float h = (p.y - BASE) / (TOP - BASE);
        float beam = exp(-shade * 1.5);
        // Beer et poudre : les bords minces restent sombres face à la lumière.
        vec3 lit = moonColor * beam * phase * (0.45 + 0.55 * (1.0 - exp(-d * 3.0)));
        float above = density(p + vec3(0.0, 0.12, 0.0), true);
        lit += skyTint * (0.3 + 0.9 * h) * (1.0 - 0.75 * above) + glowTint * (1.0 - h) * 0.12;
        float dx = p.x / p.z * 330.0 + 320.0 - strike;
        lit += vec3(0.62, 0.78, 1.0) * flash * exp(-dx * dx / 7000.0) * (0.15 + 0.6 * beam);
        float absorb = 1.0 - exp(-d * dt * 12.0);
        light += trans * absorb * lit;
        trans *= 1.0 - absorb;
        if (trans < 0.03) break;
      }
      float haze = smoothstep(0.08, 0.26, dir.y);
      float alpha = (1.0 - trans) * haze;
      // Palette courte et trame ordonnée, dans la grille des décors peints.
      vec3 tone = light / max(1.0 - trans, 0.001);
      tone = floor(tone * 34.0 + bayer) / 34.0;
      alpha = floor(alpha * 10.0 + bayer) / 10.0;
      color = vec4(tone * alpha, alpha);
    }`;

  const CASCADE = `#version 300 es
    precision highp float;
    uniform sampler2D emission, occlusion, above, previous;
    uniform vec3 skyLight;
    uniform vec2 shift;
    uniform int level, march;
    out vec4 color;
    const vec2 FIELD = vec2(${FIELD_W}.0, ${FIELD_H}.0);

    void main() {
      float side = float(2 << level);
      vec2 probes = FIELD / side;
      vec2 tile = floor(gl_FragCoord.xy / probes);
      vec2 local = gl_FragCoord.xy - tile * probes;
      vec2 origin = local / probes * FIELD;
      float index = tile.y * side + tile.x;
      float angle = (index + 0.5) * 6.2831853 / (side * side);
      vec2 dir = vec2(cos(angle), sin(angle));
      float scale = pow(4.0, float(level));
      float start = 2.0 * (scale - 1.0) / 3.0;
      float stride = 2.0 * scale / float(march);
      float lod = max(0.0, log2(stride) - 0.5);
      vec3 radiance = vec3(0.0);
      float trans = 1.0;
      for (int i = 0; i < march; i++) {
        float distance_ = start + (float(i) + 0.5) * stride;
        vec2 uv = (origin + dir * distance_) / FIELD;
        if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) break;
        float solid = textureLod(occlusion, uv, lod).r;
        vec3 source = textureLod(emission, uv, lod).rgb;
        source *= smoothstep(0.0, 0.08, min(uv.x, 1.0 - uv.x));
        float hit = 1.0 - exp(-solid * stride * 0.34);
        // L'air absorbe les lampes, pas la lumière venue du ciel.
        radiance += trans * source * source * stride * 3.0 * exp(-distance_ * 0.011);
        // Rebond : la surface renvoie la lumière reçue à l'image précédente.
        radiance += trans * hit * textureLod(previous, uv + shift, 0.0).rgb * 0.42;
        trans *= 1.0 - hit;
      }
      if (level < ${CASCADES - 1}) {
        float nextSide = side * 2.0;
        vec2 nextProbes = probes * 0.5;
        vec2 at = clamp(local * 0.5, vec2(0.5), nextProbes - 0.5);
        vec3 distant = vec3(0.0);
        for (int k = 0; k < 4; k++) {
          float child = index * 4.0 + float(k);
          vec2 slot = vec2(mod(child, nextSide), floor(child / nextSide));
          distant += textureLod(above, (slot * nextProbes + at) / FIELD, 0.0).rgb;
        }
        radiance += trans * distant * 0.25;
      } else {
        radiance += trans * skyLight * smoothstep(-0.15, 0.75, -dir.y);
      }
      color = vec4(radiance, 1.0);
    }`;

  const RESOLVE = `#version 300 es
    precision highp float;
    uniform sampler2D above;
    out vec4 color;
    void main() {
      vec2 half_ = vec2(${FIELD_W / 2}.0, ${FIELD_H / 2}.0);
      vec3 sum = vec3(0.0);
      for (int k = 0; k < 4; k++) {
        vec2 tile = vec2(float(k & 1), float(k >> 1));
        sum += texelFetch(above, ivec2(tile * half_ + gl_FragCoord.xy), 0).rgb;
      }
      color = vec4(min(sum * 0.25, vec3(4.0)), 1.0);
    }`;

  // « color-dodge » divise le décor par 1 - S. S = L / (1 + L) multiplie
  // donc exactement chaque pixel par 1 + L, sans relire le Canvas du jeu.
  const DISPLAY = `#version 300 es
    precision highp float;
    uniform sampler2D previous;
    out vec4 color;
    void main() {
      vec2 uv = vec2(gl_FragCoord.x / ${FIELD_W}.0, 1.0 - gl_FragCoord.y / ${FIELD_H}.0);
      vec3 l = texture(previous, uv).rgb;
      l = 1.35 * l / (1.0 + l * 0.7);
      color = vec4(l / (1.0 + l), 1.0);
    }`;

  // Bruit périodique : valeur fractale en rouge, cellules de Worley en vert.
  function noiseVolume(size = NOISE) {
    const data = new Uint8Array(size ** 3 * 2);
    const hash = (x, y, z, s) => {
      let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647) ^ Math.imul(s, 1274126177);
      h = Math.imul(h ^ (h >>> 13), 1103515245);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    };
    const smooth = t => t * t * (3 - 2 * t);
    const lerp = (a, b, t) => a + (b - a) * t;
    function value(x, y, z, cells) {
      const px = x / size * cells, py = y / size * cells, pz = z / size * cells;
      const x0 = Math.floor(px), y0 = Math.floor(py), z0 = Math.floor(pz);
      const tx = smooth(px - x0), ty = smooth(py - y0), tz = smooth(pz - z0);
      const at = (i, j, k) => hash((x0 + i) % cells, (y0 + j) % cells, (z0 + k) % cells, cells);
      const plane = k => lerp(lerp(at(0, 0, k), at(1, 0, k), tx), lerp(at(0, 1, k), at(1, 1, k), tx), ty);
      return lerp(plane(0), plane(1), tz);
    }
    function worley(x, y, z, cells) {
      const px = x / size * cells, py = y / size * cells, pz = z / size * cells;
      const x0 = Math.floor(px), y0 = Math.floor(py), z0 = Math.floor(pz);
      let best = 9;
      for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
        const cx = (x0 + i + cells) % cells, cy = (y0 + j + cells) % cells, cz = (z0 + k + cells) % cells;
        const dx = x0 + i + hash(cx, cy, cz, 11) - px;
        const dy = y0 + j + hash(cx, cy, cz, 23) - py;
        const dz = z0 + k + hash(cx, cy, cz, 37) - pz;
        best = Math.min(best, dx * dx + dy * dy + dz * dz);
      }
      return Math.max(0, 1 - Math.sqrt(best));
    }
    let offset = 0;
    for (let z = 0; z < size; z++) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const fractal = value(x, y, z, 4) * 0.55 + value(x, y, z, 8) * 0.3 + value(x, y, z, 16) * 0.15;
      data[offset++] = 255 * fractal;
      data[offset++] = 255 * (worley(x, y, z, 4) * 0.65 + worley(x, y, z, 8) * 0.35);
    }
    return data;
  }

  // Contexte WebGL2 et ses petits outils, partagés par la lumière et par
  // la finition de l'image. Renvoie null sans carte graphique utilisable.
  function openGl(width, height, allowSoftware) {
    if (typeof document !== "object" || typeof document.createElement !== "function") return null;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const gl = canvas.getContext?.("webgl2", {
      antialias: false, depth: false, stencil: false,
      failIfMajorPerformanceCaveat: !allowSoftware,
    });
    if (!gl?.createProgram || !gl.getExtension("EXT_color_buffer_float")) return null;
    if (!allowSoftware) {
      // Certains navigateurs annoncent un rendu logiciel sans avertissement.
      const info = gl.getExtension("WEBGL_debug_renderer_info");
      const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
      if (/swiftshader|llvmpipe|softpipe|basic render|software/i.test(name)) {
        gl.getExtension("WEBGL_lose_context")?.loseContext();
        return null;
      }
    }
    function program(source, vertex = VERTEX) {
      const p = gl.createProgram();
      for (const [type, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, source]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, text);
        gl.compileShader(shader);
        gl.attachShader(p, shader);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        const log = gl.getAttachedShaders(p).map(s => gl.getShaderInfoLog(s)).join("\n");
        throw new Error(`Shader refusé : ${gl.getProgramInfoLog(p)} ${log}`);
      }
      const uniforms = {};
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
        const { name } = gl.getActiveUniform(p, i);
        uniforms[name] = gl.getUniformLocation(p, name);
      }
      return { p, uniforms };
    }

    function texture(filter, wrap = gl.CLAMP_TO_EDGE, target = gl.TEXTURE_2D) {
      const t = gl.createTexture();
      gl.bindTexture(target, t);
      gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(target, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(target, gl.TEXTURE_WRAP_T, wrap);
      return t;
    }

    function surface(width, height) {
      const t = texture(gl.LINEAR);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, width, height);
      const buffer = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return { texture: t, buffer, width, height };
    }

    return { canvas, gl, program, texture, surface };
  }

  function create(tierId = "high", allowSoftware = false) {
    const context = openGl(FIELD_W, FIELD_H, allowSoftware);
    if (!context) return null;
    const { canvas, gl, program, texture, surface } = context;
    let tier = TIERS[tierId] || TIERS.high;
    let lost = false;
    // Le jeu continue sur son rendu Canvas si le pilote perd le contexte.
    canvas.addEventListener("webglcontextlost", () => { lost = true; });

    function layer() {
      const c = document.createElement("canvas");
      c.width = FIELD_W;
      c.height = FIELD_H;
      const context = c.getContext("2d", { alpha: false });
      // Coordonnées logiques de l'écran, marge comprise.
      context.setTransform(1 / TEXEL, 0, 0, 1 / TEXEL, MARGIN / TEXEL, 0);
      return { context, canvas: c, texture: texture(gl.LINEAR_MIPMAP_LINEAR) };
    }

    let shaders;
    try {
      shaders = {
        clouds: program(CLOUDS), cascade: program(CASCADE),
        resolve: program(RESOLVE), display: program(DISPLAY),
      };
    } catch (error) {
      console.warn(error.message);
      return null;
    }
    gl.bindVertexArray(gl.createVertexArray());
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    const noise = texture(gl.LINEAR, gl.REPEAT, gl.TEXTURE_3D);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.REPEAT);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RG8, NOISE, NOISE, NOISE, 0, gl.RG, gl.UNSIGNED_BYTE, noiseVolume());
    const cascades = [surface(FIELD_W, FIELD_H), surface(FIELD_W, FIELD_H)];
    const history = [surface(FIELD_W / 2, FIELD_H / 2), surface(FIELD_W / 2, FIELD_H / 2)];
    const emission = layer(), occlusion = layer();
    const copy = () => {
      const c = document.createElement("canvas");
      c.width = FIELD_W;
      c.height = FIELD_H;
      return { canvas: c, context: c.getContext("2d") };
    };
    const clouds = copy(), lightmap = copy();
    let place = null, cloudFrame = null, frameCount = 0, lightCam = 0, warm = false;
    let pausedLight = null;

    function use(shader, target, textures, values) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target?.buffer || null);
      gl.viewport(0, 0, target?.width || FIELD_W, target?.height || FIELD_H);
      gl.useProgram(shader.p);
      let unit = 0;
      for (const [name, value] of Object.entries(textures)) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(name === "noise" ? gl.TEXTURE_3D : gl.TEXTURE_2D, value);
        gl.uniform1i(shader.uniforms[name], unit++);
      }
      for (const [name, value] of Object.entries(values)) {
        const at = shader.uniforms[name];
        if (Array.isArray(value)) gl[`uniform${value.length}fv`](at, value);
        else if (name === "steps" || name === "march" || name === "level") gl.uniform1i(at, value);
        else gl.uniform1f(at, value);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function snapshot(target) {
      target.context.globalCompositeOperation = "copy";
      target.context.drawImage(canvas, 0, 0);
    }

    function enter(id) {
      if (place === id) return;
      place = id;
      cloudFrame = null;
      warm = false;
    }

    // Les nuages avancent lentement. Une cadence réduite suffit et chaque
    // image reste en cache. L'éclair force un calcul immédiat.
    function sky(ctx, view) {
      if (lost) return false;
      const flash = Math.round(view.flash * 12) / 12;
      const key = `${Math.floor(view.time * tier.cloudHz)}|${flash}|${view.moon}`;
      if (cloudFrame !== key) {
        cloudFrame = key;
        use(shaders.clouds, null, { noise }, {
          drift: view.drift, moon: view.moon, moonColor: view.moonColor,
          skyTint: view.skyTint, glowTint: view.glowTint, cover: view.cover,
          horizon: view.horizon, time: view.time, flash, strike: view.strike,
          steps: tier.cloudSteps,
        });
        snapshot(clouds);
      }
      ctx.drawImage(clouds.canvas, 0, 0, FIELD_W * TEXEL, FIELD_H * TEXEL);
      return true;
    }

    function beginLight() {
      for (const { context } of [emission, occlusion]) {
        context.globalAlpha = 1;
        context.globalCompositeOperation = "source-over";
        context.fillStyle = "#000";
        context.fillRect(-MARGIN, 0, FIELD_W * TEXEL, FIELD_H * TEXEL);
      }
      emission.context.globalCompositeOperation = "lighter";
      return { emission: emission.context, occlusion: occlusion.context };
    }

    function light(ctx, view, drawSources) {
      if (lost) return false;
      // Figer aussi les rebonds indirects en pause. Un nouveau décor chargé,
      // un changement de caméra ou de qualité invalide la carte figée.
      const paused = view.pauseKey != null;
      const due = !warm || (paused ? pausedLight !== view.pauseKey : frameCount++ % tier.lightEvery === 0);
      pausedLight = view.pauseKey;
      if (due) {
        // En pause ou au palier moyen, les silhouettes et sources ne sont
        // à repeindre que si la lumière va être recalculée.
        drawSources?.(beginLight());
        for (const { canvas: c, texture: t } of [emission, occlusion]) {
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, t);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c);
          gl.generateMipmap(gl.TEXTURE_2D);
        }
        // Deux passages à l'entrée d'une zone évitent un rebond manquant.
        for (let pass = warm ? 1 : 0; pass < 2; pass++) {
          const shift = [warm ? (view.cam - lightCam) / TEXEL / FIELD_W : 0, 0];
          for (let level = CASCADES - 1; level >= 0; level--) {
            use(shaders.cascade, cascades[level & 1], {
              emission: emission.texture, occlusion: occlusion.texture,
              above: cascades[(level + 1) & 1].texture, previous: history[0].texture,
            }, { skyLight: view.skyLight, shift, level, march: tier.march });
          }
          use(shaders.resolve, history[1], { above: cascades[0].texture }, {});
          history.reverse();
        }
        use(shaders.display, null, { previous: history[0].texture }, {});
        snapshot(lightmap);
        lightCam = view.cam;
        warm = true;
      }
      const x = lightCam - view.cam - MARGIN;
      ctx.save();
      ctx.globalCompositeOperation = "multiply";
      ctx.fillStyle = view.ambient;
      ctx.fillRect(0, 0, 640, 360);
      ctx.imageSmoothingEnabled = true;
      ctx.globalCompositeOperation = "color-dodge";
      ctx.drawImage(lightmap.canvas, x, 0, FIELD_W * TEXEL, FIELD_H * TEXEL);
      // Diffusion dans l'air humide ou enfumé autour des sources.
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = view.scatter;
      ctx.drawImage(lightmap.canvas, x, 0, FIELD_W * TEXEL, FIELD_H * TEXEL);
      ctx.restore();
      return true;
    }

    return {
      enter, sky, beginLight, light,
      get lost() { return lost; },
      // Dernière carte de lumière et sa position dans l'écran courant.
      lightmap: lightmap.canvas,
      lightX: cam => lightCam - cam - MARGIN,
      setTier(id) {
        tier = TIERS[id] || tier;
        cloudFrame = null;
        warm = false;
      },
      dispose() { gl.getExtension("WEBGL_lose_context")?.loseContext(); },
    };
  }

  // Radiosité sur la grille des salles FPS. Le direct est calculé par texel
  // avec occultation par les murs, les rebonds par case. Une valeur de 1
  // correspond au plein éclairage sous une lampe.
  const interiorLighting = new WeakMap();
  function bakeInterior({ width, height, open, sources, resolution = 8, previous }) {
    const w = width * resolution, h = height * resolution;

    // Une porte ouverte change les occultations. Valider le plan avant
    // de réutiliser les liens entre cases après extinction d'une lampe.
    const cells = [];
    const walkable = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (open(x, y)) {
      walkable[y * width + x] = 1;
      cells.push([x, y]);
    }
    const last = interiorLighting.get(previous);
    const cache = last && previous.width === w && previous.height === h && previous.resolution === resolution
      && walkable.every((v, i) => v === last.walkable[i]) ? last : null;
    const data = cache?.data.slice() || new Float32Array(w * h * 3);

    function visible(ax, ay, bx, by) {
      const steps = Math.ceil(Math.hypot(bx - ax, by - ay) * 6);
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        const x = Math.floor(ax + (bx - ax) * t), y = Math.floor(ay + (by - ay) * t);
        if (x < 0 || x >= width || !walkable[y * width + x]) return false;
      }
      return true;
    }

    const direct = cache?.direct.slice() || new Float32Array(width * height * 3);
    // Seules les cases dont une source proche a changé demandent un
    // nouveau lancer de rayons. Les rebonds restent calculés partout.
    const keys = [];
    const lamps = sources.map(s => ({ ...s, key: [s.x, s.y, s.power, ...s.color].join(",") }));
    for (const [cx, cy] of cells) {
      const lights = lamps.filter(s => {
        const dx = Math.abs(s.x - cx - 0.5), dy = Math.abs(s.y - cy - 0.5);
        // Une source sous le seuil même au bord de la case est invisible.
        const min2 = Math.max(dx - 0.5, 0) ** 2 + Math.max(dy - 0.5, 0) ** 2;
        return dx * dx + dy * dy < 25 && s.power / (1 + min2) ** 2 >= 0.004;
      });
      const index = cy * width + cx;
      keys[index] = lights.map(s => s.key).join("/");
      if (cache?.keys[index] === keys[index]) continue;
      const cell = index * 3;
      direct[cell] = direct[cell + 1] = direct[cell + 2] = 0;
      for (let j = 0; j < resolution; j++) for (let i = 0; i < resolution; i++) {
        const x = cx + (i + 0.5) / resolution, y = cy + (j + 0.5) / resolution;
        const at = ((cy * resolution + j) * w + cx * resolution + i) * 3;
        data[at] = data[at + 1] = data[at + 2] = 0;
        for (const s of lights) {
          const d2 = (s.x - x) ** 2 + (s.y - y) ** 2;
          // Cosinus au sol et inverse du carré, lampe à une hauteur de mur.
          const power = s.power / (1 + d2) ** 2;
          if (power < 0.004 || !visible(s.x, s.y, x, y)) continue;
          for (let c = 0; c < 3; c++) {
            data[at + c] += power * s.color[c];
            direct[cell + c] += power * s.color[c] / resolution ** 2;
          }
        }
      }
    }

    // Trois rebonds. Les facteurs de forme sont normalisés par case, donc
    // l'énergie décroît à chaque passage avec un albédo inférieur à un.
    const links = cache?.links || cells.map(([x, y]) => {
      const near = [];
      let total = 0;
      for (const [u, v] of cells) {
        const d2 = (u - x) ** 2 + (v - y) ** 2;
        if (d2 > 20 || !visible(x + 0.5, y + 0.5, u + 0.5, v + 0.5)) continue;
        const weight = 1 / (1 + d2);
        total += weight;
        near.push([(v * width + u) * 3, weight]);
      }
      for (const link of near) link[1] /= total;
      return near;
    });
    const indirect = new Float32Array(direct.length);
    let bounce = direct;
    for (let n = 0; n < 3; n++) {
      const next = new Float32Array(direct.length);
      cells.forEach(([x, y], k) => {
        const at = (y * width + x) * 3;
        for (const [from, weight] of links[k]) {
          for (let c = 0; c < 3; c++) next[at + c] += 0.55 * weight * bounce[from + c];
        }
        for (let c = 0; c < 3; c++) indirect[at + c] += next[at + c];
      });
      bounce = next;
    }
    const result = { data, width: w, height: h, resolution };
    interiorLighting.set(result, { walkable, keys, direct, links, data: data.slice() });
    // Interpolation entre cases ouvertes seulement : pas de fuite sous un mur.
    for (const [cx, cy] of cells) for (let j = 0; j < resolution; j++) for (let i = 0; i < resolution; i++) {
      const u = (i + 0.5) / resolution - 0.5, v = (j + 0.5) / resolution - 0.5;
      const sx = u < 0 ? -1 : 1, sy = v < 0 ? -1 : 1;
      const at = ((cy * resolution + j) * w + cx * resolution + i) * 3;
      const own = (cy * width + cx) * 3;
      const sideX = open(cx + sx, cy), sideY = open(cx, cy + sy);
      const px = sideX ? own + sx * 3 : own, py = sideY ? own + sy * width * 3 : own;
      const pxy = sideX && sideY && open(cx + sx, cy + sy) ? own + (sx + sy * width) * 3 : own;
      const a = Math.abs(u), b = Math.abs(v);
      for (let c = 0; c < 3; c++) {
        data[at + c] += (1 - a) * (1 - b) * indirect[own + c] + a * (1 - b) * indirect[px + c]
          + (1 - a) * b * indirect[py + c] + a * b * indirect[pxy + c];
      }
    }
    return result;
  }

  // Seuls les pixels réellement lumineux d'un dessin émettent : flamme,
  // papier de lanterne, tube néon. Le bois et la pierre restent passifs.
  function emissiveMask(pixels) {
    let count = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
      const high = Math.max(r, g, b), low = Math.min(r, g, b);
      const warm = r > 205 && r - b > 80 && g > 60;
      const neon = high > 185 && high - low > 95;
      if (pixels[i + 3] > 128 && (warm || neon)) {
        count++;
        pixels[i + 3] = 255;
      } else pixels[i + 3] = 0;
    }
    return count;
  }

  // Réductions successives par deux, moyennées. Le dessin réduit garde
  // l'adresse de sa source pour les diagnostics.
  function mipChain(image, x, y, w, h, smallest = 24) {
    const levels = [];
    let source = image, sx = x, sy = y, sw = w, sh = h;
    while (Math.min(sw, sh) / 2 >= smallest) {
      const c = document.createElement("canvas");
      c.width = Math.round(sw / 2);
      c.height = Math.round(sh / 2);
      const context = c.getContext("2d");
      context.imageSmoothingEnabled = true;
      context.drawImage(source, sx, sy, sw, sh, 0, 0, c.width, c.height);
      c.kageScenerySource = image.kageScenerySource || image;
      levels.push(c);
      source = c;
      sx = sy = 0;
      sw = c.width;
      sh = c.height;
    }
    return levels;
  }

  // Descend d'un palier après une seconde et demie sous 45 images/s. Si le
  // palier n'apporte rien (écran bridé à 30 Hz), l'ancien est rétabli.
  function createGovernor(apply, tiers = ["high", "medium", "low"]) {
    let level = 0, total = 0, frames = 0, before = 0, settled = false, skip = 30;
    return {
      get tier() { return tiers[level]; },
      sample(ms) {
        if (settled || ms > 250) return;
        if (skip > 0) { skip--; return; }
        total += ms;
        frames++;
        if (total < 1500) return;
        const mean = total / frames;
        total = frames = 0;
        if (before && mean > before * 0.92) {
          level--;
          settled = true;
          apply(tiers[level]);
          return;
        }
        before = 0;
        if (mean > 22 && level < tiers.length - 1) {
          before = mean;
          level++;
          skip = 30;
          apply(tiers[level]);
        }
      },
    };
  }

  host.KageRendering = { openGl, create, bakeInterior, emissiveMask, mipChain, noiseVolume, createGovernor };
})(typeof window !== "undefined" ? window : module.exports);

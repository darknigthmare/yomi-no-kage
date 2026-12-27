/*
 * Finition de l'image, facultative. Le jeu dessine sa scène sur Canvas,
 * puis cette passe WebGL2 la relit et l'éclaire comme un volume :
 *
 * - normales tirées du relief peint et du contour des silhouettes ;
 * - occlusion ambiante, ombres directionnelles douces ;
 * - reflet de Fresnel, diffusion sous la peau et les feuilles ;
 * - brouillard volumétrique, caustiques et réflexion plane sur les sols ;
 * - albédo relevé avant l'éclairage : relief et reflets n'en dépendent plus ;
 * - cartes d'ombre des lampes FPS, diffusion de Rayleigh et de Mie au loin,
 *   rayons de l'astre découpés par le décor ;
 * - pluie, embruns, braises et poussières en un seul appel instancié ;
 * - débordement des seules matières lumineuses, puis courbe ACES.
 *
 * Sans carte graphique, create() renvoie null et l'image reste inchangée.
 */
(function (host) {
  "use strict";

  const W = 640, H = 360;
  const TIERS = {
    high: { fog: 14, scale: 1, rays: 40, particles: 1 },
    medium: { fog: 7, scale: 0.5, rays: 20, particles: 0.4 },
  };
  const MAX_ACTORS = 8, MAX_LAMPS = 8, MAX_POOLS = 4, MAX_JETS = 16, SHADOW_BINS = 256;

  // Fonctions communes aux deux perspectives. Les couleurs sont converties
  // en lumière linéaire à la lecture, la courbe finale fait le retour.
  const COMMON = `#version 300 es
    precision highp float;
    uniform sampler2D scene, matte, light, albedo;
    uniform float time, fogDensity, still;
    uniform int steps;
    uniform vec3 fogTint;
    uniform vec2 target;
    out vec4 color;

    vec3 linear(vec3 c) { return c * (c * (c * 0.305306 + 0.682171) + 0.012523); }
    float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
    float hash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
        mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
    }
    float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.03 + 7.1) * 0.3 + noise(p * 4.1 + 3.7) * 0.15; }
    vec3 pixel(vec2 p) { return texture(scene, p / vec2(${W}.0, ${H}.0)).rgb; }
    // Couleur propre des matières. En FPS, c'est l'image elle-même.
    vec3 paint(vec2 p) { return texture(albedo, p / vec2(${W}.0, ${H}.0)).rgb; }
    // Moitié haute : personnages. Moitié basse : objets en 2D, mains en FPS.
    float solid(vec2 p, float layer) {
      p.y = clamp(p.y, 0.5, ${H}.0 - 0.5);
      return texture(matte, vec2(p.x / ${W}.0, (p.y / ${H}.0 + layer) * 0.5)).a;
    }
    // Relief d'un matériau peint : ses creux sont sombres, ses arêtes claires.
    vec2 relief(vec2 p, float r) {
      return vec2(luma(paint(p - vec2(r, 0))) - luma(paint(p + vec2(r, 0))),
        luma(paint(p - vec2(0, r))) - luma(paint(p + vec2(0, r))));
    }
    // Pente vers l'extérieur d'une silhouette, comme un corps arrondi.
    vec2 bevel(vec2 p, float r, float layer) {
      vec2 g = vec2(0.0);
      for (int i = 0; i < 8; i++) {
        float a = float(i) * 0.785398;
        vec2 d = vec2(cos(a), sin(a));
        g += d * (1.0 - solid(p + d * r, layer));
        g += d * 0.5 * (1.0 - solid(p + d * r * 0.5, layer));
      }
      return g * 0.3;
    }
    float fresnel(float cosine) { return 0.04 + 0.96 * pow(clamp(1.0 - cosine, 0.0, 1.0), 5.0); }
    // Peau, chair et tissu clair laissent passer un peu de lumière rouge.
    float skin(vec3 c) {
      return smoothstep(0.06, 0.2, c.r - c.b) * smoothstep(0.02, 0.1, c.r - c.g)
        * smoothstep(0.25, 0.5, c.r) * smoothstep(0.55, 0.3, (c.r - c.b) / max(c.r, 0.01) - 0.25);
    }
    // Fronts d'onde repliés à la surface de l'eau.
    float caustic(vec2 p) {
      vec2 q = p;
      float sum = 0.0;
      for (int i = 1; i < 4; i++) {
        float t = time * (0.55 + 0.13 * float(i));
        q = p + vec2(cos(t - q.x) + sin(t + q.y), sin(t - q.y) + cos(t + q.x));
        sum += 1.0 / length(vec2(p.x / (sin(q.x + t) * 170.0), p.y / (cos(q.y + t) * 170.0)));
      }
      return clamp(pow(abs(1.17 - pow(abs(sum / 420.0 + 0.0), 1.4)), 8.0) * 0.3, 0.0, 1.0);
    }`;

  const SIDE = `${COMMON}
    uniform sampler2D rays;
    uniform vec2 sun;
    uniform vec3 sunTint;
    uniform float cam, lightX, ground, outdoor, wet;
    uniform vec3 pools[${MAX_POOLS}];
    uniform int poolCount;

    // La carte de lumière contient L / (1 + L).
    vec3 radiance(vec2 p) {
      vec3 s = texture(light, vec2((p.x - lightX) / 768.0, p.y / 384.0)).rgb;
      return s / max(1.0 - s, 0.08);
    }

    void main() {
      vec2 p = vec2(gl_FragCoord.x, target.y - gl_FragCoord.y) * ${W}.0 / target.x;
      vec3 raw = pixel(p);
      float body = solid(p, 0.0), object = solid(p, 1.0) * (1.0 - body);
      float near = max(body, object);
      vec3 lit = linear(raw);
      vec3 own = paint(p), base = linear(own);

      vec3 here = radiance(p);
      float power = luma(here);
      vec2 slope = vec2(luma(radiance(p + vec2(9, 0))) - luma(radiance(p - vec2(9, 0))),
        luma(radiance(p + vec2(0, 9))) - luma(radiance(p - vec2(0, 9))));
      vec2 toward = slope / (0.02 + length(slope));
      vec2 toSun = normalize(sun - p);

      // Carte de normales : relief fin partout, arrondi sur les silhouettes.
      vec2 fine = relief(p, 1.0) * 1.3 + relief(p, 2.5) * 0.7;
      vec2 round_ = body > 0.5 ? bevel(p, 6.0, 0.0) : object > 0.5 ? bevel(p, 4.0, 1.0) * 0.55 : vec2(0.0);
      vec3 n = normalize(vec3(fine * (0.55 + 0.6 * near) + round_, 0.75));
      float lamp = dot(n.xy, toward) * smoothstep(0.0, 0.5, length(slope) * 4.0);
      float day = dot(n.xy, toSun) * outdoor;
      // Une flamme ou une lanterne éclaire : le relief ne doit pas l'assombrir.
      float emits = smoothstep(0.6, 0.95, max(raw.r, max(raw.g, raw.b))) * smoothstep(0.25, 0.6, max(raw.r, max(raw.g, raw.b)) - min(raw.r, min(raw.g, raw.b)));
      float relit = max(0.5, 1.0 + 1.5 * lamp * min(power, 1.5) + 0.85 * day * (0.35 + 0.65 * near));
      lit *= mix(relit, 1.0, emits);
      // Lumière directe reçue par la matière, même là où l'image était noire.
      lit += base * here * max(lamp, 0.0) * near * 0.22;

      // Éclat étroit, plus fort sur les matières sombres laquées et mouillées.
      vec3 half_ = normalize(vec3(toward * 0.9, 1.0));
      float shine = pow(max(dot(n, half_), 0.0), 26.0) - pow(max(half_.z, 0.0), 26.0);
      float smooth_ = near * (0.35 + 0.65 * smoothstep(0.35, 0.05, luma(own))) + wet * 0.3;
      lit += here * max(shine, 0.0) * smooth_ * 0.4;

      // Occlusion ambiante autour des corps et au contact du sol.
      float around = 0.0;
      for (int i = 0; i < 8; i++) {
        float a = float(i) * 0.785398 + 0.39;
        vec2 d = vec2(cos(a), sin(a) - 0.25);
        around += solid(p + d * 5.0, 0.0) * 0.6 + solid(p + d * 9.0, 0.0) * 0.4;
        around += (solid(p + d * 6.0, 1.0) * 0.55) * (1.0 - near);
      }
      lit *= 1.0 - 0.42 * (around / 8.0) * (1.0 - body) * step(p.y, ground + 6.0);

      // Ombre directionnelle : la pénombre s'élargit avec la distance.
      if (outdoor > 0.02 && p.y < ground + 1.0) {
        float shadow = 0.0, total = 0.0;
        for (int i = 1; i <= 9; i++) {
          float t = float(i) * 3.2;
          vec2 q = p + toSun * t;
          vec2 side = vec2(-toSun.y, toSun.x) * t * 0.16;
          float w = 1.0 - float(i) / 11.0;
          shadow += w * (solid(q, 0.0) + solid(q + side, 0.0) + solid(q - side, 0.0)) / 3.0 * (1.0 - body);
          shadow += w * 0.7 * (solid(q, 1.0) + solid(q + side, 1.0)) * 0.5 * (1.0 - near);
          total += w;
        }
        lit *= 1.0 - 0.5 * outdoor * smoothstep(0.0, 0.8, shadow / total * 1.6);
      }

      // Fresnel : le bord d'un corps renvoie la lumière située derrière lui.
      float edge = pow(clamp(length(round_) * 0.8, 0.0, 1.0), 2.2) * near;
      vec2 out_ = round_ / max(length(round_), 0.001);
      vec3 behind = radiance(p + out_ * 16.0);
      float facing = 0.35 + 0.65 * max(dot(out_, toward), 0.0);
      lit += edge * behind * facing * (0.06 + 0.2 * body) * (0.4 + base * 2.6);
      lit += edge * sunTint * outdoor * max(dot(out_, toSun), 0.0) * (0.1 + base * 1.3) * (0.4 + 0.6 * body);

      // Diffusion sous la surface : chair des corps, feuillage à contre-jour.
      float flesh = skin(own) * body;
      lit += flesh * vec3(0.5, 0.13, 0.05) * (behind * 0.12 + sunTint * outdoor * 0.16) * (0.35 + 0.65 * edge + 0.3 * max(-lamp, 0.0));
      float leaf = smoothstep(0.02, 0.12, own.g - max(own.r, own.b)) * smoothstep(0.7, 0.2, own.g);
      lit += leaf * base * vec3(0.9, 1.3, 0.3) * outdoor * sunTint * smoothstep(230.0, 20.0, distance(p, sun)) * 1.4;

      // Caustiques projetées au-dessus et dans les nappes d'eau.
      for (int i = 0; i < poolCount; i++) {
        vec3 pool = pools[i];
        float dx = abs(p.x - pool.x) / pool.y;
        float up = ground - p.y;
        float inside = step(-16.0, up) * step(up, -1.0) * step(dx, sqrt(max(0.0, 1.0 - pow((-up - 8.0) / 8.0, 2.0))));
        float above = step(-1.0, up) * exp(-max(up, 0.0) * 0.035) * smoothstep(1.15, 0.7, dx);
        if (inside + above < 0.01) continue;
        vec2 q = vec2(p.x + cam, up * (inside > 0.5 ? 3.0 : 1.0)) * 0.11;
        float c = caustic(q);
        vec3 glow = here * 0.8 + sunTint * outdoor + 0.12;
        lit += c * glow * pool.z * (above * (0.07 + 0.13 * near) * (0.25 + lit * 3.0) + inside * 0.07);
        // Réflexion plane affinée par l'angle : plus vive au bord lointain.
        if (inside > 0.5) {
          float row = -up;
          float ripple = still > 0.5 ? 0.0 : (noise(vec2((p.x + cam) * 0.13, row * 0.6 - time * 1.4)) - 0.5) * (2.0 + row * 0.5);
          vec2 m = vec2(p.x + ripple, ground - row * 3.2);
          float grazing = fresnel(0.12 + row * 0.035);
          lit = mix(lit, linear(pixel(m)) * vec3(0.75, 0.88, 1.0), clamp(grazing * 0.85, 0.0, 0.6) * pool.z);
        }
      }

      // Brouillard bas : densité animée, éclairée par la lumière locale.
      float low = smoothstep(150.0, ground, p.y) * (1.0 - smoothstep(ground, ground + 24.0, p.y));
      float drift = still > 0.5 ? 0.0 : time;
      vec3 air = vec3(0.0);
      float trans = 1.0;
      for (int i = 0; i < steps; i++) {
        float z = (float(i) + 0.5) / float(steps);
        // Les tranches proches défilent plus vite que les lointaines.
        vec2 q = vec2(p.x + cam * (0.35 + 0.65 * z) - drift * (4.0 + 6.0 * z), p.y * 2.1 + z * 90.0) * 0.018;
        float d = smoothstep(0.38, 0.85, fbm(q)) * low * fogDensity * (1.0 - near * z * 0.8) / float(steps);
        vec2 jitter = vec2(z - 0.5, 0.0) * 22.0;
        air += trans * d * (radiance(p + jitter) * 0.6 + fogTint);
        trans *= 1.0 - d;
      }
      lit = lit * trans + air;
      lit += texture(rays, vec2(p.x / ${W}.0, 1.0 - p.y / ${H}.0)).rgb * (1.0 - 0.45 * near);
      color = vec4(max(lit, 0.0), 1.0);
    }`;

  const FPS = `${COMMON}
    uniform sampler2D depths, shadows;
    uniform vec4 eye;      // x, y, cos, sin
    uniform vec2 room;
    uniform float plane, gloss, wet, exposure;
    uniform vec3 carried;
    uniform vec4 lamps[${MAX_LAMPS}];
    uniform vec3 lampTints[${MAX_LAMPS}];
    uniform int lampCount, actorCount;
    uniform vec4 actors[${MAX_ACTORS}]; // gauche, droite, profondeur, sol

    float wallAt(float x) { return texelFetch(depths, ivec2(clamp(x * 0.5, 0.0, 319.0), 0), 0).r; }
    vec3 radiance(vec2 q) { return texture(light, q / room).rgb; }
    vec3 place(float x, float v, float d) {
      float s = (x * 2.0 / ${W}.0 - 1.0) * plane * d;
      return vec3(eye.x + eye.z * d - eye.w * s, eye.y + eye.w * d + eye.z * s, 0.5 - v * d);
    }
    float cover(vec2 p, float limit) {
      float d = 1e3;
      if (solid(p, 0.0) > 0.6) for (int i = 0; i < actorCount; i++) {
        vec4 a = actors[i];
        if (p.x >= a.x && p.x <= a.y && a.z < limit + 0.02) d = min(d, a.z);
      }
      return d;
    }
    // Carte d'ombre d'une lampe : pour chaque direction, distance et hauteur
    // du premier corps, puis distance du mur. x : corps, y : ligne dégagée.
    vec2 shade(int i, vec3 at, float bias) {
      vec2 v = at.xy - lamps[i].xy;
      float reach = length(v), bin = (atan(v.y, v.x) / 6.2831853 + 1.0) * ${SHADOW_BINS}.0 - 0.5;
      float k = fract(bin), hit = 0.0, clear_ = 0.0;
      for (int j = -2; j < 4; j++) {
        // La pénombre s'élargit derrière un corps éloigné du point éclairé.
        vec4 s = texelFetch(shadows, ivec2((int(floor(bin)) + j) & ${SHADOW_BINS - 1}, i), 0);
        float w = max(0.0, 1.0 - abs(float(j) - k) / 2.5);
        float beam = lamps[i].z + (at.z - lamps[i].z) * min(1.0, s.r / max(reach, 0.01));
        float soft = 0.03 + 0.09 * max(reach - s.r, 0.0);
        hit += w * step(s.r, reach - bias) * smoothstep(-soft, soft, s.g - beam);
        clear_ += w * smoothstep(s.b * 1.2 + 0.3, s.b * 1.1 + 0.12, reach);
      }
      return vec2(hit, clear_) / 2.5;
    }
    float roomDepth(vec2 p) {
      float v = p.y / ${H}.0 - 0.5;
      return min(wallAt(p.x), 0.5 / max(abs(v), 1e-4));
    }

    void main() {
      vec2 p = vec2(gl_FragCoord.x, target.y - gl_FragCoord.y) * ${W}.0 / target.x;
      vec3 raw = pixel(p);
      vec3 lit = linear(raw);
      float v = p.y / ${H}.0 - 0.5;
      float wall = wallAt(p.x), flat_ = 0.5 / max(abs(v), 1e-4);
      float d = min(wall, flat_);
      float hands = solid(p, 1.0);
      float actor = cover(p, wall);
      bool isActor = actor < 100.0 && hands < 0.5, isHand = hands >= 0.5;
      if (isActor) d = actor;
      if (isHand) d = 0.45;
      vec3 at = place(p.x, v, d);
      vec3 viewDir = normalize(vec3(eye.xy, 0.5) - at);
      vec3 rightDir = vec3(-eye.w, eye.z, 0.0), forward = vec3(eye.z, eye.w, 0.0);

      vec3 n;
      vec2 round_ = vec2(0.0);
      bool floor_ = false;
      if (isActor || isHand) {
        float layer = isHand ? 1.0 : 0.0;
        round_ = bevel(p, isHand ? 11.0 : clamp(26.0 / d, 3.0, 15.0), layer);
        n = normalize(-forward * 0.8 + rightDir * round_.x - vec3(0, 0, 1) * round_.y);
      } else if (flat_ < wall) {
        floor_ = v > 0.0;
        n = vec3(0.0, 0.0, floor_ ? 1.0 : -1.0);
      } else {
        // Un mur suit toujours un axe de la grille.
        vec3 a = place(p.x - 2.0, 0.0, wallAt(p.x - 2.0)), b = place(p.x + 2.0, 0.0, wallAt(p.x + 2.0));
        vec2 t = abs(b.xy - a.xy);
        n = t.x > t.y ? vec3(0.0, sign(eye.y - at.y), 0.0) : vec3(sign(eye.x - at.x), 0.0, 0.0);
      }

      // Relief du matériau dans les axes de sa surface, atténué au loin.
      vec2 fine = relief(p, clamp(1.6 / d, 0.75, 2.0)) * 1.6 + relief(p, clamp(4.0 / d, 1.0, 5.0)) * 0.9;
      vec3 across = isActor || isHand || abs(n.z) > 0.5 ? rightDir : normalize(cross(vec3(0, 0, 1), n));
      if (dot(across, rightDir) < 0.0) across = -across;
      vec3 up = abs(n.z) > 0.5 ? forward : vec3(0, 0, 1);
      float detail = 0.95 / (1.0 + d * 0.22);
      vec3 bump = normalize(n + (across * fine.x - up * fine.y) * detail);

      vec3 base = radiance(at.xy);
      float e = 0.22;
      vec2 grad = vec2(luma(radiance(at.xy + vec2(e, 0))) - luma(radiance(at.xy - vec2(e, 0))),
        luma(radiance(at.xy + vec2(0, e))) - luma(radiance(at.xy - vec2(0, e))));
      vec3 toward = normalize(vec3(grad * 1.7, 0.55));
      // Retirer l'éclairage déjà calculé rend l'albédo des murs et du sol.
      vec3 own = isActor || isHand ? lit : clamp(lit / (0.3 + 0.9 * base), 0.0, 1.0);
      // Le décor porte déjà l'éclairage calculé. La normale ne change que
      // l'écart à sa surface plane ; un personnage, lui, reçoit tout.
      lit *= clamp(1.0 + 1.15 * (dot(bump, toward) - dot(n, toward)) * min(luma(base) * 1.6, 1.3)
        + 0.5 * (dot(bump, viewDir) - dot(n, viewDir)), 0.25, 2.2);
      if (isActor) {
        vec3 fall = clamp(base * exposure + carried / (1.0 + d * d * 0.55), 0.0, 1.8);
        lit *= mix(vec3(0.4), vec3(1.12), fall) * (0.72 + 0.5 * max(dot(bump, toward), 0.0));
        lit *= mix(1.0, 0.86, smoothstep(2.0, 8.0, d));
      } else if (isHand) {
        lit *= mix(vec3(0.62), vec3(1.12), clamp(base * exposure + 0.25, 0.0, 1.0)) * (0.8 + 0.35 * max(dot(bump, toward), 0.0));
      } else {
        // Grain procédural : la texture agrandie garde du détail de près.
        vec2 q = abs(n.z) > 0.5 ? at.xy : vec2(dot(at.xy, across.xy), at.z);
        float grain = fbm(q * 34.0) - 0.5 + (noise(q * 170.0) - 0.5) * 0.45 * smoothstep(2.0, 0.6, d);
        lit *= 1.0 + grain * 0.3 * smoothstep(5.0, 1.0, d);
      }

      // Reflets de chaque lampe, avec Fresnel de Schlick.
      float rough = isHand || isActor ? 24.0 : mix(16.0, 70.0, gloss * 2.0);
      float gleam = isHand ? 0.55 * smoothstep(0.4, 0.05, luma(raw)) + 0.12 : isActor ? 0.16 : floor_ ? 0.1 + gloss * 1.7 : 0.1 + gloss * 0.5;
      vec3 spec = vec3(0.0), blocked = vec3(0.0);
      for (int i = 0; i < lampCount; i++) {
        vec3 l = lamps[i].xyz - at;
        float dist2 = dot(l, l);
        l /= sqrt(dist2);
        vec3 h = normalize(l + viewDir);
        float k = pow(max(dot(bump, h), 0.0), rough) * max(dot(bump, l), 0.0);
        vec2 way = isHand ? vec2(0.0, 1.0) : shade(i, at, isActor ? 0.16 : 0.02);
        spec += lampTints[i] * k * lamps[i].w * (0.25 + fresnel(max(dot(viewDir, h), 0.0)) * 6.0) / (0.5 + dist2) * way.y * (1.0 - way.x);
        // Même atténuation que le calcul de la salle : on ôte la part de
        // cette lampe. Elle est renforcée, sinon les rebonds la noient.
        vec2 flat2 = lamps[i].xy - at.xy;
        float fall = 1.0 + dot(flat2, flat2);
        blocked += lampTints[i] * lamps[i].w / (fall * fall) * way.x * way.y;
      }
      lit *= 1.0 - clamp(blocked / (base + 0.12) * 2.1, 0.0, 0.7);
      lit += spec * gleam * min(luma(base) * 1.5 + 0.15, 1.0);

      // Occlusion ambiante depuis les profondeurs voisines.
      if (!isHand) {
        float occ = 0.0;
        float reach = clamp(30.0 / d, 4.0, 34.0);
        float turn = hash(floor(p)) * 0.785;
        for (int i = 0; i < 10; i++) {
          float a = float(i) * 0.62832 + turn;
          float r = reach * (0.35 + 0.065 * float(i));
          vec2 q = clamp(p + vec2(cos(a), sin(a)) * r, vec2(1.0), vec2(${W - 1}.0, ${H - 1}.0));
          float other = min(roomDepth(q), cover(q, wallAt(q.x)));
          vec3 to = place(q.x, q.y / ${H}.0 - 0.5, other) - at;
          float len = length(to);
          occ += max(dot(to / max(len, 1e-3), n) - 0.12, 0.0) * smoothstep(0.75, 0.08, len);
        }
        lit *= 1.0 - clamp(occ * 0.17, 0.0, 0.62);
      }

      // Réflexion plane exacte : le rayon rebondit au sol puis touche le mur.
      if (floor_ && !isActor && !isHand) {
        float facing = clamp(viewDir.z, 0.0, 1.0);
        float mirror = clamp(gloss * 1.25 + wet * 0.2, 0.0, 0.75) * (0.18 + 0.82 * pow(1.0 - facing, 3.0));
        if (mirror > 0.01) {
          float h = (wall - d) * 0.5 / d;
          float sy = h < 1.0 ? 0.5 + (0.5 - h) / wall : 0.5 - 0.5 / (3.0 * d);
          vec2 wave = (vec2(noise(at.xy * 9.0 + time * 0.5 * (1.0 - still)), noise(at.yx * 11.0 - time * 0.4 * (1.0 - still))) - 0.5);
          vec2 q = vec2(p.x, sy * ${H}.0) + (wave * 13.0 + fine * 16.0) / d;
          vec3 seen = vec3(0.0);
          for (int i = -1; i < 2; i++) seen += linear(pixel(clamp(q + vec2(0.0, float(i) * 3.0), vec2(0.0), vec2(${W - 1}.0, ${H - 1}.0))));
          if (solid(q, 1.0) < 0.3) lit = lit * (1.0 - mirror * 0.4) + seen / 3.0 * mirror;
        }
      }

      if (isActor || isHand) {
        // Contour de Fresnel et lumière qui traverse la peau.
        float edge = pow(clamp(length(round_) * 0.75, 0.0, 1.0), 2.4);
        vec2 dir = round_ / max(length(round_), 0.001);
        vec3 back = radiance(at.xy + forward.xy * 0.6 + rightDir.xy * dir.x * 0.6);
        float top_ = 0.35 + 0.65 * max(-dir.y, 0.0);
        lit += edge * back * top_ * (isHand ? 0.05 : 0.13) * (0.35 + own * 2.6);
        lit += skin(raw) * vec3(0.42, 0.1, 0.035) * back * (0.1 + 0.32 * edge) * 0.42;
      }

      if (wet > 0.01 && !isHand) {
        float shaft = floor_ ? 0.55 : abs(n.z) > 0.5 ? 1.0 : smoothstep(0.75, 0.0, at.z) * 0.9 + 0.15;
        vec2 q = abs(n.z) > 0.5 ? at.xy : vec2(dot(at.xy, across.xy), at.z);
        lit += caustic(q * 7.0) * wet * shaft * (base * 0.7 + carried * 0.3) * (0.05 + own * 1.2) / (1.0 + d * 0.3);
      }

      // Brouillard volumétrique : le calcul des lampes occultées par les
      // murs est relu le long du regard, donc les faisceaux s'arrêtent aux angles.
      float far = min(d, 9.0);
      float jitter = hash(floor(p) + 0.5);
      vec3 air = vec3(0.0);
      float trans = 1.0, dt = far / float(steps);
      float drift = still > 0.5 ? 0.0 : time * 0.12;
      if (!isHand) for (int i = 0; i < steps; i++) {
        vec3 q = place(p.x, v, (float(i) + jitter) * dt);
        float mist = 0.35 + 1.3 * smoothstep(0.35, 0.8, fbm(q.xy * 1.6 + vec2(drift, q.z * 1.4 - drift * 0.6)));
        float a = 1.0 - exp(-mist * fogDensity * (0.55 + 0.9 * (1.0 - q.z)) * dt);
        air += trans * a * (radiance(q.xy) * 0.5 + fogTint);
        trans *= 1.0 - a;
      }
      lit = lit * trans + air;
      color = vec4(max(lit, 0.0), 1.0);
    }`;

  // Diffusion simple de Rayleigh et de Mie entre l'œil et chaque plan
  // lointain. `planes` vaut 1 au ciel et décroît vers les plans proches.
  const AIR = `#version 300 es
    precision highp float;
    uniform sampler2D planes;
    uniform vec2 sun, target;
    uniform vec3 sunTint;
    uniform float height, horizon, haze, force;
    out vec4 color;
    vec3 ray(vec2 p) { return normalize(vec3((p.x - ${W / 2}.0) / 330.0, (horizon - p.y) / 330.0, 1.0)); }
    void main() {
      vec2 p = vec2(gl_FragCoord.x, target.y - gl_FragCoord.y) * ${W}.0 / target.x;
      float far = texture(planes, p / vec2(${W}.0, ${H}.0)).a;
      vec3 view = ray(p);
      float sky = smoothstep(0.8, 1.0, far);
      float path = mix(far * far * 4.0, 0.8 / (max(view.y, 0.0) + 0.16), sky);
      vec3 rayleigh = vec3(0.058, 0.135, 0.331), mie = vec3(0.05 + 0.2 * haze);
      vec3 through = exp(-(rayleigh + mie * 0.5) * 0.42 / (height + 0.09));
      vec3 lost = exp(-(rayleigh + mie) * path);
      float c = dot(view, ray(sun)), g = 0.76;
      vec3 source = (rayleigh * 0.75 * (1.0 + c * c) + mie * (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5) * 0.5) / (rayleigh + mie);
      vec3 light = sunTint * through * source * 1.25 + vec3(0.012, 0.02, 0.045);
      light = light * 0.55 / (1.0 + light * 0.7);
      float veil = (1.0 - dot(lost, vec3(0.3333))) * force * mix(0.75, 0.3, sky);
      color = vec4(pow(light, vec3(0.4545)) * veil, veil);
    }`;

  // Rayons de l'astre : chaque pixel remonte vers lui et compte le ciel
  // clair traversé. Tout ce qui est dessiné devant y découpe une ombre.
  const RAYS = `#version 300 es
    precision highp float;
    uniform sampler2D scene, planes, matte;
    uniform vec2 sun, target;
    uniform vec3 sunTint;
    uniform float force;
    uniform int steps;
    out vec4 color;
    float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    void main() {
      vec2 p = vec2(gl_FragCoord.x, target.y - gl_FragCoord.y) * ${W}.0 / target.x;
      vec2 way = sun - p;
      float span = length(way), jitter = hash(gl_FragCoord.xy), sum = 0.0, total = 0.0;
      for (int i = 0; i < steps; i++) {
        float t = (float(i) + jitter) / float(steps);
        vec2 q = p + way * t, uv = clamp(q / vec2(${W}.0, ${H}.0), 0.002, 0.998);
        float w = 0.25 + t;
        vec3 c = texture(scene, uv).rgb;
        float body = max(texture(matte, vec2(uv.x, uv.y * 0.5)).a, texture(matte, vec2(uv.x, uv.y * 0.5 + 0.5)).a);
        float open = smoothstep(0.6, 0.98, texture(planes, uv).a) * (1.0 - body);
        sum += w * open * smoothstep(0.22, 0.85, dot(c, vec3(0.3, 0.59, 0.11)));
        total += w;
      }
      // Phase de Mie : la lueur se concentre autour de l'astre.
      float near = 0.5 * exp(-span / 80.0) + 0.5 * exp(-span / 260.0);
      color = vec4(sunTint * pow(sum / total, 2.0) * near * force, 1.0);
    }`;

  // Particules instanciées. Aucun tampon : la trajectoire entière découle
  // du numéro d'instance et de l'horloge du jeu.
  const SPECK = `#version 300 es
    precision highp float;
    uniform sampler2D light;
    uniform float time;
    uniform int mode, jetCount;
    uniform vec3 tintA, tintB, ambient;
    uniform float glows, rises, speed, streak;
    uniform vec4 jets[${MAX_JETS}];
    out vec2 at;
    out vec4 tone;
    out float depth, sharp;
    float h(float k) { return fract(sin(float(gl_InstanceID) * 12.9898 + k * 78.233) * 43758.5453); }
    float h2(float a, float b) { return fract(sin(a * 12.9898 + b * 78.233) * 43758.5453); }
    const float TAU = 6.2831853;
    vec2 corner() { return vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0; }
    void hide() { gl_Position = vec4(2.0, 2.0, 0.0, 1.0); }
    void put(vec2 p, vec2 axis, float half_, float width) {
      vec2 c = corner();
      p += axis * c.y * half_ + vec2(-axis.y, axis.x) * c.x * width;
      at = c;
      gl_Position = vec4(p.x / ${W / 2}.0 - 1.0, 1.0 - p.y / ${H / 2}.0, 0.0, 1.0);
    }`;

  const SIDE_SPECK = `${SPECK}
    uniform sampler2D roofs;
    uniform float cam, wind, slant, ground, lightX;
    uniform vec3 sunTint;
    uniform float outdoor;
    float roof(float x) { return texelFetch(roofs, ivec2(clamp(x, 0.0, ${W - 1}.0), 0), 0).r; }
    vec3 lamps(vec2 p) {
      vec3 s = texture(light, vec2((p.x - lightX) / 768.0, p.y / 384.0)).rgb;
      return s / max(1.0 - s, 0.12);
    }
    void main() {
      at = vec2(0.0); tone = vec4(0.0); depth = 1.0; sharp = 0.0;
      vec2 p, axis = vec2(0.0, 1.0);
      float size, len, a;
      vec3 tint = h(9.0) < 0.6 ? tintA : tintB;
      if (mode == 0) {
        // L'air ambiant : averse, neige, cendres, braises, pollen.
        float z = 0.5 + 0.85 * h(1.0), wave = sin(h(2.0) * TAU + time * (0.75 + z));
        float dx = streak > 0.0 ? wind - 35.0 * time : wind * 1.6 + wave * 6.0;
        p.x = mod(h(3.0) * 4643.0 - cam * z + dx * z, ${W + 24}.0) - 12.0;
        float f = fract(h(4.0) + speed * z * time / (ground + 24.0));
        p.y = (rises > 0.5 ? 1.0 - f : f) * (ground + 24.0) - 12.0;
        if (streak > 0.0 && p.y > roof(p.x)) { hide(); return; }
        axis = normalize(vec2(slant, 1.0));
        size = streak > 0.0 ? 0.3 + 0.2 * z : 0.4 + 0.5 * z * h(5.0);
        len = streak > 0.0 ? streak * z : size;
        a = min(1.0, min(f, 1.0 - f) * 13.0) * (streak > 0.0 ? 0.34 : 0.3 + 0.25 * wave);
        depth = z;
        sharp = streak > 0.0 ? 1.0 : 0.0;
      } else if (mode == 1) {
        // Couronne d'éclaboussures là où la goutte touche toit ou chaussée.
        float drop = float(gl_InstanceID / 5), beat = time * (1.5 + h2(drop, 1.0)) + h2(drop, 2.0);
        p.x = mod(h2(drop, floor(beat) + 3.0) * 7919.0 - cam, ${W + 32}.0) - 16.0;
        p.y = roof(p.x) + 1.0 + 9.0 * h2(drop, floor(beat) + 5.0) * step(ground - 1.0, roof(p.x));
        float t = fract(beat) * 0.6, side = float(gl_InstanceID % 5) * 0.5 - 1.0;
        if (t > 0.34) { hide(); return; }
        p += vec2(side * 34.0 * t, -(46.0 + 22.0 * h(6.0)) * t + 260.0 * t * t);
        size = len = 0.5;
        a = (1.0 - t / 0.34) * 0.75;
      } else {
        // Embruns : filet qui tombe, pas dans l'eau, bassin, roue.
        vec4 jet = jets[gl_InstanceID % jetCount];
        float life = 0.38 + 0.3 * h(1.0), beat = time / life + h(2.0);
        float t = jet.z < 0.0 ? fract(beat) * life : jet.z;
        if (t > life) { hide(); return; }
        float turn = jet.z < 0.0 ? h2(float(gl_InstanceID), floor(beat)) : h(3.0);
        bool mist = gl_InstanceID % 7 == 0;
        float dir = turn * 2.0 - 1.0;
        if (mist) {
          p = jet.xy + vec2(dir * 11.0 + slant * -30.0 * t, -5.0 - 24.0 * t);
          size = len = 3.0 + 16.0 * t;
          a = 0.11 * sin(t / life * 3.14159) * min(jet.w, 1.0);
        } else {
          vec2 v = vec2(dir * 52.0, -(38.0 + 88.0 * h(4.0) * (1.0 - dir * dir * 0.6))) * (0.5 + 0.5 * jet.w);
          p = jet.xy + v * t + vec2(0.0, 150.0 * t * t);
          if (p.y > jet.y + 7.0) { hide(); return; }
          axis = normalize(v + vec2(0.0, 300.0 * t) + 0.001);
          size = 0.42 + 0.35 * h(5.0);
          len = size * 1.9;
          a = (1.0 - t / life) * 0.85 * min(1.0, jet.w);
        }
      }
      put(p, axis, len, size);
      vec3 lit = tint * (lamps(p) * 0.75 + sunTint * outdoor * 0.8 + ambient);
      // Une braise émet assez pour déborder. L'eau ne fait que réfléchir.
      tone = vec4(mix(lit, tint * tint * 1.7, glows) * a, a * (1.0 - glows) * 0.6);
    }`;

  const FPS_SPECK = `${SPECK}
    uniform sampler2D depths;
    uniform vec4 eye;
    uniform vec2 room;
    uniform float plane;
    void main() {
      at = vec2(0.0); tone = vec4(0.0); depth = 9.0; sharp = 0.0;
      vec3 q;
      float a, size;
      vec3 tint = h(9.0) < 0.6 ? tintA : tintB;
      if (mode == 0) {
        // Volume répété autour de l'œil, mais ancré à la salle.
        const float BOX = 7.0;
        float phase = h(1.0) * TAU, f = fract(h(2.0) + time * speed * (0.12 + 0.2 * h(3.0)));
        vec2 sway = vec2(sin(time * 0.5 + phase), cos(time * 0.43 + phase * 2.0)) * 0.12;
        q.xy = eye.xy + (fract(vec2(h(4.0), h(5.0)) + sway / BOX - eye.xy / BOX) - 0.5) * BOX;
        q.z = rises > 0.5 ? f : 1.0 - f;
        a = min(1.0, min(f, 1.0 - f) * 8.0) * (0.45 + 0.3 * sin(time * 1.3 + phase));
        size = 0.0032 + 0.0036 * h(6.0);
      } else {
        vec4 jet = jets[gl_InstanceID % jetCount];
        float t = jet.z, turn = h(1.0) * TAU, out_ = (0.12 + 0.5 * h(2.0)) * t;
        q = vec3(jet.xy + vec2(cos(turn), sin(turn)) * out_, (0.35 + 0.9 * h(3.0)) * t - 2.6 * t * t);
        if (q.z < 0.0) { hide(); return; }
        a = 0.9;
        size = 0.0042;
      }
      vec2 r = q.xy - eye.xy;
      float d = dot(r, eye.zw), s = r.y * eye.z - r.x * eye.w;
      if (d < 0.35) { hide(); return; }
      vec2 p = vec2(${W / 2}.0 * (1.0 + s / (d * plane)), ${H / 2}.0 + (0.5 - q.z) * ${H}.0 / d);
      if (p.x < 0.0 || p.x >= ${W}.0 || texelFetch(depths, ivec2(int(p.x * 0.5), 0), 0).r < d) { hide(); return; }
      size = clamp(size * ${H}.0 / d, 0.4, 1.5);
      put(p, vec2(0.0, 1.0), size, size);
      depth = d;
      a *= smoothstep(0.35, 1.1, d) / (1.0 + d * 0.22);
      vec3 lit = tint * (texture(light, q.xy / room).rgb * 0.7 + ambient);
      tone = vec4(mix(lit, tint * tint * 2.2, glows) * a, a * (1.0 - glows) * 0.4);
    }`;

  // Occultation par les silhouettes : le grain passe derrière un corps
  // plus proche que lui.
  const DOT = side => `#version 300 es
    precision highp float;
    uniform sampler2D matte;
    uniform vec2 target;
    uniform vec4 actors[${MAX_ACTORS}];
    uniform int actorCount;
    in vec2 at;
    in vec4 tone;
    in float depth, sharp;
    out vec4 color;
    void main() {
      vec2 uv = vec2(gl_FragCoord.x, target.y - gl_FragCoord.y) / target;
      float body = texture(matte, vec2(uv.x, uv.y * 0.5)).a;
      ${side ? "if (depth < 0.9 && body > 0.5) discard;" : `
      if (texture(matte, vec2(uv.x, uv.y * 0.5 + 0.5)).a > 0.5) discard;
      if (body > 0.6) for (int i = 0; i < actorCount; i++)
        if (uv.x * ${W}.0 >= actors[i].x && uv.x * ${W}.0 <= actors[i].y && actors[i].z < depth) discard;`}
      float r = mix(dot(at, at), at.x * at.x * 0.5 + at.y * at.y * 0.6, sharp);
      color = tone * smoothstep(1.0, 0.25, r);
    }`;

  // Cartes d'ombre polaires, une ligne par lampe : distance et hauteur du
  // corps le plus gênant, distance du premier mur. `walls` garde ces
  // dernières tant que le plan de la salle ne change pas.
  function shadowMap(lamps, blockers, open, walls = new Map()) {
    const data = new Float32Array(SHADOW_BINS * MAX_LAMPS * 4);
    lamps.forEach(([x, y, z], row) => {
      const key = `${x},${y}`;
      let ends = walls.get(key);
      if (!ends) {
        ends = new Float32Array(SHADOW_BINS);
        for (let i = 0; i < SHADOW_BINS; i++) {
          const a = (i + 0.5) / SHADOW_BINS * Math.PI * 2, dx = Math.cos(a) * 0.05, dy = Math.sin(a) * 0.05;
          let n = 1;
          while (n < 160 && open(Math.floor(x + dx * n), Math.floor(y + dy * n))) n++;
          ends[i] = n * 0.05;
        }
        walls.set(key, ends);
      }
      const line = row * SHADOW_BINS * 4;
      for (let i = 0; i < SHADOW_BINS; i++) {
        data[line + i * 4] = 99;
        data[line + i * 4 + 2] = ends[i];
      }
      for (const [bx, by, radius, top] of blockers) {
        const distance = Math.hypot(bx - x, by - y);
        // Une lanterne n'est pas masquée par le meuble qui la porte.
        if (distance < 0.2 || distance > 6) continue;
        const middle = Math.atan2(by - y, bx - x) / Math.PI / 2 * SHADOW_BINS - 0.5;
        const half = Math.asin(Math.min(1, radius / distance)) / Math.PI / 2 * SHADOW_BINS;
        for (let i = Math.ceil(middle - half); i <= middle + half; i++) {
          const at = line + (i & SHADOW_BINS - 1) * 4;
          const before = data[at];
          // De deux corps alignés, garder celui dont l'ombre porte le plus loin.
          if (before < 99 && (data[at + 1] - z) / before >= (top - z) / distance) continue;
          data[at] = distance;
          data[at + 1] = top;
        }
      }
    });
    return data;
  }

  // Ne garder que l'émissif : couleur vive et saturée, ou reflet au-delà
  // du blanc. Un mur de plâtre éclairé ne déborde pas.
  const BRIGHT = `#version 300 es
    precision highp float;
    uniform sampler2D source;
    uniform vec2 texel;
    out vec4 color;
    void main() {
      vec2 uv = gl_FragCoord.xy * texel;
      vec3 sum = vec3(0.0);
      for (int i = 0; i < 4; i++) {
        vec3 c = texture(source, uv + (vec2(float(i & 1), float(i >> 1)) - 0.5) * texel).rgb;
        float high = max(c.r, max(c.g, c.b)), low = min(c.r, min(c.g, c.b));
        float vivid = smoothstep(0.35, 0.85, (high - low) / max(high, 1e-3)) * smoothstep(0.32, 0.75, high);
        sum += min(c, 6.0) * (vivid * 0.8 + smoothstep(0.95, 1.6, high)) / (1.0 + high * 0.25);
      }
      color = vec4(sum * 0.25, 1.0);
    }`;

  const BLUR = `#version 300 es
    precision highp float;
    uniform sampler2D source;
    uniform vec2 texel;
    out vec4 color;
    void main() {
      vec2 uv = gl_FragCoord.xy * texel;
      vec3 sum = texture(source, uv).rgb * 0.2;
      for (int i = 0; i < 4; i++) {
        vec2 d = vec2(float(i & 1) * 2.0 - 1.0, float(i >> 1) * 2.0 - 1.0);
        sum += texture(source, uv + d * texel * 0.75).rgb * 0.125;
        sum += texture(source, uv + d.yx * vec2(1.0, 0.0) * texel * 1.6).rgb * 0.0375;
        sum += texture(source, uv + d.yx * vec2(0.0, 1.0) * texel * 1.6).rgb * 0.0375;
      }
      color = vec4(sum / 1.0, 1.0);
    }`;

  const FINAL = `#version 300 es
    precision highp float;
    uniform sampler2D source, scene, bloomA, bloomB, bloomC;
    uniform float bloom, exposure, aces, reduced;
    uniform vec2 target;
    out vec4 color;
    float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    // Courbe ACES, ajustement de Stephen Hill (matrices comprises).
    vec3 filmic(vec3 c) {
      c = mat3(0.59719, 0.076, 0.0284, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c;
      c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
      return mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c;
    }
    vec3 encode(vec3 c) {
      c = clamp(c, 0.0, 1.0);
      return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
    }
    vec3 original(vec2 uv) {
      vec3 c = texture(scene, vec2(uv.x, 1.0 - uv.y)).rgb;
      return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
    }
    void main() {
      vec2 uv = gl_FragCoord.xy / target;
      vec3 c = texture(source, uv).rgb;
      if (reduced > 0.5) {
        // Éclairage calculé en demi-définition : le rapporter aux mêmes
        // échantillons, puis l'appliquer aux pixels nets de la scène.
        vec2 size = target * 0.5, at = uv * size - 0.5, k = fract(at);
        vec2 a = (floor(at) + 0.5) / size, b = a + 1.0 / size;
        vec3 base = mix(mix(original(a), original(vec2(b.x, a.y)), k.x), mix(original(vec2(a.x, b.y)), original(b), k.x), k.y);
        c *= clamp((original(uv) + 0.004) / (base + 0.004), 0.0, 6.0);
      }
      c += (texture(bloomA, uv).rgb * 0.45 + texture(bloomB, uv).rgb * 0.35 + texture(bloomC, uv).rgb * 0.3) * bloom;
      vec3 curve = filmic(c * exposure);
      vec3 graded = mix(min(c, 1.0), curve, aces);
      // La courbe délave les teintes vives : leur rendre leur saturation.
      graded = max(vec3(0.0), mix(vec3(dot(graded, vec3(0.2126, 0.7152, 0.0722))), graded, 1.0 + 0.32 * aces));
      vec2 e = uv - 0.5;
      graded *= 1.0 - 0.28 * smoothstep(0.16, 0.52, dot(e, e));
      color = vec4(encode(graded) + (hash(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
    }`;

  function create(tierId = "high", allowSoftware = false) {
    const context = host.KageRendering?.openGl?.(W * 2, H * 2, allowSoftware);
    if (!context) return null;
    const { canvas, gl, program, texture, surface } = context;
    let lost = false, tier = TIERS[tierId] || TIERS.high;
    canvas.addEventListener("webglcontextlost", () => { lost = true; });
    let shaders;
    try {
      shaders = { side: program(SIDE), fps: program(FPS), bright: program(BRIGHT), blur: program(BLUR), final: program(FINAL),
        air: program(AIR), rays: program(RAYS), sideSpeck: program(DOT(true), SIDE_SPECK), fpsSpeck: program(DOT(false), FPS_SPECK) };
    } catch (error) {
      console.warn(error.message);
      return null;
    }
    gl.bindVertexArray(gl.createVertexArray());
    const inputs = { scene: texture(gl.LINEAR), matte: texture(gl.LINEAR), light: texture(gl.LINEAR), room: texture(gl.LINEAR),
      albedo: texture(gl.LINEAR), planes: texture(gl.LINEAR) };
    for (const name of ["depths", "shadows", "roofs"]) {
      inputs[name] = texture(gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    }
    const rays = surface(W / 2, H / 2);
    const lits = {};
    const litFor = scale => lits[scale] ||= surface(W * 2 * scale, H * 2 * scale);
    const glow = [1, 2, 4, 8].map(n => surface(Math.ceil(W / 2 / n), Math.ceil(H / 2 / n)));

    // Silhouettes redessinées pendant la scène. Voir solid() plus haut.
    const layer = document.createElement("canvas");
    layer.width = W;
    layer.height = H * 2;
    const pen = layer.getContext("2d");
    pen.imageSmoothingEnabled = false;
    // Éloignement des plans peints : opaque au ciel, transparent de près.
    const planes = document.createElement("canvas");
    planes.width = W;
    planes.height = H;
    const far = planes.getContext("2d");
    let recording = false, side_ = false, slot = 0, bakedRoom = null, bakedWalls = null, painted = false, drawn = 0;

    function upload(target, source) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, target);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
    }

    function uploadRow(target, data, format, type, width, height = 1) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, target);
      gl.texImage2D(gl.TEXTURE_2D, 0, format, width, height, 0, type, gl.FLOAT, data);
    }

    // Avec `count`, dessine autant de carrés instanciés par-dessus la cible.
    function run(shader, target, textures, values, count = 0) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target?.buffer || null);
      gl.viewport(0, 0, target?.width || W * 2, target?.height || H * 2);
      gl.useProgram(shader.p);
      let unit = 0;
      for (const [name, value] of Object.entries(textures)) {
        if (!shader.uniforms[name]) continue;
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, value);
        gl.uniform1i(shader.uniforms[name], unit++);
      }
      for (const [name, value] of Object.entries(values)) {
        const list = shader.uniforms[name + "[0]"], at = list || shader.uniforms[name];
        if (!at) continue;
        if (list) { if (value.length) gl[`uniform${value[0].length}fv`](at, value.flat()); }
        else if (Array.isArray(value)) gl[`uniform${value.length}fv`](at, value);
        else if (/Count$|^(steps|mode)$/.test(name)) gl.uniform1i(at, value);
        else gl.uniform1f(at, value);
      }
      if (!count) return gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
      gl.disable(gl.BLEND);
      drawn += count;
    }

    function finish(ctx, shader, textures, { specks = [], ...view }) {
      recording = false;
      drawn = 0;
      const lit = litFor(tier.scale);
      upload(inputs.scene, ctx.canvas);
      upload(inputs.matte, layer);
      if (side_ && painted) upload(inputs.planes, planes);
      if (side_) run(shaders.rays, rays, { scene: inputs.scene, planes: inputs.planes, matte: inputs.matte },
        { sun: view.sun, sunTint: view.sunTint, force: painted ? view.beams : 0, steps: tier.rays, target: [rays.width, rays.height] });
      run(shader, lit, { scene: inputs.scene, matte: inputs.matte, ...textures },
        { ...view, steps: tier.fog, target: [lit.width, lit.height] });
      for (const { count, ...speck } of specks) {
        const n = Math.round(count * tier.particles);
        if (n) run(side_ ? shaders.sideSpeck : shaders.fpsSpeck, lit, { matte: inputs.matte, ...textures },
          { ...view, ...speck, target: [lit.width, lit.height] }, n);
      }
      let from = lit;
      glow.forEach((to, i) => {
        run(i ? shaders.blur : shaders.bright, to, { source: from.texture }, { texel: [1 / to.width, 1 / to.height] });
        from = to;
      });
      run(shaders.final, null, { source: lit.texture, scene: inputs.scene, bloomA: glow[1].texture, bloomB: glow[2].texture, bloomC: glow[3].texture },
        { bloom: view.bloom ?? 0.95, exposure: view.gain ?? 1.75, aces: 0.7, reduced: tier.scale < 1 ? 1 : 0, target: [W * 2, H * 2] });
      ctx.save();
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(canvas, 0, 0, W, H);
      ctx.restore();
      return true;
    }

    return {
      get lost() { return lost; },
      setTier(id) { tier = TIERS[id] || tier; },
      get recording() { return recording; },
      begin(side) {
        recording = true;
        side_ = side;
        slot = 0;
        painted = false;
        pen.setTransform(1, 0, 0, 1, 0, 0);
        pen.clearRect(0, 0, W, H * 2);
      },
      get particles() { return drawn; },
      // Le premier plan déclaré est le ciel, les suivants le recouvrent.
      plane(image, { x, y, width, height }, distance) {
        far.globalCompositeOperation = painted ? "destination-out" : "copy";
        far.globalAlpha = 1;
        if (!painted) far.fillRect(0, 0, W, H);
        else {
          far.globalAlpha = 1 - distance;
          far.drawImage(image, x, y, width, height);
        }
        painted = true;
      },
      // Voile atmosphérique posé sur les plans lointains, avant le monde.
      air(ctx, view) {
        if (lost || !painted) return;
        upload(inputs.planes, planes);
        run(shaders.air, null, { planes: inputs.planes }, { ...view, target: [W * 2, H * 2] });
        ctx.drawImage(canvas, 0, 0, W, H);
      },
      // À appeler quand le monde est peint mais pas encore éclairé.
      albedo(ctx) { if (!lost) upload(inputs.albedo, ctx.canvas); },
      // 0 : corps des personnages. 1 : objets proches ou mains. -1 : rien.
      select(next) {
        const before = slot;
        slot = next;
        return before;
      },
      // Reprend le dernier dessin avec sa transformation et son opacité.
      echo(from, method, args) {
        if (!recording || slot < 0) return;
        const m = from.getTransform();
        // L'image du jeu contient deux pixels par unité logique.
        pen.setTransform(m.a / 2, m.b / 2, m.c / 2, m.d / 2, m.e / 2, m.f / 2 + slot * H);
        pen.globalAlpha = from.globalAlpha;
        if (method === "fillRect") pen.fillStyle = "#fff";
        pen[method](...args);
        // Un objet posé devant un corps en retire la partie cachée.
        if (side_ && slot === 1) {
          pen.setTransform(m.a / 2, m.b / 2, m.c / 2, m.d / 2, m.e / 2, m.f / 2);
          pen.globalCompositeOperation = "destination-out";
          pen[method](...args);
          pen.globalCompositeOperation = "source-over";
        }
      },
      side(ctx, view) {
        if (lost) return false;
        if (view.lightmap) upload(inputs.light, view.lightmap);
        const { lightmap, roofs, ...values } = view;
        uploadRow(inputs.roofs, roofs, gl.R32F, gl.RED, W);
        return finish(ctx, shaders.side, { light: inputs.light, albedo: inputs.albedo, rays: rays.texture, roofs: inputs.roofs }, values);
      },
      fps(ctx, view) {
        if (lost) return false;
        const { depths, baked, blockers, open, ...values } = view;
        uploadRow(inputs.depths, depths, gl.R32F, gl.RED, depths.length);
        if (bakedRoom !== baked) bakedWalls = new Map();
        uploadRow(inputs.shadows, shadowMap(view.lamps, blockers, open, bakedWalls), gl.RGBA32F, gl.RGBA, SHADOW_BINS, MAX_LAMPS);
        if (bakedRoom !== baked) {
          bakedRoom = baked;
          const texels = new Float32Array(baked.width * baked.height * 4);
          for (let i = 0, j = 0; j < baked.data.length; i += 4, j += 3) {
            texels[i] = baked.data[j];
            texels[i + 1] = baked.data[j + 1];
            texels[i + 2] = baked.data[j + 2];
          }
          gl.bindTexture(gl.TEXTURE_2D, inputs.room);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, baked.width, baked.height, 0, gl.RGBA, gl.FLOAT, texels);
        }
        return finish(ctx, shaders.fps, { light: inputs.room, albedo: inputs.scene, depths: inputs.depths, shadows: inputs.shadows }, values);
      },
      dispose() { gl.getExtension("WEBGL_lose_context")?.loseContext(); },
    };
  }

  host.KagePostfx = { create, shadowMap, SHADOW_BINS, MAX_ACTORS, MAX_LAMPS, MAX_POOLS, MAX_JETS };
})(typeof window !== "undefined" ? window : module.exports);

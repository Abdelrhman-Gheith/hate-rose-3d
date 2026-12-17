import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const PARTICLE_COUNT = 25000;
const ATLAS_COLS = 8;
const ATLAS_ROWS = 16;
const ATLAS_CELLS = ATLAS_COLS * ATLAS_ROWS; // 128 cells (256x128 each in 2048x2048)
const HERO_CELL_COUNT = 84; // ~65.6% of atlas cells ("I hate you Roro" + standalone "Roro")
const ARABIC_CELL_START = 84;
const ARABIC_CELL_END = 103; // 19 cells (~14.8%) are "بكرهك Roro"

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5)); // ~2.399963 rad

// Deterministic PRNG for reproducible botanical beauty
function createRng(seed = 1337) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Builds a 2048x2048 HTML5 Canvas Texture Atlas with 8x16 (128) cells.
 * - Cells 0..55: "I hate you Roro" in varied crisp modern typography
 * - Cells 56..83: Standalone glowing "Roro" weighted heavily
 * - Cells 84..102: "بكرهك Roro" in bold connected Arabic + English "Roro"
 * - Cells 103..127: Multilingual phrases with "Roro" appended
 */
function createTextAtlas() {
  const size = 2048;
  const cellW = size / ATLAS_COLS; // 256
  const cellH = size / ATLAS_ROWS; // 128

  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  ctx.clearRect(0, 0, size, size);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const STANDALONE_RORO_START = 56;

  const heroHateVariants = [
    { text: "I hate you Roro", font: '800 36px "Inter", sans-serif' },
    { text: "I hate you Roro", font: '700 35px "Inter", sans-serif' },
    { text: "I HATE YOU RORO", font: '800 31px "Inter", sans-serif' },
    { text: "I hate you, Roro", font: '700 34px "Inter", sans-serif' },
    { text: "i hate you Roro", font: '700 35px "Inter", sans-serif' },
  ];

  const standaloneRoroVariants = [
    { text: "Roro", font: '800 58px "Inter", sans-serif' },
    { text: "RORO", font: '800 52px "Inter", sans-serif' },
    { text: "Roro", font: '700 56px "Inter", sans-serif' },
    { text: "Roro.", font: '800 54px "Inter", sans-serif' },
  ];

  const arabicVariants = [
    { text: "بكرهك Roro", font: '800 42px "Cairo", sans-serif' },
    { text: "بكرهك Roro", font: '700 40px "Tajawal", sans-serif' },
    { text: "بكرهك Roro", font: '800 38px "Cairo", sans-serif' },
  ];

  const otherLanguages = [
    { text: "Je te déteste Roro", font: '600 28px "Inter", sans-serif' },
    { text: "Te odio Roro", font: '700 33px "Inter", sans-serif' },
    { text: "Ti odio Roro", font: '700 33px "Inter", sans-serif' },
    { text: "Ich hasse dich Roro", font: '600 26px "Inter", sans-serif' },
    { text: "嫌いだ Roro", font: '700 36px "Inter", sans-serif' },
    { text: "싫어해 Roro", font: '700 35px "Inter", sans-serif' },
    { text: "Eu te odeio Roro", font: '600 29px "Inter", sans-serif' },
    { text: "Я ненавижу тебя Roro", font: '600 23px "Inter", sans-serif' },
    { text: "Ik haat je Roro", font: '600 31px "Inter", sans-serif' },
    { text: "Nienawidzę cię Roro", font: '600 25px "Inter", sans-serif' },
  ];

  for (let i = 0; i < ATLAS_CELLS; i++) {
    const col = i % ATLAS_COLS;
    const row = Math.floor(i / ATLAS_COLS);
    const cx = col * cellW + cellW * 0.5;
    const cy = row * cellH + cellH * 0.5;

    let entry;
    let isRtl = false;

    if (i < STANDALONE_RORO_START) {
      entry = heroHateVariants[i % heroHateVariants.length];
    } else if (i < HERO_CELL_COUNT) {
      entry = standaloneRoroVariants[(i - STANDALONE_RORO_START) % standaloneRoroVariants.length];
    } else if (i < ARABIC_CELL_END) {
      entry = arabicVariants[(i - ARABIC_CELL_START) % arabicVariants.length];
      isRtl = true;
    } else {
      entry = otherLanguages[(i - ARABIC_CELL_END) % otherLanguages.length];
    }

    ctx.save();
    ctx.direction = isRtl ? "rtl" : "ltr";
    ctx.font = entry.font;

    // Subtle dark halo for crisp legibility when particles overlap
    ctx.lineJoin = "round";
    ctx.lineWidth = 6;
    ctx.strokeStyle = "rgba(8, 2, 5, 0.72)";
    ctx.strokeText(entry.text, cx, cy, cellW * 0.9);

    ctx.fillStyle = "#ffffff";
    ctx.fillText(entry.text, cx, cy, cellW * 0.9);
    ctx.restore();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = false;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates all 25,000 particle attributes for:
 * - 38 layered rose petals (inner tight bud, mid cupped, outer recurved)
 * - 5 green calyx sepals
 * - Curved stem
 * - 6 subtle thorns
 * - 2 angled leaves with central vein curves
 */
function buildRoseAttributes() {
  const rng = createRng(202604);

  const closedPos = new Float32Array(PARTICLE_COUNT * 3);
  const scatterPos = new Float32Array(PARTICLE_COUNT * 3);
  const pivotPos = new Float32Array(PARTICLE_COUNT * 3);
  const pivotAxis = new Float32Array(PARTICLE_COUNT * 3);
  const recurveOffset = new Float32Array(PARTICLE_COUNT * 3);
  const tangentDir = new Float32Array(PARTICLE_COUNT * 3);
  const meta = new Float32Array(PARTICLE_COUNT * 4);
  const style = new Float32Array(PARTICLE_COUNT * 4);

  let idx = 0;

  function pickCell(rimBias = 0.0) {
    const r = rng();
    // On petal rims, boost "I hate you" frequency even higher (~84%)
    const heroThreshold = 0.65 + rimBias * 0.2;
    if (r < heroThreshold) {
      return {
        cell: Math.floor(rng() * HERO_CELL_COUNT),
        isHero: 1.0,
      };
    }
    if (r < heroThreshold + 0.16) {
      return {
        cell: ARABIC_CELL_START + Math.floor(rng() * (ARABIC_CELL_END - ARABIC_CELL_START)),
        isHero: 0.0,
      };
    }
    return {
      cell: ARABIC_CELL_END + Math.floor(rng() * (ATLAS_CELLS - ARABIC_CELL_END)),
      isHero: 0.0,
    };
  }

  function writeParticle(
    cPos,
    pPos,
    pAxis,
    recOff,
    tDir,
    layerNorm,
    vNorm,
    openAngle,
    partType,
    cell,
    isHero,
    baseScale
  ) {
    if (idx >= PARTICLE_COUNT) return;
    const i3 = idx * 3;
    const i4 = idx * 4;

    closedPos[i3] = cPos.x;
    closedPos[i3 + 1] = cPos.y;
    closedPos[i3 + 2] = cPos.z;

    // Wide spherical-swirl scatter cloud
    const sTheta = rng() * Math.PI * 2;
    const sPhi = Math.acos(2 * rng() - 1);
    const sRad = 6.5 + rng() * 11.0;
    scatterPos[i3] = sRad * Math.sin(sPhi) * Math.cos(sTheta);
    scatterPos[i3 + 1] = sRad * Math.cos(sPhi) * 0.85 - 0.5;
    scatterPos[i3 + 2] = sRad * Math.sin(sPhi) * Math.sin(sTheta);

    pivotPos[i3] = pPos.x;
    pivotPos[i3 + 1] = pPos.y;
    pivotPos[i3 + 2] = pPos.z;

    pivotAxis[i3] = pAxis.x;
    pivotAxis[i3 + 1] = pAxis.y;
    pivotAxis[i3 + 2] = pAxis.z;

    recurveOffset[i3] = recOff.x;
    recurveOffset[i3 + 1] = recOff.y;
    recurveOffset[i3 + 2] = recOff.z;

    tangentDir[i3] = tDir.x;
    tangentDir[i3 + 1] = tDir.y;
    tangentDir[i3 + 2] = tDir.z;

    meta[i4] = layerNorm;
    meta[i4 + 1] = vNorm;
    meta[i4 + 2] = openAngle;
    meta[i4 + 3] = partType;

    style[i4] = cell;
    style[i4 + 1] = baseScale;
    style[i4 + 2] = rng(); // assembly stagger
    style[i4 + 3] = isHero;

    idx++;
  }

  // ---------------------------------------------------------
  // 1. ROSE PETALS (~20,500 particles across 7 botanical layers)
  // ---------------------------------------------------------
  const layers = [
    // Innermost tight bud
    { count: 4, particlesPerPetal: 360, baseR: 0.14, h: 1.95, w: 0.88, cup: 0.24, closedTilt: -0.18, openAngle: 0.24, recurve: 0.12 },
    { count: 5, particlesPerPetal: 420, baseR: 0.25, h: 2.15, w: 1.15, cup: 0.32, closedTilt: -0.14, openAngle: 0.42, recurve: 0.22 },
    // Mid cupped petals
    { count: 5, particlesPerPetal: 480, baseR: 0.38, h: 2.38, w: 1.45, cup: 0.42, closedTilt: -0.09, openAngle: 0.68, recurve: 0.38 },
    { count: 6, particlesPerPetal: 540, baseR: 0.51, h: 2.55, w: 1.75, cup: 0.48, closedTilt: -0.05, openAngle: 0.94, recurve: 0.58 },
    { count: 6, particlesPerPetal: 590, baseR: 0.65, h: 2.70, w: 2.02, cup: 0.52, closedTilt: 0.0, openAngle: 1.18, recurve: 0.78 },
    // Outer wide recurved petals
    { count: 6, particlesPerPetal: 640, baseR: 0.79, h: 2.82, w: 2.24, cup: 0.50, closedTilt: 0.04, openAngle: 1.42, recurve: 0.98 },
    { count: 6, particlesPerPetal: 685, baseR: 0.93, h: 2.90, w: 2.42, cup: 0.46, closedTilt: 0.08, openAngle: 1.62, recurve: 1.16 },
  ];
  // Total petal particles = 4*360 + 5*420 + 5*480 + 6*540 + 6*590 + 6*640 + 6*685 = 20,670

  let petalGlobalIndex = 0;
  const maxLayerIdx = layers.length - 1;

  for (let l = 0; l < layers.length; l++) {
    const cfg = layers[l];
    const layerNorm = l / maxLayerIdx;

    for (let p = 0; p < cfg.count; p++) {
      const theta = petalGlobalIndex * GOLDEN_ANGLE + (rng() - 0.5) * 0.12;
      petalGlobalIndex++;

      const radialDir = new THREE.Vector3(Math.cos(theta), 0, Math.sin(theta));
      // Tangent axis around which the petal hinges outward
      const axis = new THREE.Vector3(Math.sin(theta), 0, -Math.cos(theta)).normalize();
      const tangent = axis.clone();

      const pivotY = -0.18 + (1.0 - layerNorm) * 0.24;
      const pPos = new THREE.Vector3(
        radialDir.x * (cfg.baseR * 0.65),
        pivotY,
        radialDir.z * (cfg.baseR * 0.65)
      );

      for (let k = 0; k < cfg.particlesPerPetal; k++) {
        // Bias sampling slightly toward the upper rim (v > 0.65) so rims are crisp and readable
        let v = rng();
        if (rng() < 0.34) {
          v = 0.64 + rng() * 0.36;
        }

        // Petal width profile: narrow base, wide upper belly, softly rounded top
        const widthProfile = Math.sin(Math.pow(v, 0.72) * Math.PI * 0.94);
        // Subtle edge concentration
        let u = (rng() * 2 - 1);
        if (rng() < 0.25) {
          u = Math.sign(u || 1) * (0.72 + rng() * 0.28);
        }

        const halfW = cfg.w * 0.5 * widthProfile;
        const localU = u * halfW;

        // Cupping inward in closed bud state (ovoid rosebud silhouette)
        const cupInward = -cfg.cup * (u * u) - 0.22 * Math.pow(v, 1.8) * (1.0 - layerNorm * 0.25);
        // Slight organic heart-notch / ruffle at top center
        const notch = -0.08 * Math.exp(-u * u * 10.0) * Math.pow(v, 4.0);
        const ruffle = 0.03 * Math.sin(u * 4.5 + l) * Math.pow(v, 2.0);

        const localR = cfg.baseR + Math.sin(v * Math.PI * 0.78) * 0.22 * (1.0 - l * 0.04) + cupInward + cfg.closedTilt * v;
        const localY = pivotY + v * cfg.h + notch + ruffle;

        const cPos = new THREE.Vector3(
          radialDir.x * localR + tangent.x * localU,
          localY,
          radialDir.z * localR + tangent.z * localU
        );

        // Sigmoid / Bezier top-edge lip recurve that curls outward as petal opens
        const lipCurve = v > 0.52 ? Math.pow((v - 0.52) / 0.48, 2.2) : 0.0;
        const lipOut = cfg.recurve * lipCurve * (1.0 - 0.25 * u * u);
        const lipDrop = -cfg.recurve * 0.42 * lipCurve;
        const recOff = new THREE.Vector3(
          radialDir.x * lipOut,
          lipDrop,
          radialDir.z * lipOut
        );

        const isRim = v > 0.66 ? 1.0 : 0.0;
        const { cell, isHero } = pickCell(isRim * layerNorm);

        // Larger scale for "Roro" and "I hate you Roro", especially on outer petal rims
        let baseScale = isHero ? 0.156 : 0.112;
        if (isRim > 0.5 && isHero) {
          baseScale *= 1.28;
        } else if (layerNorm > 0.6 && isHero) {
          baseScale *= 1.14;
        }

        writeParticle(
          cPos,
          pPos,
          axis,
          recOff,
          tangent,
          layerNorm,
          v,
          cfg.openAngle + (rng() - 0.5) * 0.08,
          0.0, // petal
          cell,
          isHero,
          baseScale
        );
      }
    }
  }

  // ---------------------------------------------------------
  // 2. GREEN CALYX / SEPALS (~1,100 particles, 5 pointed sepals)
  // ---------------------------------------------------------
  const sepalCount = 5;
  const particlesPerSepal = 220;
  for (let s = 0; s < sepalCount; s++) {
    const theta = (s / sepalCount) * Math.PI * 2 + 0.3;
    const radialDir = new THREE.Vector3(Math.cos(theta), 0, Math.sin(theta));
    const axis = new THREE.Vector3(Math.sin(theta), 0, -Math.cos(theta)).normalize();
    const pPos = new THREE.Vector3(radialDir.x * 0.26, -0.24, radialDir.z * 0.26);

    for (let k = 0; k < particlesPerSepal; k++) {
      const v = rng();
      const u = rng() * 2 - 1;
      // Sharp pointed triangular-lanceolate sepal
      const width = 0.34 * (1.0 - Math.pow(v, 0.85)) * Math.sin(Math.pow(v, 0.3) * Math.PI);
      const localU = u * width;
      const r = 0.28 + Math.sin(v * Math.PI * 0.6) * 0.68;
      const y = -0.26 + v * 1.15 - 0.25 * v * v;

      const cPos = new THREE.Vector3(
        radialDir.x * r + axis.x * localU,
        y,
        radialDir.z * r + axis.z * localU
      );
      const recOff = new THREE.Vector3(radialDir.x * 0.45 * v * v, -0.55 * v * v, radialDir.z * 0.45 * v * v);
      const { cell, isHero } = pickCell(0.0);

      writeParticle(
        cPos,
        pPos,
        axis,
        recOff,
        axis,
        0.9,
        v,
        0.72,
        1.0, // calyx
        cell,
        isHero,
        isHero ? 0.115 : 0.095
      );
    }
  }

  // Helper for natural curved stem center at height y (y in [-6.2, -0.2])
  function getStemCenter(y) {
    const t = (-0.2 - y) / 6.0;
    const x = 0.24 * Math.sin(t * Math.PI * 1.35) - 0.06 * t;
    const z = 0.18 * Math.sin(t * Math.PI * 0.95 + 0.5);
    return new THREE.Vector3(x, y, z);
  }

  // ---------------------------------------------------------
  // 3. CURVED STEM (~1,450 particles)
  // ---------------------------------------------------------
  const stemParticles = 1450;
  for (let k = 0; k < stemParticles; k++) {
    const t = rng();
    const y = -0.22 - t * 5.95;
    const center = getStemCenter(y);
    const angle = rng() * Math.PI * 2;
    // Slightly thicker receptacle at top
    const radius = (0.105 + 0.16 * Math.exp(-t * 14.0)) * (0.85 + 0.2 * rng());

    const cPos = new THREE.Vector3(
      center.x + Math.cos(angle) * radius,
      center.y,
      center.z + Math.sin(angle) * radius
    );
    const tDir = new THREE.Vector3(-Math.sin(angle), 0, Math.cos(angle));
    const { cell, isHero } = pickCell(0.0);

    writeParticle(
      cPos,
      cPos,
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(0, 0, 0),
      tDir,
      0.5,
      1.0 - t,
      0.0,
      2.0, // stem
      cell,
      isHero,
      isHero ? 0.105 : 0.088
    );
  }

  // ---------------------------------------------------------
  // 4. SUBTLE THORNS (~240 particles, 6 curved thorns)
  // ---------------------------------------------------------
  const thornHeights = [-1.05, -1.85, -2.7, -3.55, -4.4, -5.2];
  const particlesPerThorn = 40;
  for (let th = 0; th < thornHeights.length; th++) {
    const yBase = thornHeights[th];
    const center = getStemCenter(yBase);
    const angle = th * 2.2 + 0.4;
    const dir = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
    const tDir = new THREE.Vector3(-Math.sin(angle), 0, Math.cos(angle));

    for (let k = 0; k < particlesPerThorn; k++) {
      const s = rng(); // 0 at base, 1 at sharp tip
      const radialSpread = (1.0 - s) * 0.055;
      const phi = rng() * Math.PI * 2;
      const len = 0.28 * s;
      const hookDrop = -0.11 * s * s;

      const cPos = new THREE.Vector3(
        center.x + dir.x * (0.1 + len) + Math.cos(phi) * radialSpread,
        center.y + hookDrop + Math.sin(phi) * radialSpread * 0.6,
        center.z + dir.z * (0.1 + len) + Math.sin(phi) * radialSpread
      );
      const { cell, isHero } = pickCell(0.0);

      writeParticle(
        cPos,
        cPos,
        new THREE.Vector3(1, 0, 0),
        new THREE.Vector3(0, 0, 0),
        tDir,
        0.3,
        s,
        0.0,
        2.0, // stem/thorn
        cell,
        isHero,
        0.082
      );
    }
  }

  // ---------------------------------------------------------
  // 5. TWO ANGLED LEAVES WITH CENTRAL VEIN CURVES (~1,540 particles)
  // ---------------------------------------------------------
  const leafConfigs = [
    { y: -2.05, yaw: 0.42, pitch: 0.48, length: 1.85, width: 0.92, count: 740 },
    { y: -3.35, yaw: 3.55, pitch: 0.42, length: 2.05, width: 1.02, count: 800 },
  ];

  for (const leaf of leafConfigs) {
    const base = getStemCenter(leaf.y);
    const outDir = new THREE.Vector3(Math.cos(leaf.yaw), 0, Math.sin(leaf.yaw));
    const sideDir = new THREE.Vector3(-Math.sin(leaf.yaw), 0, Math.cos(leaf.yaw));

    for (let k = 0; k < leaf.count; k++) {
      const isVein = rng() < 0.2;
      const v = rng(); // 0 at stem petiole, 1 at leaf tip
      // Petiole gap from v=0..0.16, leaf blade from v=0.16..1.0
      const bladeV = Math.max(0, (v - 0.14) / 0.86);
      const u = isVein ? (rng() - 0.5) * 0.04 : rng() * 2 - 1;

      const bladeWidth =
        v < 0.14
          ? 0.025
          : leaf.width * 0.5 * Math.sin(Math.pow(bladeV, 0.65) * Math.PI) * (1.0 - 0.2 * bladeV);

      const localSide = u * bladeWidth;
      // Graceful downward arch along the leaf length + slight V-fold across midrib
      const forwardDist = v * leaf.length;
      const archY = Math.sin(v * Math.PI * 0.85) * leaf.pitch - 0.36 * v * v + Math.abs(localSide) * 0.18;

      const cPos = new THREE.Vector3(
        base.x + outDir.x * forwardDist + sideDir.x * localSide,
        base.y + archY,
        base.z + outDir.z * forwardDist + sideDir.z * localSide
      );

      const { cell, isHero } = pickCell(0.0);
      writeParticle(
        cPos,
        cPos,
        new THREE.Vector3(1, 0, 0),
        new THREE.Vector3(0, 0, 0),
        sideDir,
        isVein ? 1.0 : 0.4,
        v,
        0.0,
        3.0, // leaf
        cell,
        isHero,
        isVein ? 0.098 : 0.105
      );
    }
  }

  return {
    count: idx,
    closedPos,
    scatterPos,
    pivotPos,
    pivotAxis,
    recurveOffset,
    tangentDir,
    meta,
    style,
  };
}

const VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uAssemble;
  uniform float uBloom;
  uniform float uFocusMode;
  uniform float uCols;
  uniform float uRows;
  uniform float uHeroCells;

  attribute vec3 aClosedPos;
  attribute vec3 aScatterPos;
  attribute vec3 aPivotPos;
  attribute vec3 aPivotAxis;
  attribute vec3 aRecurveOffset;
  attribute vec3 aTangentDir;
  attribute vec4 aMeta;  // x: layerNorm, y: vNorm, z: openAngle, w: partType
  attribute vec4 aStyle; // x: cellIndex, y: baseScale, z: stagger, w: isHero

  varying vec2 vUv;
  varying vec4 vMeta;
  varying float vIsHero;
  varying float vRim;
  varying float vSss;

  // Rodrigues' rotation formula around unit axis k
  vec3 rotateAroundAxis(vec3 v, vec3 k, float angle) {
    float c = cos(angle);
    float s = sin(angle);
    return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c);
  }

  void main() {
    float layerNorm = aMeta.x;
    float vNorm = aMeta.y;
    float openAngle = aMeta.z;
    float partType = aMeta.w;

    // 1. Compute blooming transform (outer layers open first, inner bud unfolds last)
    float bloomedFactor = 0.0;
    vec3 rosePos = aClosedPos;
    vec3 activeTangent = aTangentDir;

    if (partType < 0.5) {
      // Petals: outer (layerNorm=1) start at uBloom=0.0, inner (layerNorm=0) start at uBloom=0.42
      float delay = (1.0 - layerNorm) * 0.42;
      float localT = clamp((uBloom - delay) / 0.58, 0.0, 1.0);
      bloomedFactor = smoothstep(0.0, 1.0, localT);

      vec3 rel = aClosedPos - aPivotPos;
      vec3 rotated = rotateAroundAxis(rel, aPivotAxis, bloomedFactor * openAngle);
      rosePos = aPivotPos + rotated + (bloomedFactor * bloomedFactor) * aRecurveOffset;
      activeTangent = normalize(rotateAroundAxis(aTangentDir, aPivotAxis, bloomedFactor * openAngle));
    } else if (partType < 1.5) {
      // Calyx sepals flare open early
      bloomedFactor = smoothstep(0.0, 0.65, uBloom);
      vec3 rel = aClosedPos - aPivotPos;
      vec3 rotated = rotateAroundAxis(rel, aPivotAxis, bloomedFactor * openAngle);
      rosePos = aPivotPos + rotated + (bloomedFactor * bloomedFactor) * aRecurveOffset;
    }

    // Subtle organic breathing sway once assembled
    float swayAmp = 0.025 * uAssemble;
    rosePos.x += sin(uTime * 1.1 + rosePos.y * 0.7) * swayAmp;
    rosePos.z += cos(uTime * 0.9 + rosePos.x * 0.7) * swayAmp;

    // 2. Smooth cubic assembly from scattered 3D cloud into the rose
    float stagger = aStyle.z * 0.28;
    float tAsm = clamp((uAssemble - stagger) / (1.0 - 0.28), 0.0, 1.0);
    float easeCubic = 1.0 - pow(1.0 - tAsm, 3.0);

    // Gentle spiral swirl during assembly
    float swirlAngle = (1.0 - easeCubic) * 2.4;
    vec3 swirledScatter = rotateAroundAxis(aScatterPos, vec3(0.0, 1.0, 0.0), swirlAngle);
    vec3 worldPos = mix(swirledScatter, rosePos, easeCubic);

    // 3. Focus Mode: instant GPU remap of non-hero cells to "I hate you"
    float cellIdx = aStyle.x;
    float isHero = aStyle.w;
    if (uFocusMode > 0.5 && cellIdx >= uHeroCells) {
      cellIdx = floor(mod(cellIdx * 13.0, uHeroCells));
      isHero = 1.0;
    }

    // Atlas UV mapping
    float col = mod(cellIdx, uCols);
    float row = floor(cellIdx / uCols);
    vec2 cellSize = vec2(1.0 / uCols, 1.0 / uRows);
    vUv = vec2(col * cellSize.x + uv.x * cellSize.x, row * cellSize.y + (1.0 - uv.y) * cellSize.y);

    // 4. Hybrid billboard: mostly camera-facing for crisp legibility, blended with petal tangent
    vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec3 camForward = normalize(cross(camRight, camUp));

    vec3 rightDir = normalize(mix(camRight, activeTangent, partType < 0.5 ? 0.34 : 0.15));
    vec3 upDir = normalize(cross(camForward, rightDir));

    float scaleBoost = mix(1.0, 1.15, uFocusMode * (1.0 - aStyle.w));
    float scale = aStyle.y * scaleBoost * (0.45 + 0.55 * easeCubic);

    vec3 vertexOffset = rightDir * (position.x * scale) + upDir * (position.y * scale);
    vec3 finalPos = worldPos + vertexOffset;

    // 5. Lighting, rim & fake subsurface scattering
    vec3 viewDir = normalize(cameraPosition - finalPos);
    vec3 approxNormal = normalize(vec3(finalPos.x, max(0.15, finalPos.y * 0.4), finalPos.z) + vec3(0.0001));
    vRim = pow(1.0 - abs(dot(viewDir, approxNormal)), 1.8);

    vec3 backLightDir = normalize(vec3(-0.4, 0.7, -0.8));
    vSss = pow(max(0.0, dot(viewDir, -backLightDir)), 2.2) * smoothstep(0.2, 0.95, vNorm);

    vMeta = aMeta;
    vIsHero = isHero;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(finalPos, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uAtlas;
  uniform float uFocusMode;

  varying vec2 vUv;
  varying vec4 vMeta;
  varying float vIsHero;
  varying float vRim;
  varying float vSss;

  void main() {
    vec4 tex = texture2D(uAtlas, vUv);
    if (tex.a < 0.14) discard;

    float layerNorm = vMeta.x;
    float vNorm = vMeta.y;
    float partType = vMeta.w;

    vec3 color;
    float alpha = tex.a;

    if (partType < 0.5) {
      // Rose petals: deep dark crimson/burgundy inner (#3a000d) -> bright crimson-red outer rims (#ff1a4b)
      vec3 innerBurgundy = vec3(0.227, 0.0, 0.051); // #3a000d
      vec3 midCrimson = vec3(0.68, 0.04, 0.18);
      vec3 outerRimRed = vec3(1.0, 0.102, 0.294);   // #ff1a4b

      float depthGrad = clamp(layerNorm * 0.58 + vNorm * 0.42, 0.0, 1.0);
      color = mix(innerBurgundy, midCrimson, smoothstep(0.05, 0.65, depthGrad));
      color = mix(color, outerRimRed, smoothstep(0.55, 0.96, depthGrad));

      // Rim curl glow & fake subsurface scattering
      float rimEdge = smoothstep(0.60, 0.98, vNorm) * (0.42 + 0.58 * layerNorm);
      color += vec3(0.95, 0.12, 0.28) * (rimEdge * 0.42 + vRim * 0.22);
      color += vec3(0.75, 0.06, 0.22) * (vSss * 0.35);

      // Visual focus: "Roro" & "I hate you Roro" get brighter crimson-white rim glow on outer petals
      if (vIsHero > 0.5) {
        color += vec3(1.0, 0.62, 0.72) * (rimEdge * 0.58 + vRim * 0.24);
        color *= 1.20 + rimEdge * 0.30;
        alpha *= 0.99;
      } else {
        color *= 0.84;
        alpha *= mix(0.66, 0.96, uFocusMode);
      }
    } else if (partType < 1.5) {
      // Green calyx sepals
      vec3 baseGreen = vec3(0.09, 0.25, 0.14);
      vec3 tipGreen = vec3(0.24, 0.56, 0.30);
      color = mix(baseGreen, tipGreen, vNorm) + vec3(0.08, 0.18, 0.08) * vRim;
      alpha *= vIsHero > 0.5 ? 0.94 : 0.72;
    } else if (partType < 2.5) {
      // Stem & thorns
      vec3 stemDark = vec3(0.07, 0.20, 0.11);
      vec3 stemLight = vec3(0.18, 0.42, 0.22);
      color = mix(stemDark, stemLight, vRim * 0.7 + vNorm * 0.3);
      alpha *= vIsHero > 0.5 ? 0.9 : 0.68;
    } else {
      // Leaves (layerNorm == 1.0 marks central vein)
      vec3 leafDark = vec3(0.08, 0.26, 0.14);
      vec3 leafBright = vec3(0.22, 0.55, 0.30);
      vec3 veinColor = vec3(0.35, 0.72, 0.40);
      color = mix(leafDark, leafBright, vNorm * 0.65 + vRim * 0.35);
      if (layerNorm > 0.8) {
        color = mix(color, veinColor, 0.65);
      }
      alpha *= vIsHero > 0.5 ? 0.92 : 0.70;
    }

    gl_FragColor = vec4(color * tex.rgb, alpha);
  }
`;

async function init() {
  // Ensure Google Fonts (Inter, Cairo, Tajawal) are loaded before painting the Canvas Atlas
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const canvas = document.getElementById("rose-canvas");
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);

  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 100);
  camera.position.set(0.2, 1.85, 9.2);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.055;
  controls.target.set(0, -0.45, 0);
  controls.minDistance = 3.2;
  controls.maxDistance = 18.0;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.55;

  // Build Canvas Texture Atlas & 25,000-particle Rose Geometry
  const atlasTexture = createTextAtlas();
  const data = buildRoseAttributes();

  const baseGeo = new THREE.PlaneGeometry(1.55, 0.78);
  const instancedGeo = new THREE.InstancedBufferGeometry();
  instancedGeo.index = baseGeo.index;
  instancedGeo.attributes.position = baseGeo.attributes.position;
  instancedGeo.attributes.uv = baseGeo.attributes.uv;
  instancedGeo.instanceCount = data.count;

  instancedGeo.setAttribute("aClosedPos", new THREE.InstancedBufferAttribute(data.closedPos, 3));
  instancedGeo.setAttribute("aScatterPos", new THREE.InstancedBufferAttribute(data.scatterPos, 3));
  instancedGeo.setAttribute("aPivotPos", new THREE.InstancedBufferAttribute(data.pivotPos, 3));
  instancedGeo.setAttribute("aPivotAxis", new THREE.InstancedBufferAttribute(data.pivotAxis, 3));
  instancedGeo.setAttribute("aRecurveOffset", new THREE.InstancedBufferAttribute(data.recurveOffset, 3));
  instancedGeo.setAttribute("aTangentDir", new THREE.InstancedBufferAttribute(data.tangentDir, 3));
  instancedGeo.setAttribute("aMeta", new THREE.InstancedBufferAttribute(data.meta, 4));
  instancedGeo.setAttribute("aStyle", new THREE.InstancedBufferAttribute(data.style, 4));

  const uniforms = {
    uTime: { value: 0 },
    uAssemble: { value: 0 },
    uBloom: { value: 0 },
    uFocusMode: { value: 0 },
    uAtlas: { value: atlasTexture },
    uCols: { value: ATLAS_COLS },
    uRows: { value: ATLAS_ROWS },
    uHeroCells: { value: HERO_CELL_COUNT },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    transparent: true,
    depthWrite: true,
    depthTest: true,
    side: THREE.DoubleSide,
  });

  const roseMesh = new THREE.Mesh(instancedGeo, material);
  roseMesh.frustumCulled = false;
  scene.add(roseMesh);

  // UI Controls
  const bloomSlider = document.getElementById("bloom-slider");
  const bloomValue = document.getElementById("bloom-value");
  const replayBtn = document.getElementById("replay-btn");
  const modeMixBtn = document.getElementById("mode-mix-btn");
  const modeFocusBtn = document.getElementById("mode-focus-btn");

  // Animation state: assembly (2.2s) -> closed bud pause (0.2s) -> 4.0s bloom
  const ASSEMBLE_DURATION = 2.2;
  const BUD_HOLD = 0.2;
  const BLOOM_DURATION = 4.0;

  let seqTime = 0;
  let autoPlaying = true;
  let manualBloom = 0;

  function setBloomUI(val01) {
    const pct = Math.round(val01 * 100);
    bloomSlider.value = (val01 * 100).toFixed(1);
    bloomValue.textContent = `${pct}%`;
    document.documentElement.style.setProperty("--bloom-pct", `${val01 * 100}%`);
  }

  bloomSlider.addEventListener("input", () => {
    autoPlaying = false;
    uniforms.uAssemble.value = 1.0;
    manualBloom = parseFloat(bloomSlider.value) / 100;
    uniforms.uBloom.value = manualBloom;
    setBloomUI(manualBloom);
  });

  replayBtn.addEventListener("click", () => {
    seqTime = 0;
    autoPlaying = true;
    uniforms.uAssemble.value = 0;
    uniforms.uBloom.value = 0;
    setBloomUI(0);
  });

  function setFocusMode(isFocus) {
    uniforms.uFocusMode.value = isFocus ? 1.0 : 0.0;
    modeFocusBtn.classList.toggle("is-active", isFocus);
    modeMixBtn.classList.toggle("is-active", !isFocus);
    modeFocusBtn.setAttribute("aria-pressed", String(isFocus));
    modeMixBtn.setAttribute("aria-pressed", String(!isFocus));
  }

  modeMixBtn.addEventListener("click", () => setFocusMode(false));
  modeFocusBtn.addEventListener("click", () => setFocusMode(true));

  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  const clock = new THREE.Clock();

  function animate() {
    requestAnimationFrame(animate);

    const dt = Math.min(clock.getDelta(), 0.05);
    uniforms.uTime.value += dt;

    if (autoPlaying) {
      seqTime += dt;
      const asm = Math.min(1.0, seqTime / ASSEMBLE_DURATION);
      uniforms.uAssemble.value = asm;

      const bloomElapsed = Math.max(0, seqTime - (ASSEMBLE_DURATION + BUD_HOLD));
      const bloomT = Math.min(1.0, bloomElapsed / BLOOM_DURATION);
      // Smooth ease-in-out curve for botanical time-lapse bloom
      const smoothBloom = bloomT * bloomT * (3.0 - 2.0 * bloomT);

      uniforms.uBloom.value = smoothBloom;
      setBloomUI(smoothBloom);

      if (bloomT >= 1.0) {
        autoPlaying = false;
      }
    }

    controls.update();
    renderer.render(scene, camera);
  }

  animate();
}

init();

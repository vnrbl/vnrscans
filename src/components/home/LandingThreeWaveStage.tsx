"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import {
  classifySplineSceneUrl,
  type Hero3DDriftMode,
  type Hero3DEngineMode,
  type Hero3DThemeProfile,
} from "@/config/hero-scenes";

export interface LandingThreeWaveStageProps {
  profile: Hero3DThemeProfile;
  engine: Hero3DEngineMode;
  splineUrl?: string | null;
  playing: boolean;
  onReady?: () => void;
  onFallback?: () => void;
}

const DRIFT_MODE_TO_INT: Record<Hero3DDriftMode, number> = {
  embers: 0,
  snow: 1,
  petals: 2,
  qi: 3,
  aurora: 4,
};

/* -------------------------------------------------------------------------- */
/*  1. Awwwards Liquid-Metal / Iridescent Glass Core (Smooth High-Subdiv Orb) */
/* -------------------------------------------------------------------------- */
const LIQUID_CORE_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform vec2 uPointer;

  varying vec3 vNormalWorld;
  varying vec3 vViewDir;
  varying float vDisplacement;
  varying vec3 vLocalPos;

  // Smooth 3D harmonic wave field (zero jagged polygon edges)
  float waveField(vec3 p, float t) {
    float a = sin(p.x * 2.3 + t * 0.95) * cos(p.y * 2.1 - t * 0.75);
    float b = sin(p.z * 2.7 + t * 1.1) * cos(p.x * 1.9 + p.y * 1.7);
    float c = sin((p.x + p.y + p.z) * 3.1 - t * 1.35) * 0.45;
    return (a + b * 0.7 + c) * 0.085;
  }

  void main() {
    vLocalPos = position;
    vec3 dir = normalize(position);

    // Subtle cursor attraction bulge on the liquid-metal surface
    vec3 pointerDir = normalize(vec3(uPointer.x * 0.85, uPointer.y * 0.85, 0.9));
    float cursorInfluence = pow(max(dot(dir, pointerDir), 0.0), 3.0) * 0.095;

    float d = waveField(dir, uTime) + cursorInfluence;
    vDisplacement = d;

    // Finite-difference smooth normal for true liquid-metal specular reflections
    float eps = 0.035;
    vec3 t1 = normalize(cross(dir, abs(dir.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
    vec3 t2 = normalize(cross(dir, t1));
    vec3 p0 = dir * (1.0 + d);
    vec3 p1 = normalize(dir + t1 * eps) * (1.0 + waveField(normalize(dir + t1 * eps), uTime));
    vec3 p2 = normalize(dir + t2 * eps) * (1.0 + waveField(normalize(dir + t2 * eps), uTime));
    vec3 displacedNormal = normalize(cross(p1 - p0, p2 - p0));
    if (dot(displacedNormal, dir) < 0.0) displacedNormal = -displacedNormal;

    vec4 worldPos = modelMatrix * vec4(p0 * length(position), 1.0);
    vNormalWorld = normalize(mat3(modelMatrix) * displacedNormal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const LIQUID_CORE_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform vec3 uCoreColor;
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;
  uniform vec3 uHighlightColor;
  uniform float uIsLight;

  varying vec3 vNormalWorld;
  varying vec3 vViewDir;
  varying float vDisplacement;
  varying vec3 vLocalPos;

  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 V = normalize(vViewDir);
    vec3 R = reflect(-V, N);

    // Three-point photographic studio lighting + procedural HDRI softbox reflections
    vec3 LKey = normalize(vec3(0.58, 0.82, 0.64));
    vec3 LFill = normalize(vec3(-0.74, -0.35, 0.45));
    vec3 HKey = normalize(LKey + V);

    float diffKey = clamp(dot(N, LKey), 0.0, 1.0);
    float diffFill = clamp(dot(N, LFill), 0.0, 1.0);
    float specPin = pow(clamp(dot(N, HKey), 0.0, 1.0), 72.0);
    float specCoat = pow(clamp(dot(N, HKey), 0.0, 1.0), 16.0);
    float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.8);

    // Procedural studio softbox reflection bands curving over the liquid-metal surface
    float envBand1 = smoothstep(0.58, 0.94, R.y * 0.65 + R.x * 0.45);
    float envBand2 = pow(clamp(sin(R.y * 5.2 + R.x * 2.6 - uTime * 0.45) * 0.5 + 0.5, 0.0, 1.0), 6.0);
    float caustic = smoothstep(0.72, 0.98, sin(vDisplacement * 26.0 - uTime * 0.9)) * 0.28;

    // Deep obsidian/emerald interior shadow for luxury chiaroscuro contrast (zero muddy mid-tones)
    vec3 deepInterior = mix(uCoreColor * 0.22, uCoreColor * 0.72, uIsLight);
    vec3 litMetal = mix(deepInterior, uPrimaryColor, pow(diffKey, 1.45) * 0.62 + specCoat * 0.38);
    litMetal = mix(litMetal, uSecondaryColor, diffFill * 0.34);

    vec3 rimCol = mix(uPrimaryColor, uHighlightColor, clamp(fresnel * 0.75 + envBand1 * 0.4, 0.0, 1.0));
    vec3 col = mix(litMetal, rimCol, clamp(fresnel * 0.88 + envBand2 * 0.32 + caustic, 0.0, 1.0));
    col += uHighlightColor * (specPin * 1.15 + envBand1 * 0.36 + fresnel * 0.22);

    float alpha = mix(0.94, 0.76, uIsLight);
    gl_FragColor = vec4(col, alpha);
  }
`;

/* -------------------------------------------------------------------------- */
/*  2. Soft Volumetric Aurora Horizon Ribbon (Zero harsh wireframe gridlines) */
/* -------------------------------------------------------------------------- */
const AURORA_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform vec2 uPointer;

  varying vec2 vUv;
  varying float vWave;

  void main() {
    vUv = uv;
    vec3 pos = position;

    float w1 = sin(pos.x * 0.36 + uTime * 0.48 + pos.y * 0.45) * 0.48;
    float w2 = cos(pos.x * 0.62 - uTime * 0.34 + pos.y * 0.52) * 0.26;
    float ripple = exp(-length(pos.xy - uPointer * vec2(5.5, 2.2)) * 0.45) * 0.28;

    pos.z += w1 + w2 + ripple;
    vWave = w1 + w2;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const AURORA_FRAGMENT = /* glsl */ `
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;
  uniform vec3 uHighlightColor;
  uniform float uIsLight;

  varying vec2 vUv;
  varying float vWave;

  void main() {
    float band = smoothstep(-0.65, 0.72, vWave);
    vec3 col = mix(uSecondaryColor, uPrimaryColor, band);
    col = mix(col, uHighlightColor, smoothstep(0.35, 0.82, band) * 0.42);

    // Smooth Gaussian falloff on all 4 edges — pure atmospheric glow, zero grid clutter
    float fadeX = smoothstep(0.0, 0.26, vUv.x) * smoothstep(1.0, 0.74, vUv.x);
    float fadeY = smoothstep(0.0, 0.34, vUv.y) * smoothstep(1.0, 0.58, vUv.y);
    float coreBand = exp(-pow((vUv.y - 0.46) * 3.1, 2.0));

    float alpha = fadeX * fadeY * coreBand * mix(0.28, 0.16, uIsLight);
    gl_FragColor = vec4(col, alpha);
  }
`;

/* -------------------------------------------------------------------------- */
/*  3. Fine Starlight / Seasonal Atmospheric Motes (Restrained & Depth-Faded) */
/* -------------------------------------------------------------------------- */
const PARTICLE_VERTEX = /* glsl */ `
  attribute float aSeed;
  attribute float aScale;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uDriftMode;
  uniform vec3 uPointerWorld;

  varying float vSeed;
  varying float vTwinkle;

  void main() {
    vSeed = aSeed;
    vec3 pos = position;
    float t = uTime;

    if (uDriftMode < 0.5) {
      pos.y = mod(pos.y + t * (0.12 + aSeed * 0.14) + 3.4, 6.8) - 3.4;
      pos.x += sin(t * 0.42 + aSeed * 6.2831) * 0.18;
    } else if (uDriftMode < 1.5) {
      pos.y = 3.4 - mod(t * (0.18 + aSeed * 0.16) + aSeed * 6.8, 6.8);
      pos.x += sin(t * 0.58 + aSeed * 12.56) * 0.24;
    } else if (uDriftMode < 2.5) {
      pos.x = mod(pos.x + t * (0.14 + aSeed * 0.1) + 6.0, 12.0) - 6.0;
      pos.y = 3.4 - mod(t * (0.09 + aSeed * 0.09) + aSeed * 6.8, 6.8);
    } else if (uDriftMode < 3.5) {
      float angle = t * (0.14 + aSeed * 0.1) + aSeed * 6.2831;
      float rad = length(pos.xz);
      pos.x = cos(angle) * rad;
      pos.z = sin(angle) * rad;
    } else {
      pos.y += sin(t * 0.5 + pos.x * 0.6 + aSeed * 6.2831) * 0.2;
    }

    vec3 toParticle = pos - uPointerWorld;
    float dist = length(toParticle);
    float repel = smoothstep(2.0, 0.08, dist);
    pos += normalize(toParticle + vec3(0.0001)) * repel * 0.48;

    vTwinkle = 0.48 + 0.52 * sin(t * (1.3 + aSeed * 1.5) + aSeed * 18.84);

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = clamp((13.0 * aScale * uPixelRatio) / max(-mvPosition.z, 1.4), 1.5, 15.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const PARTICLE_FRAGMENT = /* glsl */ `
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;
  uniform float uIsLight;

  varying float vSeed;
  varying float vTwinkle;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    float radial = smoothstep(0.5, 0.02, d);
    vec3 col = mix(uPrimaryColor, uSecondaryColor, fract(vSeed * 3.7));
    float alpha = pow(radial, 1.6) * vTwinkle * mix(0.68, 0.42, uIsLight);

    gl_FragColor = vec4(col, alpha);
  }
`;

const TICK_COUNT = 48;
const PARTICLE_COUNT = 150;

/**
 * Awwwards SOTD-Inspired Single-Centerpiece 3D Stage ("The Astral Codex Astrolabe")
 *
 * Follows the Awwwards 3D Single-Centerpiece + Spatial Framing architecture:
 *  - One meticulously lit, smooth high-subdivision GLSL Liquid-Metal & Iridescent Core
 *    framed cleanly inside the open center atrium between the left typography and right folios.
 *  - Three concentric precision-machined celestial gimbal rings with 48 instanced degree ticks
 *    and 3 luminous orbital pearls (zero unlit flat square diamonds or cluttered wireframes).
 *  - Cursor-reactive raycast surface ripple + scroll-driven camera-on-rail depth glide.
 *  - Native `@splinetool/viewer` `.splinecode` / embed support when configured in Admin.
 */
export function LandingThreeWaveStage({
  profile,
  engine,
  splineUrl,
  playing,
  onReady,
  onFallback,
}: LandingThreeWaveStageProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [splineFailed, setSplineFailed] = useState(false);
  const [splineViewerReady, setSplineViewerReady] = useState(false);

  const classifiedSpline = useMemo(
    () => (engine === "spline" && !splineFailed ? classifySplineSceneUrl(splineUrl) : null),
    [engine, splineUrl, splineFailed]
  );

  useEffect(() => {
    if (!classifiedSpline || classifiedSpline.kind !== "splinecode") return;
    if (typeof window === "undefined") return;
    if (window.customElements?.get("spline-viewer")) {
      setSplineViewerReady(true);
      onReady?.();
      return;
    }

    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-spline-viewer-runtime="true"]'
    );
    if (existing) {
      const handleLoad = () => {
        setSplineViewerReady(true);
        onReady?.();
      };
      existing.addEventListener("load", handleLoad, { once: true });
      return () => existing.removeEventListener("load", handleLoad);
    }

    const script = document.createElement("script");
    script.type = "module";
    script.src = "https://unpkg.com/@splinetool/viewer@1.9.82/build/spline-viewer.js";
    script.async = true;
    script.dataset.splineViewerRuntime = "true";
    script.onload = () => {
      setSplineViewerReady(true);
      onReady?.();
    };
    script.onerror = () => setSplineFailed(true);
    document.head.appendChild(script);
  }, [classifiedSpline, onReady]);

  const playingRef = useRef(playing);
  playingRef.current = playing;
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const onFallbackRef = useRef(onFallback);
  onFallbackRef.current = onFallback;

  const useThreeEngine = !classifiedSpline;

  useEffect(() => {
    if (!useThreeEngine || typeof window === "undefined") return;
    const container = mountRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        powerPreference: "high-performance",
        stencil: false,
        depth: true,
      });
    } catch {
      try {
        renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false });
      } catch {
        onFallbackRef.current?.();
        return;
      }
    }

    const isMobileInit = window.innerWidth < 768;
    const maxDpr = isMobileInit ? 1.5 : 2.0;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;

    const scene = new THREE.Scene();
    const initialProf = profileRef.current;

    const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.1, 42);
    camera.position.set(0, 0.08, 8.2);

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(res: T): T => {
      disposables.push(res);
      return res;
    };

    // Photographic 3-point lighting for precision metallic gimbals
    const ambientLight = new THREE.AmbientLight(
      new THREE.Color(initialProf.ambientHex),
      initialProf.mode === "light" ? 1.35 : 0.95
    );
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(
      new THREE.Color(initialProf.ringPrimaryHex),
      initialProf.mode === "light" ? 1.9 : 2.6
    );
    keyLight.position.set(4.2, 5.0, 5.5);
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(
      new THREE.Color(initialProf.coreEmissiveHex),
      initialProf.mode === "light" ? 2.2 : 3.8,
      16,
      1.6
    );
    rimLight.position.set(-2.4, 1.4, 3.4);
    scene.add(rimLight);

    // 1. Soft Volumetric Horizon Aurora Ribbon (clean atmospheric floor, zero wireframe clutter)
    const auroraGeo = track(new THREE.PlaneGeometry(22, 9, isMobileInit ? 48 : 80, 32));
    const auroraUniforms = {
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uPrimaryColor: { value: new THREE.Color(initialProf.coreEmissiveHex) },
      uSecondaryColor: { value: new THREE.Color(initialProf.ringSecondaryHex) },
      uHighlightColor: { value: new THREE.Color(initialProf.ringPrimaryHex) },
      uIsLight: { value: initialProf.mode === "light" ? 1.0 : 0.0 },
    };
    const auroraMat = track(
      new THREE.ShaderMaterial({
        vertexShader: AURORA_VERTEX,
        fragmentShader: AURORA_FRAGMENT,
        uniforms: auroraUniforms,
        transparent: true,
        depthWrite: false,
      })
    );
    const auroraMesh = new THREE.Mesh(auroraGeo, auroraMat);
    auroraMesh.rotation.x = -1.12;
    auroraMesh.position.set(0.2, -1.95, -2.0);
    scene.add(auroraMesh);

    // 2. Single Precision-Lit 3D Centerpiece Group ("The Astral Codex Astrolabe")
    const astrolabeGroup = new THREE.Group();
    scene.add(astrolabeGroup);

    const coreUniforms = {
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uCoreColor: { value: new THREE.Color(initialProf.coreHex) },
      uPrimaryColor: { value: new THREE.Color(initialProf.coreEmissiveHex) },
      uSecondaryColor: { value: new THREE.Color(initialProf.ringSecondaryHex) },
      uHighlightColor: { value: new THREE.Color(initialProf.ringPrimaryHex) },
      uIsLight: { value: initialProf.mode === "light" ? 1.0 : 0.0 },
    };
    const coreMat = track(
      new THREE.ShaderMaterial({
        vertexShader: LIQUID_CORE_VERTEX,
        fragmentShader: LIQUID_CORE_FRAGMENT,
        uniforms: coreUniforms,
        transparent: true,
      })
    );
    const coreGeo = track(new THREE.IcosahedronGeometry(0.92, isMobileInit ? 4 : 5));
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    astrolabeGroup.add(coreMesh);

    // Inner glass halo shell
    const shellMat = track(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(initialProf.ringPrimaryHex),
        emissive: new THREE.Color(initialProf.coreEmissiveHex),
        emissiveIntensity: initialProf.mode === "light" ? 0.08 : 0.16,
        roughness: 0.12,
        metalness: 0.15,
        transparent: true,
        opacity: initialProf.mode === "light" ? 0.14 : 0.18,
      })
    );
    const shellGeo = track(new THREE.SphereGeometry(1.16, 40, 40));
    const shellMesh = new THREE.Mesh(shellGeo, shellMat);
    astrolabeGroup.add(shellMesh);

    // Three ultra-fine precision-machined gimbal rings + 48 equatorial degree ticks + 3 orbital pearls
    const primaryRingMat = track(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(initialProf.ringPrimaryHex),
        emissive: new THREE.Color(initialProf.ringPrimaryHex),
        emissiveIntensity: initialProf.mode === "light" ? 0.24 : 0.48,
        metalness: 0.92,
        roughness: 0.16,
      })
    );
    const secondaryRingMat = track(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(initialProf.ringSecondaryHex),
        emissive: new THREE.Color(initialProf.coreEmissiveHex),
        emissiveIntensity: initialProf.mode === "light" ? 0.18 : 0.36,
        metalness: 0.88,
        roughness: 0.2,
      })
    );

    const ring1 = new THREE.Mesh(track(new THREE.TorusGeometry(1.52, 0.015, 16, 128)), primaryRingMat);
    ring1.rotation.set(1.12, 0.28, 0.15);
    astrolabeGroup.add(ring1);

    const ring2 = new THREE.Mesh(track(new THREE.TorusGeometry(1.88, 0.013, 16, 140)), secondaryRingMat);
    ring2.rotation.set(-0.68, 0.54, -0.24);
    astrolabeGroup.add(ring2);

    const ring3Group = new THREE.Group();
    ring3Group.rotation.set(1.24, -0.22, 0.08);
    astrolabeGroup.add(ring3Group);

    const ring3 = new THREE.Mesh(track(new THREE.TorusGeometry(2.24, 0.011, 14, 148)), primaryRingMat);
    ring3Group.add(ring3);

    // 48 precision-machined vernier ticks locked around Ring 3 (1 instanced draw call)
    const tickGeo = track(new THREE.BoxGeometry(0.012, 0.075, 0.012));
    const tickInstanced = new THREE.InstancedMesh(tickGeo, primaryRingMat, TICK_COUNT);
    const tickDummy = new THREE.Object3D();
    for (let i = 0; i < TICK_COUNT; i++) {
      const a = (i / TICK_COUNT) * Math.PI * 2;
      const r = 2.24;
      tickDummy.position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
      tickDummy.rotation.set(0, 0, a + Math.PI / 2);
      tickDummy.scale.set(1, i % 4 === 0 ? 1.55 : 0.85, 1);
      tickDummy.updateMatrix();
      tickInstanced.setMatrixAt(i, tickDummy.matrix);
    }
    tickInstanced.instanceMatrix.needsUpdate = true;
    ring3Group.add(tickInstanced);

    // 3 Smooth Luminous Orbital Pearls gliding along the gimbal tracks
    const pearlGeo = track(new THREE.SphereGeometry(0.052, 20, 20));
    const pearlMat = track(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(initialProf.particleHex),
      })
    );
    const pearl1 = new THREE.Mesh(pearlGeo, pearlMat);
    const pearl2 = new THREE.Mesh(pearlGeo, pearlMat);
    const pearl3 = new THREE.Mesh(pearlGeo, pearlMat);
    ring1.add(pearl1);
    ring2.add(pearl2);
    ring3.add(pearl3);

    // 3. 150 Fine Depth-Faded Starlight / Seasonal Atmospheric Motes
    const particlePositions = new Float32Array(PARTICLE_COUNT * 3);
    const particleSeeds = new Float32Array(PARTICLE_COUNT);
    const particleScales = new Float32Array(PARTICLE_COUNT);

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const s1 = ((i * 73 + 19) % 997) / 997;
      const s2 = ((i * 151 + 43) % 991) / 991;
      const s3 = ((i * 271 + 89) % 983) / 983;
      particlePositions[i * 3] = (s1 - 0.5) * 14.5;
      particlePositions[i * 3 + 1] = (s2 - 0.5) * 6.8;
      particlePositions[i * 3 + 2] = (s3 - 0.5) * 5.6 - 1.0;
      particleSeeds[i] = s1;
      particleScales[i] = 0.55 + s2 * 0.85;
    }

    const particleGeo = track(new THREE.BufferGeometry());
    particleGeo.setAttribute("position", new THREE.BufferAttribute(particlePositions, 3));
    particleGeo.setAttribute("aSeed", new THREE.BufferAttribute(particleSeeds, 1));
    particleGeo.setAttribute("aScale", new THREE.BufferAttribute(particleScales, 1));

    const particleUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, maxDpr) },
      uDriftMode: { value: DRIFT_MODE_TO_INT[initialProf.driftMode] },
      uPointerWorld: { value: new THREE.Vector3(99, 99, 99) },
      uPrimaryColor: { value: new THREE.Color(initialProf.particleHex) },
      uSecondaryColor: { value: new THREE.Color(initialProf.particleSecondaryHex) },
      uIsLight: { value: initialProf.mode === "light" ? 1.0 : 0.0 },
    };

    const particleMat = track(
      new THREE.ShaderMaterial({
        vertexShader: PARTICLE_VERTEX,
        fragmentShader: PARTICLE_FRAGMENT,
        uniforms: particleUniforms,
        transparent: true,
        depthWrite: false,
        blending: initialProf.mode === "light" ? THREE.NormalBlending : THREE.AdditiveBlending,
      })
    );
    const particlePoints = new THREE.Points(particleGeo, particleMat);
    scene.add(particlePoints);

    // Spatial Framing: Centerpiece sits cleanly in the open Center Atrium (never behind left copy!)
    const syncViewportLayout = () => {
      if (!renderer || !container) return;
      const rect = container.getBoundingClientRect();
      const width = Math.max(1, Math.floor(rect.width));
      const height = Math.max(1, Math.floor(rect.height));

      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);

      const dpr = Math.min(window.devicePixelRatio || 1, width < 768 ? 1.5 : 2.0);
      renderer.setPixelRatio(dpr);
      particleUniforms.uPixelRatio.value = dpr;

      if (width < 768) {
        astrolabeGroup.position.set(0.65, 1.35, -0.9);
        astrolabeGroup.scale.setScalar(0.68);
      } else if (width < 1024) {
        astrolabeGroup.position.set(0.55, 0.35, -0.6);
        astrolabeGroup.scale.setScalar(0.84);
      } else {
        // Desktop 1024..1920+: framed dead-center in the open architectural bay between Left Copy & Right Folios
        astrolabeGroup.position.set(0.22, 0.22, -0.35);
        astrolabeGroup.scale.setScalar(0.96);
      }
    };

    syncViewportLayout();
    const resizeObserver = new ResizeObserver(() => {
      syncViewportLayout();
      if (!playingRef.current) renderSingleFrame(performance.now());
    });
    resizeObserver.observe(container);

    // Pointer + Scroll Camera-on-Rail state (zero React re-renders)
    const pointerTarget = { x: 0, y: 0, active: false };
    const pointerSmooth = { x: 0, y: 0 };
    let scrollProgressTarget = 0;
    let scrollProgressSmooth = 0;

    const handlePointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      if (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      ) {
        pointerTarget.active = false;
        return;
      }
      pointerTarget.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerTarget.y = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      pointerTarget.active = true;
    };

    const handleScroll = () => {
      const rect = container.getBoundingClientRect();
      if (rect.height <= 0) return;
      scrollProgressTarget = Math.max(0, Math.min(1, -rect.top / rect.height));
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("scroll", handleScroll, { passive: true });

    const targetCore = new THREE.Color();
    const targetEmissive = new THREE.Color();
    const targetRingPrimary = new THREE.Color();
    const targetRingSecondary = new THREE.Color();
    const targetParticleA = new THREE.Color();
    const targetParticleB = new THREE.Color();
    const targetAmbient = new THREE.Color();

    let elapsedSec = 0;
    let lastTimestamp = performance.now();
    let rafId: number | null = null;
    let notifiedReady = false;
    let currentBlendingMode = initialProf.mode;

    function renderSingleFrame(now: number) {
      if (!renderer) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTimestamp) / 1000));
      lastTimestamp = now;
      if (playingRef.current) {
        elapsedSec += dt;
      }

      const prof = profileRef.current;
      const colorLerp = Math.min(1, dt * 5.0);

      targetCore.set(prof.coreHex);
      targetEmissive.set(prof.coreEmissiveHex);
      targetRingPrimary.set(prof.ringPrimaryHex);
      targetRingSecondary.set(prof.ringSecondaryHex);
      targetParticleA.set(prof.particleHex);
      targetParticleB.set(prof.particleSecondaryHex);
      targetAmbient.set(prof.ambientHex);

      auroraUniforms.uPrimaryColor.value.lerp(targetEmissive, colorLerp);
      auroraUniforms.uSecondaryColor.value.lerp(targetRingSecondary, colorLerp);
      auroraUniforms.uHighlightColor.value.lerp(targetRingPrimary, colorLerp);

      coreUniforms.uCoreColor.value.lerp(targetCore, colorLerp);
      coreUniforms.uPrimaryColor.value.lerp(targetEmissive, colorLerp);
      coreUniforms.uSecondaryColor.value.lerp(targetRingSecondary, colorLerp);
      coreUniforms.uHighlightColor.value.lerp(targetRingPrimary, colorLerp);

      shellMat.color.lerp(targetRingPrimary, colorLerp);
      shellMat.emissive.lerp(targetEmissive, colorLerp);
      primaryRingMat.color.lerp(targetRingPrimary, colorLerp);
      primaryRingMat.emissive.lerp(targetRingPrimary, colorLerp);
      secondaryRingMat.color.lerp(targetRingSecondary, colorLerp);
      secondaryRingMat.emissive.lerp(targetEmissive, colorLerp);
      pearlMat.color.lerp(targetParticleA, colorLerp);

      particleUniforms.uPrimaryColor.value.lerp(targetParticleA, colorLerp);
      particleUniforms.uSecondaryColor.value.lerp(targetParticleB, colorLerp);
      particleUniforms.uDriftMode.value = DRIFT_MODE_TO_INT[prof.driftMode];

      ambientLight.color.lerp(targetAmbient, colorLerp);
      keyLight.color.lerp(targetRingPrimary, colorLerp);
      rimLight.color.lerp(targetEmissive, colorLerp);

      const targetIsLight = prof.mode === "light" ? 1.0 : 0.0;
      const nextLightVal =
        coreUniforms.uIsLight.value + (targetIsLight - coreUniforms.uIsLight.value) * colorLerp;
      coreUniforms.uIsLight.value = nextLightVal;
      auroraUniforms.uIsLight.value = nextLightVal;
      particleUniforms.uIsLight.value = nextLightVal;

      if (currentBlendingMode !== prof.mode) {
        currentBlendingMode = prof.mode;
        particleMat.blending =
          prof.mode === "light" ? THREE.NormalBlending : THREE.AdditiveBlending;
        particleMat.needsUpdate = true;
      }

      // Smooth damped pointer + scroll camera-on-rail choreography
      const pLerp = Math.min(1, dt * 4.2);
      const goalX = pointerTarget.active ? pointerTarget.x : 0;
      const goalY = pointerTarget.active ? pointerTarget.y : 0;
      pointerSmooth.x += (goalX - pointerSmooth.x) * pLerp;
      pointerSmooth.y += (goalY - pointerSmooth.y) * pLerp;
      scrollProgressSmooth += (scrollProgressTarget - scrollProgressSmooth) * pLerp;

      camera.position.x = pointerSmooth.x * 0.36;
      camera.position.y = 0.08 + pointerSmooth.y * 0.22 - scrollProgressSmooth * 0.35;
      camera.position.z = 8.2 - scrollProgressSmooth * 0.65;
      camera.lookAt(0.18, 0.06, -0.4);

      coreUniforms.uTime.value = elapsedSec;
      coreUniforms.uPointer.value.set(pointerSmooth.x, pointerSmooth.y);
      auroraUniforms.uTime.value = elapsedSec;
      auroraUniforms.uPointer.value.set(pointerSmooth.x, pointerSmooth.y);
      particleUniforms.uTime.value = elapsedSec;

      if (pointerTarget.active) {
        particleUniforms.uPointerWorld.value.set(
          pointerSmooth.x * 4.8,
          pointerSmooth.y * 2.8,
          0.3
        );
      } else {
        particleUniforms.uPointerWorld.value.set(99, 99, 99);
      }

      const speed = prof.ringSpeed;
      coreMesh.rotation.y = elapsedSec * 0.22 * speed + pointerSmooth.x * 0.42;
      coreMesh.rotation.x = Math.sin(elapsedSec * 0.35) * 0.16 - pointerSmooth.y * 0.32;

      ring1.rotation.z = elapsedSec * 0.26 * speed;
      ring1.rotation.y = 0.28 + pointerSmooth.x * 0.22;
      ring2.rotation.z = -elapsedSec * 0.19 * speed;
      ring2.rotation.x = -0.68 + pointerSmooth.y * 0.18;
      ring3Group.rotation.z = elapsedSec * 0.12 * speed;
      ring3Group.rotation.y = -0.22 + Math.sin(elapsedSec * 0.24) * 0.12;

      // Orbiting pearls along each ring's circumference
      const a1 = elapsedSec * 0.62 * speed;
      pearl1.position.set(Math.cos(a1) * 1.52, Math.sin(a1) * 1.52, 0);
      const a2 = -elapsedSec * 0.48 * speed + 2.1;
      pearl2.position.set(Math.cos(a2) * 1.88, Math.sin(a2) * 1.88, 0);
      const a3 = elapsedSec * 0.34 * speed + 4.2;
      pearl3.position.set(Math.cos(a3) * 2.24, Math.sin(a3) * 2.24, 0);

      renderer.render(scene, camera);

      if (!notifiedReady) {
        notifiedReady = true;
        onReadyRef.current?.();
      }
    }

    function tick(now: number) {
      renderSingleFrame(now);
      if (playingRef.current) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = null;
      }
    }

    renderSingleFrame(performance.now());
    if (playingRef.current) {
      rafId = window.requestAnimationFrame(tick);
    }

    const syncTimer = window.setInterval(() => {
      if (playingRef.current && rafId === null) {
        lastTimestamp = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    }, 220);

    return () => {
      window.clearInterval(syncTimer);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("scroll", handleScroll);
      for (const item of disposables) {
        try {
          item.dispose();
        } catch {}
      }
      try {
        renderer?.dispose();
      } catch {}
    };
  }, [useThreeEngine]);

  if (classifiedSpline) {
    return (
      <div
        ref={mountRef}
        aria-hidden="true"
        data-testid="landing-spline-stage"
        className="pointer-events-none absolute inset-0 overflow-hidden select-none"
      >
        {classifiedSpline.kind === "splinecode" ? (
          splineViewerReady ? (
            React.createElement("spline-viewer", {
              url: classifiedSpline.url,
              "loading-anim-type": "none",
              style: { width: "100%", height: "100%", display: "block" },
            })
          ) : null
        ) : (
          <iframe
            src={classifiedSpline.url}
            title="Interactive 3D Hero Scene"
            loading="lazy"
            sandbox="allow-scripts allow-same-origin"
            onLoad={() => onReady?.()}
            onError={() => setSplineFailed(true)}
            className="h-full w-full border-0 pointer-events-none"
          />
        )}
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      data-testid="landing-three-wave-stage"
      data-archetype={profile.archetype}
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}

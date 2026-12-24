"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import {
  classifySplineSceneUrl,
  type Hero3DDriftMode,
  type Hero3DEngineMode,
  type Hero3DThemeProfile,
} from "@/config/hero-scenes";

export interface LivingArchiveThreeSceneProps {
  profile: Hero3DThemeProfile;
  engine: Hero3DEngineMode;
  splineUrl?: string | null;
  /** Whether the 3D loop should actively tick (false pauses rAF immediately to save GPU/battery) */
  playing: boolean;
  /** Active featured series index (0..4) — triggers a smooth damped orbital bay rotation */
  activeSeriesIndex: number;
  /** Invoked after the first WebGL frame or Spline scene renders */
  onReady?: () => void;
  /** Invoked if WebGL context creation fails and no 3D canvas can render */
  onFallback?: () => void;
}

const DRIFT_MODE_TO_INT: Record<Hero3DDriftMode, number> = {
  embers: 0,
  snow: 1,
  petals: 2,
  qi: 3,
  aurora: 4,
};

const CORE_VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormalWorld;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  void main() {
    vLocalPos = position;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const CORE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPulse;
  uniform vec3 uCoreColor;
  uniform vec3 uEmissiveColor;
  uniform vec3 uHighlightColor;

  varying vec3 vNormalWorld;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 V = normalize(vViewDir);

    float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.4);
    float facetLight = 0.35 + 0.65 * clamp(dot(N, normalize(vec3(0.45, 0.78, 0.55))), 0.0, 1.0);

    // Travelling metallic sheen ribbon across crystal facets
    float sheenWave = sin(vLocalPos.y * 5.2 - uTime * 1.65 + vLocalPos.x * 2.8);
    float sheen = smoothstep(0.72, 0.99, sheenWave) * 0.55;

    vec3 base = mix(uCoreColor * facetLight, uEmissiveColor, fresnel * 0.82);
    base += uHighlightColor * (sheen + fresnel * 0.32 + uPulse * 0.38);

    float alpha = clamp(0.84 + fresnel * 0.16, 0.0, 1.0);
    gl_FragColor = vec4(base, alpha);
  }
`;

const FOLIO_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vViewDir;
  varying float vDepthFade;

  void main() {
    vUv = uv;
    mat4 instModel = modelMatrix * instanceMatrix;
    vec4 worldPos = instModel * vec4(position, 1.0);
    vNormalWorld = normalize(mat3(instModel) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);

    vec4 mvPos = viewMatrix * worldPos;
    // Fade distant archive monoliths smoothly into the atmospheric depth
    vDepthFade = smoothstep(-15.5, -5.2, mvPos.z);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const FOLIO_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSlabColor;
  uniform vec3 uEdgeColor;
  uniform vec3 uFogColor;
  uniform float uIsLight;

  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vViewDir;
  varying float vDepthFade;

  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 V = normalize(vViewDir);

    // Crisp 2:3 collector folio border + subtle inner bookplate rule
    float edgeX = min(vUv.x, 1.0 - vUv.x);
    float edgeY = min(vUv.y, 1.0 - vUv.y);
    float outerRim = 1.0 - smoothstep(0.012, 0.048, min(edgeX, edgeY));
    float innerRuleX = abs(edgeX - 0.085);
    float innerRuleY = abs(edgeY - 0.065);
    float innerRule = (1.0 - smoothstep(0.0, 0.012, min(innerRuleX, innerRuleY))) *
      step(0.06, edgeX) * step(0.045, edgeY) * 0.35;

    float keyLight = 0.42 + 0.58 * clamp(dot(N, normalize(vec3(-0.35, 0.65, 0.68))), 0.0, 1.0);
    float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.8);

    // Gentle diagonal specular sweep across the folio cover
    float sweep = smoothstep(
      0.84,
      0.995,
      sin((vUv.x * 1.4 + vUv.y * 2.1) * 3.14159 - uTime * 0.85)
    ) * 0.22;

    vec3 surface = uSlabColor * keyLight;
    vec3 trim = uEdgeColor * (outerRim * 0.88 + innerRule + fresnel * 0.52 + sweep);
    vec3 composed = mix(uFogColor, surface + trim, clamp(vDepthFade, 0.18, 1.0));

    float baseAlpha = mix(0.76, 0.62, uIsLight) * clamp(vDepthFade + 0.15, 0.25, 0.94);
    float alpha = clamp(baseAlpha + outerRim * 0.18, 0.0, 0.96);
    gl_FragColor = vec4(composed, alpha);
  }
`;

const PARTICLE_VERTEX_SHADER = /* glsl */ `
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
      // 0: Sovereign embers — warm slow upward convection + gentle curl
      pos.y = mod(pos.y + t * (0.16 + aSeed * 0.18) + 3.4, 6.8) - 3.4;
      pos.x += sin(t * 0.55 + aSeed * 6.2831) * 0.22;
      pos.z += cos(t * 0.42 + aSeed * 6.2831) * 0.18;
    } else if (uDriftMode < 1.5) {
      // 1: Winter crystalline snowfall — serene downward drift + lateral flutter
      pos.y = 3.4 - mod(t * (0.24 + aSeed * 0.22) + aSeed * 6.8, 6.8);
      pos.x += sin(t * 0.75 + aSeed * 12.56) * 0.32;
      pos.z += cos(t * 0.5 + aSeed * 9.42) * 0.2;
    } else if (uDriftMode < 2.5) {
      // 2: Literary sunlit petals / paper motes — diagonal veranda breeze
      pos.x = mod(pos.x + t * (0.2 + aSeed * 0.14) + 5.5, 11.0) - 5.5;
      pos.y = 3.4 - mod(t * (0.12 + aSeed * 0.12) + aSeed * 6.8, 6.8);
      pos.z += sin(t * 0.6 + aSeed * 6.2831) * 0.24;
    } else if (uDriftMode < 3.5) {
      // 3: Murim jade / amber qi — meditative spiral ascent around the sanctum
      float angle = t * (0.18 + aSeed * 0.14) + aSeed * 6.2831;
      float rad = length(pos.xz);
      pos.x = cos(angle) * rad;
      pos.z = sin(angle) * rad;
      pos.y = mod(pos.y + t * 0.15 + 3.4, 6.8) - 3.4;
    } else {
      // 4: Cyber aurora prism motes — calm suspended harmonic wave
      pos.y += sin(t * 0.65 + pos.x * 0.7 + aSeed * 6.2831) * 0.26;
      pos.x += cos(t * 0.4 + aSeed * 6.2831) * 0.16;
    }

    // Smooth 3D cursor repulsion field so moving the pointer parts nearby motes
    vec3 toParticle = pos - uPointerWorld;
    float dist = length(toParticle);
    float repel = smoothstep(2.1, 0.05, dist);
    pos += normalize(toParticle + vec3(0.0001)) * repel * 0.58;

    vTwinkle = 0.55 + 0.45 * sin(t * (1.5 + aSeed * 1.8) + aSeed * 18.84);

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = clamp((16.0 * aScale * uPixelRatio) / max(-mvPosition.z, 1.2), 2.0, 22.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const PARTICLE_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;
  uniform float uIsLight;

  varying float vSeed;
  varying float vTwinkle;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    // Anti-aliased radial core + subtle 4-point starlight diffraction cross
    float radial = smoothstep(0.5, 0.04, d);
    float crossGlint =
      (1.0 - smoothstep(0.0, 0.075, abs(uv.x))) * (1.0 - smoothstep(0.0, 0.36, abs(uv.y))) +
      (1.0 - smoothstep(0.0, 0.075, abs(uv.y))) * (1.0 - smoothstep(0.0, 0.36, abs(uv.x)));

    float intensity = clamp(radial * 0.78 + crossGlint * 0.42, 0.0, 1.0) * vTwinkle;
    vec3 col = mix(uPrimaryColor, uSecondaryColor, fract(vSeed * 3.7));
    float alpha = intensity * mix(0.82, 0.58, uIsLight);

    gl_FragColor = vec4(col, alpha);
  }
`;

const FOLIO_COUNT = 18;
const DIAL_TICK_COUNT = 24;
const PARTICLE_COUNT = 260;

/**
 * Interactive Three.js WebGL 3D Scene + Optional Spline.design Stage ("The Living Archive")
 *
 * Designed specifically for `/` (Root Homepage):
 *  - Renders an interactive 3D Celestial Archive Orrery (faceted GLSL relic crystal, counter-rotating
 *    metallic armillary rings with 24 instanced meridian ticks, 18 instanced 2:3 floating manga folio
 *    monoliths in 1 draw call, and 260 custom-shader atmospheric particles with cursor repulsion).
 *  - Morphs materials, lights, and particle physics smoothly across all 19 MommyScans themes in-place
 *    without ever recreating the WebGL context.
 *  - Supports pasting a live `spline.design` `.splinecode` or embed URL from Admin Hero Studio.
 */
export function LivingArchiveThreeScene({
  profile,
  engine,
  splineUrl,
  playing,
  activeSeriesIndex,
  onReady,
  onFallback,
}: LivingArchiveThreeSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [splineFailed, setSplineFailed] = useState(false);
  const [splineViewerScriptReady, setSplineViewerScriptReady] = useState(false);

  const classifiedSpline = useMemo(
    () => (engine === "spline" && !splineFailed ? classifySplineSceneUrl(splineUrl) : null),
    [engine, splineUrl, splineFailed]
  );

  // Lazy-load official @splinetool/viewer web component ONLY if Admin explicitly configures a .splinecode URL
  useEffect(() => {
    if (!classifiedSpline || classifiedSpline.kind !== "splinecode") return;
    if (typeof window === "undefined") return;
    if (window.customElements?.get("spline-viewer")) {
      setSplineViewerScriptReady(true);
      onReady?.();
      return;
    }

    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-spline-viewer-runtime="true"]'
    );
    if (existing) {
      const handleLoad = () => {
        setSplineViewerScriptReady(true);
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
      setSplineViewerScriptReady(true);
      onReady?.();
    };
    script.onerror = () => {
      // Gracefully fall back to self-hosted Three.js 3D scene if CDN is unreachable
      setSplineFailed(true);
    };
    document.head.appendChild(script);
  }, [classifiedSpline, onReady]);

  // Mutable refs for zero-re-render 60/120fps WebGL loop
  const playingRef = useRef(playing);
  playingRef.current = playing;

  const profileRef = useRef(profile);
  profileRef.current = profile;

  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const onFallbackRef = useRef(onFallback);
  onFallbackRef.current = onFallback;

  const targetOrbitStepRef = useRef(0);
  const pulseRef = useRef(0);
  const prevSeriesIdxRef = useRef(activeSeriesIndex);

  useEffect(() => {
    if (prevSeriesIdxRef.current !== activeSeriesIndex) {
      const delta = activeSeriesIndex - prevSeriesIdxRef.current;
      prevSeriesIdxRef.current = activeSeriesIndex;
      targetOrbitStepRef.current += (delta >= 0 ? 1 : -1) * 0.56;
      pulseRef.current = 1.0;
    }
  }, [activeSeriesIndex]);

  // Dedicated Three.js WebGL Engine (active whenever engine === "threejs" or Spline falls back)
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
        antialias: window.innerWidth >= 768,
        powerPreference: "high-performance",
        stencil: false,
        depth: true,
      });
    } catch {
      try {
        renderer = new THREE.WebGLRenderer({
          canvas,
          alpha: true,
          antialias: false,
        });
      } catch {
        onFallbackRef.current?.();
        return;
      }
    }

    const getBoundedDpr = () =>
      Math.min(window.devicePixelRatio || 1, window.innerWidth < 768 ? 1.35 : 1.75);

    renderer.setPixelRatio(getBoundedDpr());
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.1, 50);
    camera.position.set(0, 0.12, 9.2);

    const p0 = profileRef.current;

    // Live lerped color targets (zero GC allocations during rAF)
    const curCore = new THREE.Color(p0.coreHex);
    const curEmissive = new THREE.Color(p0.coreEmissiveHex);
    const curRing1 = new THREE.Color(p0.ringPrimaryHex);
    const curRing2 = new THREE.Color(p0.ringSecondaryHex);
    const curSlab = new THREE.Color(p0.folioSlabHex);
    const curEdge = new THREE.Color(p0.folioEdgeHex);
    const curPart1 = new THREE.Color(p0.particleHex);
    const curPart2 = new THREE.Color(p0.particleSecondaryHex);
    const curAmbient = new THREE.Color(p0.ambientHex);
    const curFog = new THREE.Color(p0.fogHex);

    const tgtColor = new THREE.Color();

    // Lighting rig for metallic astrolabe rings
    const ambientLight = new THREE.AmbientLight(curAmbient, p0.mode === "light" ? 1.45 : 0.95);
    const keyLight = new THREE.DirectionalLight(curRing1, p0.mode === "light" ? 1.9 : 2.35);
    keyLight.position.set(3.5, 4.8, 5.2);
    const rimLight = new THREE.PointLight(curEmissive, 2.6, 14, 1.5);
    rimLight.position.set(0, 0.2, 1.4);
    scene.add(ambientLight, keyLight, rimLight);

    // Master focal group (positioned right-of-center on desktop so left H1 text stays quiet & legible)
    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    const orreryGroup = new THREE.Group();
    rootGroup.add(orreryGroup);

    // 1. Sculpted Faceted Archive Relic Core (GLSL Fresnel + metallic sheen)
    const coreGeo = new THREE.OctahedronGeometry(0.78, 1);
    coreGeo.scale(0.86, 1.28, 0.86);
    const coreUniforms = {
      uTime: { value: 0 },
      uPulse: { value: 0 },
      uCoreColor: { value: curCore.clone() },
      uEmissiveColor: { value: curEmissive.clone() },
      uHighlightColor: { value: curRing1.clone() },
    };
    const coreMat = new THREE.ShaderMaterial({
      vertexShader: CORE_VERTEX_SHADER,
      fragmentShader: CORE_FRAGMENT_SHADER,
      uniforms: coreUniforms,
      transparent: true,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    orreryGroup.add(coreMesh);

    // Articulated wireframe reliquary cage around the core
    const cageGeo = new THREE.IcosahedronGeometry(1.12, 1);
    const cageMat = new THREE.MeshBasicMaterial({
      color: curRing1,
      wireframe: true,
      transparent: true,
      opacity: p0.mode === "light" ? 0.24 : 0.3,
    });
    const cageMesh = new THREE.Mesh(cageGeo, cageMat);
    orreryGroup.add(cageMesh);

    // 2. Three Concentric Counter-Rotating 3D Armillary Astrolabe Rings
    const ring1Geo = new THREE.TorusGeometry(2.14, 0.026, 16, 128);
    const ring1Mat = new THREE.MeshStandardMaterial({
      color: curRing1,
      emissive: curEmissive,
      emissiveIntensity: 0.22,
      metalness: 0.88,
      roughness: 0.22,
    });
    const ring1Mesh = new THREE.Mesh(ring1Geo, ring1Mat);
    ring1Mesh.rotation.x = Math.PI * 0.36;
    ring1Mesh.rotation.y = -Math.PI * 0.12;
    orreryGroup.add(ring1Mesh);

    // 24 Instanced Meridian Dial Ticks along Ring 1 (1 GPU draw call)
    const tickGeo = new THREE.BoxGeometry(0.022, 0.13, 0.022);
    const tickMat = new THREE.MeshBasicMaterial({
      color: curRing1,
      transparent: true,
      opacity: 0.72,
    });
    const tickInstanced = new THREE.InstancedMesh(tickGeo, tickMat, DIAL_TICK_COUNT);
    const tickDummy = new THREE.Object3D();
    for (let i = 0; i < DIAL_TICK_COUNT; i++) {
      const a = (i / DIAL_TICK_COUNT) * Math.PI * 2;
      const major = i % 6 === 0;
      const r = 2.14 + (major ? 0.09 : 0.055);
      tickDummy.position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
      tickDummy.rotation.set(0, 0, a + Math.PI * 0.5);
      tickDummy.scale.set(1, major ? 1.45 : 0.85, 1);
      tickDummy.updateMatrix();
      tickInstanced.setMatrixAt(i, tickDummy.matrix);
    }
    tickInstanced.instanceMatrix.needsUpdate = true;
    ring1Mesh.add(tickInstanced);

    const ring2Geo = new THREE.TorusGeometry(1.74, 0.022, 16, 112);
    const ring2Mat = new THREE.MeshStandardMaterial({
      color: curRing2,
      emissive: curCore,
      emissiveIntensity: 0.18,
      metalness: 0.84,
      roughness: 0.26,
    });
    const ring2Mesh = new THREE.Mesh(ring2Geo, ring2Mat);
    ring2Mesh.rotation.x = -Math.PI * 0.28;
    ring2Mesh.rotation.y = Math.PI * 0.24;
    orreryGroup.add(ring2Mesh);

    const ring3Geo = new THREE.TorusGeometry(1.38, 0.017, 12, 96);
    const ring3Mat = new THREE.MeshStandardMaterial({
      color: curEdge,
      emissive: curEmissive,
      emissiveIntensity: 0.24,
      metalness: 0.9,
      roughness: 0.18,
    });
    const ring3Mesh = new THREE.Mesh(ring3Geo, ring3Mat);
    ring3Mesh.rotation.x = Math.PI * 0.18;
    ring3Mesh.rotation.z = Math.PI * 0.22;
    orreryGroup.add(ring3Mesh);

    // 3. 18 Instanced 3D Floating Manga Folio Monoliths (True 2:3 ratio, 1 GPU draw call)
    const folioGeo = new THREE.BoxGeometry(0.62, 0.93, 0.042);
    const folioUniforms = {
      uTime: { value: 0 },
      uSlabColor: { value: curSlab.clone() },
      uEdgeColor: { value: curEdge.clone() },
      uFogColor: { value: curFog.clone() },
      uIsLight: { value: p0.mode === "light" ? 1.0 : 0.0 },
    };
    const folioMat = new THREE.ShaderMaterial({
      vertexShader: FOLIO_VERTEX_SHADER,
      fragmentShader: FOLIO_FRAGMENT_SHADER,
      uniforms: folioUniforms,
      transparent: true,
    });
    const folioInstanced = new THREE.InstancedMesh(folioGeo, folioMat, FOLIO_COUNT);
    folioInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    rootGroup.add(folioInstanced);

    const folioMeta = Array.from({ length: FOLIO_COUNT }, (_, i) => {
      const ringLayer = i % 3;
      const baseAngle = (i / FOLIO_COUNT) * Math.PI * 2;
      const radius = 2.65 + ringLayer * 0.78 + (i % 2) * 0.22;
      const baseY = ((i % 5) - 2) * 0.56 + (ringLayer - 1) * 0.18;
      const baseZ = -0.35 - ringLayer * 0.65;
      const scale = 0.74 + ((i * 7) % 5) * 0.09;
      return {
        baseAngle,
        radius,
        baseY,
        baseZ,
        scale,
        phase: i * 0.73,
        tiltX: ((i % 3) - 1) * 0.11,
      };
    });

    // 4. Custom GLSL Volumetric Atmospheric Particle Field (1 GPU draw call)
    const particleGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(PARTICLE_COUNT * 3);
    const seeds = new Float32Array(PARTICLE_COUNT);
    const scales = new Float32Array(PARTICLE_COUNT);

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      // Deterministic Halton-like distribution so SSR/Playwright runs look consistently composed
      const s1 = Math.sin(i * 12.9898 + 1.234) * 43758.5453;
      const r1 = s1 - Math.floor(s1);
      const s2 = Math.sin(i * 78.233 + 4.567) * 29432.1357;
      const r2 = s2 - Math.floor(s2);
      const s3 = Math.sin(i * 39.425 + 8.901) * 19583.7531;
      const r3 = s3 - Math.floor(s3);

      positions[i * 3] = (r1 - 0.42) * 12.5;
      positions[i * 3 + 1] = (r2 - 0.5) * 6.8;
      positions[i * 3 + 2] = (r3 - 0.55) * 6.4;
      seeds[i] = r1;
      scales[i] = 0.65 + r3 * 1.15;
    }

    particleGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    particleGeo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
    particleGeo.setAttribute("aScale", new THREE.BufferAttribute(scales, 1));

    const particleUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: getBoundedDpr() },
      uDriftMode: { value: DRIFT_MODE_TO_INT[p0.driftMode] },
      uPointerWorld: { value: new THREE.Vector3(99, 99, 99) },
      uPrimaryColor: { value: curPart1.clone() },
      uSecondaryColor: { value: curPart2.clone() },
      uIsLight: { value: p0.mode === "light" ? 1.0 : 0.0 },
    };
    const particleMat = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERTEX_SHADER,
      fragmentShader: PARTICLE_FRAGMENT_SHADER,
      uniforms: particleUniforms,
      transparent: true,
      depthWrite: false,
      blending: p0.mode === "light" ? THREE.NormalBlending : THREE.AdditiveBlending,
    });
    const particlePoints = new THREE.Points(particleGeo, particleMat);
    scene.add(particlePoints);

    // Responsive layout framing (keeps left 44% calm behind headline on desktop)
    const syncSize = () => {
      if (!renderer || !container) return;
      const rect = container.getBoundingClientRect();
      const w = Math.max(1, Math.floor(rect.width));
      const h = Math.max(1, Math.floor(rect.height));
      const dpr = getBoundedDpr();
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      particleUniforms.uPixelRatio.value = dpr;

      camera.aspect = w / h;
      camera.updateProjectionMatrix();

      if (w >= 1024) {
        rootGroup.position.set(2.08, 0.12, -0.28);
        rootGroup.scale.setScalar(1.02);
      } else if (w >= 768) {
        rootGroup.position.set(1.35, 0.14, -0.45);
        rootGroup.scale.setScalar(0.88);
      } else {
        rootGroup.position.set(0.28, 0.38, -0.95);
        rootGroup.scale.setScalar(0.74);
      }
    };

    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(container);

    // Passive pointer parallax & click ripple (zero React state updates)
    const targetPointer = { x: 0, y: 0, active: false };
    const smoothPointer = { x: 0, y: 0 };

    const onPointerMove = (e: PointerEvent) => {
      if (!playingRef.current || !container) return;
      const rect = container.getBoundingClientRect();
      if (e.clientY > rect.bottom + 120 || e.clientY < rect.top - 80) return;
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);
      targetPointer.x = Math.max(-1, Math.min(1, nx));
      targetPointer.y = Math.max(-1, Math.min(1, ny));
      targetPointer.active = true;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (!playingRef.current || !container) return;
      const rect = container.getBoundingClientRect();
      if (
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom
      ) {
        pulseRef.current = Math.min(1.0, pulseRef.current + 0.65);
      }
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });

    let contextLost = false;
    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    const onContextRestored = () => {
      contextLost = false;
      syncSize();
    };
    canvas.addEventListener("webglcontextlost", onContextLost);
    canvas.addEventListener("webglcontextrestored", onContextRestored);

    const folioDummy = new THREE.Object3D();
    let rafId = 0;
    let firstFrameNotified = false;
    let frameCount = 0;
    let elapsed = 0;
    let smoothOrbitStep = 0;
    let lastNow = performance.now();

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;

      if (!contextLost && renderer) {
        const prof = profileRef.current;
        elapsed += dt;

        // Exponentially damp pointer & orbital impulse (frame-rate independent 60–144Hz)
        const ptrAlpha = 1 - Math.exp(-dt * 5.8);
        smoothPointer.x += (targetPointer.x - smoothPointer.x) * ptrAlpha;
        smoothPointer.y += (targetPointer.y - smoothPointer.y) * ptrAlpha;

        const orbitAlpha = 1 - Math.exp(-dt * 4.5);
        smoothOrbitStep += (targetOrbitStepRef.current - smoothOrbitStep) * orbitAlpha;
        pulseRef.current = Math.max(0, pulseRef.current - dt * 1.45);

        // Smooth live 19-theme color & shader uniform morphing
        const colAlpha = 1 - Math.exp(-dt * 5.2);
        curCore.lerp(tgtColor.set(prof.coreHex), colAlpha);
        curEmissive.lerp(tgtColor.set(prof.coreEmissiveHex), colAlpha);
        curRing1.lerp(tgtColor.set(prof.ringPrimaryHex), colAlpha);
        curRing2.lerp(tgtColor.set(prof.ringSecondaryHex), colAlpha);
        curSlab.lerp(tgtColor.set(prof.folioSlabHex), colAlpha);
        curEdge.lerp(tgtColor.set(prof.folioEdgeHex), colAlpha);
        curPart1.lerp(tgtColor.set(prof.particleHex), colAlpha);
        curPart2.lerp(tgtColor.set(prof.particleSecondaryHex), colAlpha);
        curAmbient.lerp(tgtColor.set(prof.ambientHex), colAlpha);
        curFog.lerp(tgtColor.set(prof.fogHex), colAlpha);

        const isLightVal = prof.mode === "light" ? 1.0 : 0.0;
        const desiredBlending =
          prof.mode === "light" ? THREE.NormalBlending : THREE.AdditiveBlending;
        if (particleMat.blending !== desiredBlending) {
          particleMat.blending = desiredBlending;
          particleMat.needsUpdate = true;
        }

        ambientLight.color.copy(curAmbient);
        ambientLight.intensity = prof.mode === "light" ? 1.45 : 0.95;
        keyLight.color.copy(curRing1);
        rimLight.color.copy(curEmissive);
        rimLight.intensity = 2.4 + pulseRef.current * 1.3;

        coreUniforms.uTime.value = elapsed;
        coreUniforms.uPulse.value = pulseRef.current;
        coreUniforms.uCoreColor.value.copy(curCore);
        coreUniforms.uEmissiveColor.value.copy(curEmissive);
        coreUniforms.uHighlightColor.value.copy(curRing1);

        cageMat.color.copy(curRing1);
        cageMat.opacity = prof.mode === "light" ? 0.24 : 0.3;
        ring1Mat.color.copy(curRing1);
        ring1Mat.emissive.copy(curEmissive);
        tickMat.color.copy(curRing1);
        ring2Mat.color.copy(curRing2);
        ring2Mat.emissive.copy(curCore);
        ring3Mat.color.copy(curEdge);
        ring3Mat.emissive.copy(curEmissive);

        folioUniforms.uTime.value = elapsed;
        folioUniforms.uSlabColor.value.copy(curSlab);
        folioUniforms.uEdgeColor.value.copy(curEdge);
        folioUniforms.uFogColor.value.copy(curFog);
        folioUniforms.uIsLight.value = isLightVal;

        particleUniforms.uTime.value = elapsed;
        particleUniforms.uDriftMode.value = DRIFT_MODE_TO_INT[prof.driftMode];
        particleUniforms.uPrimaryColor.value.copy(curPart1);
        particleUniforms.uSecondaryColor.value.copy(curPart2);
        particleUniforms.uIsLight.value = isLightVal;
        if (targetPointer.active) {
          particleUniforms.uPointerWorld.value.set(
            smoothPointer.x * 5.4,
            smoothPointer.y * 3.1,
            0.5
          );
        }

        // Camera & Orrery interactive parallax + serene harmonic motion
        camera.position.x = smoothPointer.x * 0.42;
        camera.position.y = 0.12 + smoothPointer.y * 0.28;
        camera.lookAt(rootGroup.position.x * 0.45, 0.06, 0);

        const speed = prof.ringSpeed;
        coreMesh.rotation.y = elapsed * 0.32 * speed + smoothOrbitStep * 0.5;
        coreMesh.rotation.x = Math.sin(elapsed * 0.45) * 0.14;
        coreMesh.position.y = Math.sin(elapsed * 1.1) * 0.08;
        const pulseScale = 1 + pulseRef.current * 0.08;
        coreMesh.scale.setScalar(pulseScale);

        cageMesh.rotation.y = -elapsed * 0.22 * speed;
        cageMesh.rotation.z = elapsed * 0.14 * speed;
        cageMesh.position.y = coreMesh.position.y;

        ring1Mesh.rotation.z = elapsed * 0.24 * speed + smoothOrbitStep * 0.35;
        ring2Mesh.rotation.z = -elapsed * 0.31 * speed - smoothOrbitStep * 0.25;
        ring2Mesh.rotation.y = Math.PI * 0.24 + Math.sin(elapsed * 0.35) * 0.16;
        ring3Mesh.rotation.y = elapsed * 0.42 * speed + smoothOrbitStep * 0.45;

        orreryGroup.rotation.y = smoothPointer.x * 0.28;
        orreryGroup.rotation.x = -smoothPointer.y * 0.2;

        // Update all 18 floating 2:3 manga folio monoliths in a single InstancedMesh buffer
        const globalSpin = elapsed * 0.085 * speed + smoothOrbitStep;
        const spread = prof.folioSpread;
        for (let i = 0; i < FOLIO_COUNT; i++) {
          const m = folioMeta[i];
          const theta = m.baseAngle + globalSpin;
          const r = m.radius * spread;
          const fx = Math.cos(theta) * r;
          const fz = Math.sin(theta) * (r * 0.62) + m.baseZ;
          const fy = m.baseY + Math.sin(elapsed * 0.9 + m.phase) * 0.15;

          folioDummy.position.set(fx, fy, fz);
          // Face slightly inward toward the archive center while banking gently with pointer
          folioDummy.rotation.set(
            m.tiltX - smoothPointer.y * 0.12 + Math.cos(elapsed * 0.6 + m.phase) * 0.05,
            -theta + Math.PI * 0.5 + smoothPointer.x * 0.18,
            Math.sin(elapsed * 0.5 + m.phase) * 0.06
          );
          folioDummy.scale.setScalar(m.scale);
          folioDummy.updateMatrix();
          folioInstanced.setMatrixAt(i, folioDummy.matrix);
        }
        folioInstanced.instanceMatrix.needsUpdate = true;

        renderer.render(scene, camera);
        frameCount++;
        if (frameCount === 1 || frameCount % 30 === 0) {
          canvas.dataset.frames = String(frameCount);
        }

        if (!firstFrameNotified) {
          firstFrameNotified = true;
          onReadyRef.current?.();
        }
      }

      if (playingRef.current) {
        rafId = window.requestAnimationFrame(renderFrame);
      } else {
        rafId = 0;
      }
    };

    // Expose start/stop handle on canvas element so the playing effect can resume cleanly
    const startLoop = () => {
      if (!rafId && playingRef.current) {
        lastNow = performance.now();
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };
    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    (canvas as HTMLCanvasElement & { __start3d?: () => void; __stop3d?: () => void }).__start3d =
      startLoop;
    (canvas as HTMLCanvasElement & { __start3d?: () => void; __stop3d?: () => void }).__stop3d =
      stopLoop;

    if (playingRef.current) {
      startLoop();
    }

    return () => {
      stopLoop();
      ro.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);

      coreGeo.dispose();
      coreMat.dispose();
      cageGeo.dispose();
      cageMat.dispose();
      ring1Geo.dispose();
      ring1Mat.dispose();
      tickGeo.dispose();
      tickMat.dispose();
      tickInstanced.dispose();
      ring2Geo.dispose();
      ring2Mat.dispose();
      ring3Geo.dispose();
      ring3Mat.dispose();
      folioGeo.dispose();
      folioMat.dispose();
      folioInstanced.dispose();
      particleGeo.dispose();
      particleMat.dispose();
      renderer?.dispose();
    };
  }, [useThreeEngine]);

  // Pause/resume rAF immediately without tearing down WebGL resources
  useEffect(() => {
    const canvas = canvasRef.current as
      | (HTMLCanvasElement & { __start3d?: () => void; __stop3d?: () => void })
      | null;
    if (!canvas) return;
    if (playing) {
      canvas.__start3d?.();
    } else {
      canvas.__stop3d?.();
    }
  }, [playing]);

  if (classifiedSpline) {
    return (
      <div
        data-testid="hero-spline-stage"
        data-spline-kind={classifiedSpline.kind}
        className="absolute inset-0 h-full w-full"
      >
        {classifiedSpline.kind === "embed" ? (
          <iframe
            src={classifiedSpline.url}
            title="Interactive 3D Archive Scene"
            loading="lazy"
            onLoad={() => onReady?.()}
            onError={() => setSplineFailed(true)}
            className="h-full w-full border-0"
            allow="autoplay; fullscreen; xr-spatial-tracking"
          />
        ) : splineViewerScriptReady ? (
          React.createElement("spline-viewer", {
            url: classifiedSpline.url,
            "loading-anim-type": "none",
            style: { width: "100%", height: "100%", display: "block" },
          })
        ) : null}
      </div>
    );
  }

  return (
    <div ref={mountRef} className="absolute inset-0 h-full w-full">
      <canvas
        ref={canvasRef}
        data-testid="hero-three-canvas"
        data-engine="threejs"
        data-theme-id={profile.themeId}
        data-archetype={profile.archetype}
        data-drift={profile.driftMode}
        data-playing={String(playing)}
        aria-hidden="true"
        className="block h-full w-full"
      />
    </div>
  );
}

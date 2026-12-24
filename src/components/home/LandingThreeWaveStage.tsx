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
/*  1. Iridescent 3D Silk / Topographic Ribbon Wave Mesh (MotionSites / Three) */
/* -------------------------------------------------------------------------- */
const RIBBON_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec2 uPointer;

  varying vec2 vUv;
  varying float vElevation;
  varying vec3 vNormalWorld;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    vec3 pos = position;

    // Multi-octave harmonic silk wave displacement
    float w1 = sin(pos.x * 0.46 + uTime * 0.72 + pos.y * 0.28) * 0.62;
    float w2 = cos(pos.x * 0.84 - uTime * 0.54 + pos.y * 0.66) * 0.34;
    float w3 = sin((pos.x - pos.y) * 1.32 + uTime * 0.95) * 0.16;

    // Pointer-reactive gravity ripple across the 3D surface
    vec2 pointerWorld = vec2(uPointer.x * 6.5, uPointer.y * 3.2);
    float dist = length(pos.xy - pointerWorld);
    float ripple = sin(dist * 2.4 - uTime * 3.1) * exp(-dist * 0.52) * 0.36;

    float elev = w1 + w2 + w3 + ripple;
    pos.z += elev;
    vElevation = elev;

    // Analytic tangent-space normal approximation for smooth Fresnel & crest sheen
    float dx =
      0.46 * 0.62 * cos(position.x * 0.46 + uTime * 0.72 + position.y * 0.28) -
      0.84 * 0.34 * sin(position.x * 0.84 - uTime * 0.54 + position.y * 0.66) +
      1.32 * 0.16 * cos((position.x - position.y) * 1.32 + uTime * 0.95);
    float dy =
      0.28 * 0.62 * cos(position.x * 0.46 + uTime * 0.72 + position.y * 0.28) -
      0.66 * 0.34 * sin(position.x * 0.84 - uTime * 0.54 + position.y * 0.66) -
      1.32 * 0.16 * cos((position.x - position.y) * 1.32 + uTime * 0.95);

    vec3 localNormal = normalize(vec3(-dx, -dy, 1.0));
    vec4 worldPos = modelMatrix * vec4(pos, 1.0);
    vNormalWorld = normalize(mat3(modelMatrix) * localNormal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const RIBBON_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;
  uniform vec3 uHighlightColor;
  uniform vec3 uFogColor;
  uniform float uIsLight;

  varying vec2 vUv;
  varying float vElevation;
  varying vec3 vNormalWorld;
  varying vec3 vViewDir;

  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 V = normalize(vViewDir);

    float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.15);
    float crest = smoothstep(-0.75, 1.05, vElevation);

    // Subtle sculpted topographic / silk filament lines
    float contourPhase = abs(fract(vElevation * 3.4 - uTime * 0.12) - 0.5);
    float contourLine = 1.0 - smoothstep(0.0, 0.055, contourPhase);

    // Longitudinal silk weave strands
    float strandPhase = abs(fract(vUv.y * 26.0 + sin(vUv.x * 6.2831 + uTime * 0.4) * 0.45) - 0.5);
    float strand = (1.0 - smoothstep(0.0, 0.09, strandPhase)) * 0.32;

    vec3 ribbonTint = mix(uSecondaryColor, uPrimaryColor, crest);
    ribbonTint = mix(ribbonTint, uHighlightColor, clamp(fresnel * 0.72 + contourLine * 0.36, 0.0, 1.0));

    // Soft edge vignette so the 3D plane melts seamlessly into the hero canvas
    float edgeFadeX = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
    float edgeFadeY = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.74, vUv.y);
    float mask = edgeFadeX * edgeFadeY;

    float intensity = clamp(0.24 + crest * 0.38 + fresnel * 0.52 + contourLine * 0.28 + strand, 0.0, 1.0);
    vec3 finalCol = mix(uFogColor, ribbonTint, intensity);

    float baseOpacity = mix(0.68, 0.46, uIsLight);
    float alpha = mask * baseOpacity * clamp(0.32 + intensity * 0.76, 0.0, 1.0);

    gl_FragColor = vec4(finalCol, alpha);
  }
`;

/* -------------------------------------------------------------------------- */
/*  2. Spline-Style Iridescent Faceted Crystal & Metallic Torus Sculpture     */
/* -------------------------------------------------------------------------- */
const SCULPT_VERTEX_SHADER = /* glsl */ `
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

const SCULPT_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uCoreColor;
  uniform vec3 uPrimaryColor;
  uniform vec3 uHighlightColor;
  uniform float uIsLight;

  varying vec3 vNormalWorld;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 V = normalize(vViewDir);

    float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.3);
    float keyLight = 0.3 + 0.7 * clamp(dot(N, normalize(vec3(0.5, 0.8, 0.6))), 0.0, 1.0);
    float rimBack = pow(clamp(dot(N, normalize(vec3(-0.65, -0.3, 0.45))), 0.0, 1.0), 2.0);

    float sheen = smoothstep(
      0.74,
      0.995,
      sin(vLocalPos.y * 4.4 - uTime * 1.45 + vLocalPos.x * 3.1)
    ) * 0.52;

    vec3 col = mix(uCoreColor * keyLight, uPrimaryColor, clamp(fresnel * 0.85 + rimBack * 0.35, 0.0, 1.0));
    col += uHighlightColor * (sheen + fresnel * 0.34);

    float alpha = mix(0.82, 0.64, uIsLight) * clamp(0.72 + fresnel * 0.28, 0.0, 1.0);
    gl_FragColor = vec4(col, alpha);
  }
`;

/* -------------------------------------------------------------------------- */
/*  3. Atmospheric Theme Particles with 3D Cursor Repulsion                   */
/* -------------------------------------------------------------------------- */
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
      // Sovereign embers
      pos.y = mod(pos.y + t * (0.16 + aSeed * 0.18) + 3.6, 7.2) - 3.6;
      pos.x += sin(t * 0.52 + aSeed * 6.2831) * 0.24;
      pos.z += cos(t * 0.4 + aSeed * 6.2831) * 0.18;
    } else if (uDriftMode < 1.5) {
      // Winter crystalline snow
      pos.y = 3.6 - mod(t * (0.24 + aSeed * 0.2) + aSeed * 7.2, 7.2);
      pos.x += sin(t * 0.72 + aSeed * 12.56) * 0.34;
      pos.z += cos(t * 0.48 + aSeed * 9.42) * 0.2;
    } else if (uDriftMode < 2.5) {
      // Literary sunlit motes / petals
      pos.x = mod(pos.x + t * (0.18 + aSeed * 0.14) + 6.5, 13.0) - 6.5;
      pos.y = 3.6 - mod(t * (0.11 + aSeed * 0.11) + aSeed * 7.2, 7.2);
      pos.z += sin(t * 0.55 + aSeed * 6.2831) * 0.22;
    } else if (uDriftMode < 3.5) {
      // Murim jade / amber Qi spiral
      float angle = t * (0.17 + aSeed * 0.13) + aSeed * 6.2831;
      float rad = length(pos.xz);
      pos.x = cos(angle) * rad;
      pos.z = sin(angle) * rad;
      pos.y = mod(pos.y + t * 0.15 + 3.6, 7.2) - 3.6;
    } else {
      // Cyber aurora prism motes
      pos.y += sin(t * 0.62 + pos.x * 0.65 + aSeed * 6.2831) * 0.28;
      pos.x += cos(t * 0.38 + aSeed * 6.2831) * 0.18;
    }

    vec3 toParticle = pos - uPointerWorld;
    float dist = length(toParticle);
    float repel = smoothstep(2.3, 0.08, dist);
    pos += normalize(toParticle + vec3(0.0001)) * repel * 0.62;

    vTwinkle = 0.52 + 0.48 * sin(t * (1.45 + aSeed * 1.75) + aSeed * 18.84);

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = clamp((17.0 * aScale * uPixelRatio) / max(-mvPosition.z, 1.2), 2.0, 22.0);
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

    float radial = smoothstep(0.5, 0.04, d);
    float crossGlint =
      (1.0 - smoothstep(0.0, 0.075, abs(uv.x))) * (1.0 - smoothstep(0.0, 0.36, abs(uv.y))) +
      (1.0 - smoothstep(0.0, 0.075, abs(uv.y))) * (1.0 - smoothstep(0.0, 0.36, abs(uv.x)));

    float intensity = clamp(radial * 0.8 + crossGlint * 0.42, 0.0, 1.0) * vTwinkle;
    vec3 col = mix(uPrimaryColor, uSecondaryColor, fract(vSeed * 3.7));
    float alpha = intensity * mix(0.84, 0.56, uIsLight);

    gl_FragColor = vec4(col, alpha);
  }
`;

const SHARD_COUNT = 16;
const PARTICLE_COUNT = 240;

/**
 * MotionSites.ai × Awwwards × Three.js × Spline.design 3D Motion Stage
 *
 * Powers the restored `vnrscans.com` (`/`) Front-Door Hero background:
 *  - Full-bleed custom-GLSL undulating 3D silk/topographic wave ribbon across the entire stage.
 *  - Sculpted Spline-style iridescent torus-knot + faceted crystal core + dual counter-rotating
 *    orbital rings + 16 instanced floating prism shards positioned gracefully in the hero depth field.
 *  - 240 theme-adaptive starlight/snow/ember/qi particles with 3D pointer repulsion.
 *  - Native `@splinetool/viewer` `.splinecode` / embed support when configured in Admin.
 *  - Zero per-frame React state updates; pauses `requestAnimationFrame` offscreen or when paused.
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
        antialias: window.innerWidth >= 768,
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
    renderer.toneMappingExposure = 1.12;

    const scene = new THREE.Scene();
    const initialProf = profileRef.current;

    const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 48);
    camera.position.set(0, 0.25, 8.6);

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(res: T): T => {
      disposables.push(res);
      return res;
    };

    // Lights for metallic rings & floating prism shards
    const ambientLight = new THREE.AmbientLight(
      new THREE.Color(initialProf.ambientHex),
      initialProf.mode === "light" ? 1.3 : 0.88
    );
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(
      new THREE.Color(initialProf.ringPrimaryHex),
      initialProf.mode === "light" ? 1.75 : 2.35
    );
    keyLight.position.set(3.8, 4.6, 5.2);
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(
      new THREE.Color(initialProf.coreEmissiveHex),
      initialProf.mode === "light" ? 2.4 : 4.2,
      18,
      1.6
    );
    rimLight.position.set(1.2, 0.6, 3.2);
    scene.add(rimLight);

    // 1. Undulating 3D Silk / Topographic Wave Ribbon spanning the full hero stage
    const ribbonSegX = isMobileInit ? 76 : 124;
    const ribbonSegY = isMobileInit ? 44 : 68;
    const ribbonGeo = track(new THREE.PlaneGeometry(23, 12.5, ribbonSegX, ribbonSegY));
    const ribbonUniforms = {
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uPrimaryColor: { value: new THREE.Color(initialProf.coreEmissiveHex) },
      uSecondaryColor: { value: new THREE.Color(initialProf.ringSecondaryHex) },
      uHighlightColor: { value: new THREE.Color(initialProf.ringPrimaryHex) },
      uFogColor: { value: new THREE.Color(initialProf.fogHex) },
      uIsLight: { value: initialProf.mode === "light" ? 1.0 : 0.0 },
    };
    const ribbonMat = track(
      new THREE.ShaderMaterial({
        vertexShader: RIBBON_VERTEX_SHADER,
        fragmentShader: RIBBON_FRAGMENT_SHADER,
        uniforms: ribbonUniforms,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
    ribbonMesh.rotation.x = -1.04;
    ribbonMesh.rotation.z = -0.14;
    ribbonMesh.position.set(0.4, -1.35, -1.8);
    scene.add(ribbonMesh);

    // 2. Sculpted Spline/Awwwards Centerpiece Group (framed cleanly between copy & 4-cover mosaic)
    const sculptureGroup = new THREE.Group();
    scene.add(sculptureGroup);

    const sculptUniforms = {
      uTime: { value: 0 },
      uCoreColor: { value: new THREE.Color(initialProf.coreHex) },
      uPrimaryColor: { value: new THREE.Color(initialProf.coreEmissiveHex) },
      uHighlightColor: { value: new THREE.Color(initialProf.ringPrimaryHex) },
      uIsLight: { value: initialProf.mode === "light" ? 1.0 : 0.0 },
    };
    const sculptMat = track(
      new THREE.ShaderMaterial({
        vertexShader: SCULPT_VERTEX_SHADER,
        fragmentShader: SCULPT_FRAGMENT_SHADER,
        uniforms: sculptUniforms,
        transparent: true,
      })
    );

    // Smooth Spline-inspired TorusKnot ribbon sculpture + inner faceted crystal core
    const knotGeo = track(
      new THREE.TorusKnotGeometry(1.05, 0.24, isMobileInit ? 96 : 148, isMobileInit ? 16 : 24, 2, 3)
    );
    const knotMesh = new THREE.Mesh(knotGeo, sculptMat);
    sculptureGroup.add(knotMesh);

    const wireMat = track(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(initialProf.ringPrimaryHex),
        wireframe: true,
        transparent: true,
        opacity: initialProf.mode === "light" ? 0.16 : 0.22,
      })
    );
    const coreWireGeo = track(new THREE.IcosahedronGeometry(0.66, 1));
    const coreWireMesh = new THREE.Mesh(coreWireGeo, wireMat);
    sculptureGroup.add(coreWireMesh);

    // Counter-rotating orbital precision rings
    const outerRingMat = track(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(initialProf.ringPrimaryHex),
        emissive: new THREE.Color(initialProf.ringPrimaryHex),
        emissiveIntensity: initialProf.mode === "light" ? 0.22 : 0.42,
        metalness: 0.88,
        roughness: 0.2,
      })
    );
    const outerRingGeo = track(new THREE.TorusGeometry(2.12, 0.022, 16, 112));
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRing.rotation.set(1.08, 0.34, 0.2);
    sculptureGroup.add(outerRing);

    const innerRingMat = track(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(initialProf.ringSecondaryHex),
        emissive: new THREE.Color(initialProf.coreEmissiveHex),
        emissiveIntensity: initialProf.mode === "light" ? 0.18 : 0.36,
        metalness: 0.84,
        roughness: 0.24,
      })
    );
    const innerRingGeo = track(new THREE.TorusGeometry(1.64, 0.018, 14, 96));
    const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
    innerRing.rotation.set(-0.74, 0.62, -0.32);
    sculptureGroup.add(innerRing);

    // 16 Instanced Floating Glass/Metallic Prism Shards (1 draw call)
    const shardGeo = track(new THREE.OctahedronGeometry(0.16, 0));
    const shardMat = track(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(initialProf.folioSlabHex),
        emissive: new THREE.Color(initialProf.folioEdgeHex),
        emissiveIntensity: initialProf.mode === "light" ? 0.2 : 0.44,
        metalness: 0.78,
        roughness: 0.22,
      })
    );
    const shardInstanced = new THREE.InstancedMesh(shardGeo, shardMat, SHARD_COUNT);
    scene.add(shardInstanced);

    const shardSeeds = Array.from({ length: SHARD_COUNT }, (_, idx) => {
      const angle = (idx / SHARD_COUNT) * Math.PI * 2;
      const radius = 2.6 + (idx % 4) * 0.85;
      return {
        angle,
        radius,
        yBase: ((idx % 5) - 2) * 0.65,
        zOffset: -0.6 - (idx % 3) * 0.8,
        scale: 0.65 + (idx % 4) * 0.24,
        phase: idx * 0.85,
      };
    });

    // 3. 240 Custom-Shader Depth-of-Field Atmospheric Motes
    const particlePositions = new Float32Array(PARTICLE_COUNT * 3);
    const particleSeeds = new Float32Array(PARTICLE_COUNT);
    const particleScales = new Float32Array(PARTICLE_COUNT);

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const s1 = ((i * 73 + 19) % 997) / 997;
      const s2 = ((i * 151 + 43) % 991) / 991;
      const s3 = ((i * 271 + 89) % 983) / 983;
      particlePositions[i * 3] = (s1 - 0.5) * 14.0;
      particlePositions[i * 3 + 1] = (s2 - 0.5) * 7.2;
      particlePositions[i * 3 + 2] = (s3 - 0.5) * 6.5 - 0.8;
      particleSeeds[i] = s1;
      particleScales[i] = 0.58 + s2 * 0.95;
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
        vertexShader: PARTICLE_VERTEX_SHADER,
        fragmentShader: PARTICLE_FRAGMENT_SHADER,
        uniforms: particleUniforms,
        transparent: true,
        depthWrite: false,
        blending: initialProf.mode === "light" ? THREE.NormalBlending : THREE.AdditiveBlending,
      })
    );
    const particlePoints = new THREE.Points(particleGeo, particleMat);
    scene.add(particlePoints);

    // Responsive Layout Framing: places the sculpture visibly in the center-right negative space
    let viewportAspect = 1.6;
    const syncViewportLayout = () => {
      if (!renderer || !container) return;
      const rect = container.getBoundingClientRect();
      const width = Math.max(1, Math.floor(rect.width));
      const height = Math.max(1, Math.floor(rect.height));
      viewportAspect = width / height;

      camera.aspect = viewportAspect;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);

      const dpr = Math.min(window.devicePixelRatio || 1, width < 768 ? 1.5 : 2.0);
      renderer.setPixelRatio(dpr);
      particleUniforms.uPixelRatio.value = dpr;

      if (width < 768) {
        sculptureGroup.position.set(0.0, 1.05, -0.8);
        sculptureGroup.scale.setScalar(0.76);
        ribbonMesh.position.set(0.0, -1.15, -1.6);
      } else if (width < 1024) {
        sculptureGroup.position.set(0.95, 0.35, -0.5);
        sculptureGroup.scale.setScalar(0.88);
        ribbonMesh.position.set(0.25, -1.25, -1.7);
      } else {
        // Desktop: gleams clearly in the center-right atrium between headline & 4-cover mosaic
        sculptureGroup.position.set(0.85, 0.32, -0.35);
        sculptureGroup.scale.setScalar(0.98);
        ribbonMesh.position.set(0.4, -1.35, -1.8);
      }
    };

    syncViewportLayout();
    const resizeObserver = new ResizeObserver(() => {
      syncViewportLayout();
      if (!playingRef.current) renderSingleFrame(performance.now());
    });
    resizeObserver.observe(container);

    // Pointer-reactive parallax & 3D wave ripple (zero React state updates)
    const pointerTarget = { x: 0, y: 0, active: false };
    const pointerSmooth = { x: 0, y: 0 };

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

    window.addEventListener("pointermove", handlePointerMove, { passive: true });

    // Scratch colors for zero-GC theme morphing across all 19 themes
    const targetCore = new THREE.Color();
    const targetEmissive = new THREE.Color();
    const targetRingPrimary = new THREE.Color();
    const targetRingSecondary = new THREE.Color();
    const targetFolioSlab = new THREE.Color();
    const targetFolioEdge = new THREE.Color();
    const targetParticleA = new THREE.Color();
    const targetParticleB = new THREE.Color();
    const targetAmbient = new THREE.Color();
    const targetFog = new THREE.Color();
    const dummy = new THREE.Object3D();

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
      targetFolioSlab.set(prof.folioSlabHex);
      targetFolioEdge.set(prof.folioEdgeHex);
      targetParticleA.set(prof.particleHex);
      targetParticleB.set(prof.particleSecondaryHex);
      targetAmbient.set(prof.ambientHex);
      targetFog.set(prof.fogHex);

      ribbonUniforms.uPrimaryColor.value.lerp(targetEmissive, colorLerp);
      ribbonUniforms.uSecondaryColor.value.lerp(targetRingSecondary, colorLerp);
      ribbonUniforms.uHighlightColor.value.lerp(targetRingPrimary, colorLerp);
      ribbonUniforms.uFogColor.value.lerp(targetFog, colorLerp);

      sculptUniforms.uCoreColor.value.lerp(targetCore, colorLerp);
      sculptUniforms.uPrimaryColor.value.lerp(targetEmissive, colorLerp);
      sculptUniforms.uHighlightColor.value.lerp(targetRingPrimary, colorLerp);

      wireMat.color.lerp(targetRingPrimary, colorLerp);
      outerRingMat.color.lerp(targetRingPrimary, colorLerp);
      outerRingMat.emissive.lerp(targetRingPrimary, colorLerp);
      innerRingMat.color.lerp(targetRingSecondary, colorLerp);
      innerRingMat.emissive.lerp(targetEmissive, colorLerp);
      shardMat.color.lerp(targetFolioSlab, colorLerp);
      shardMat.emissive.lerp(targetFolioEdge, colorLerp);

      particleUniforms.uPrimaryColor.value.lerp(targetParticleA, colorLerp);
      particleUniforms.uSecondaryColor.value.lerp(targetParticleB, colorLerp);
      particleUniforms.uDriftMode.value = DRIFT_MODE_TO_INT[prof.driftMode];

      ambientLight.color.lerp(targetAmbient, colorLerp);
      keyLight.color.lerp(targetRingPrimary, colorLerp);
      rimLight.color.lerp(targetEmissive, colorLerp);

      const targetIsLight = prof.mode === "light" ? 1.0 : 0.0;
      const nextLightVal =
        ribbonUniforms.uIsLight.value + (targetIsLight - ribbonUniforms.uIsLight.value) * colorLerp;
      ribbonUniforms.uIsLight.value = nextLightVal;
      sculptUniforms.uIsLight.value = nextLightVal;
      particleUniforms.uIsLight.value = nextLightVal;

      if (currentBlendingMode !== prof.mode) {
        currentBlendingMode = prof.mode;
        particleMat.blending =
          prof.mode === "light" ? THREE.NormalBlending : THREE.AdditiveBlending;
        particleMat.needsUpdate = true;
      }

      // Smooth damped pointer inertia
      const pLerp = Math.min(1, dt * 4.0);
      const goalX = pointerTarget.active ? pointerTarget.x : 0;
      const goalY = pointerTarget.active ? pointerTarget.y : 0;
      pointerSmooth.x += (goalX - pointerSmooth.x) * pLerp;
      pointerSmooth.y += (goalY - pointerSmooth.y) * pLerp;

      camera.position.x = pointerSmooth.x * 0.42;
      camera.position.y = 0.25 + pointerSmooth.y * 0.26;
      camera.lookAt(0.25, 0.0, -0.8);

      ribbonUniforms.uTime.value = elapsedSec;
      ribbonUniforms.uPointer.value.set(pointerSmooth.x, pointerSmooth.y);
      sculptUniforms.uTime.value = elapsedSec;
      particleUniforms.uTime.value = elapsedSec;

      if (pointerTarget.active) {
        particleUniforms.uPointerWorld.value.set(
          pointerSmooth.x * 5.2,
          pointerSmooth.y * 3.0,
          0.4
        );
      } else {
        particleUniforms.uPointerWorld.value.set(99, 99, 99);
      }

      // Sculpted TorusKnot + Crystal Core + Gyroscope Rings motion
      const speed = prof.ringSpeed;
      knotMesh.rotation.y = elapsedSec * 0.28 * speed + pointerSmooth.x * 0.35;
      knotMesh.rotation.x = Math.sin(elapsedSec * 0.42) * 0.22 - pointerSmooth.y * 0.25;
      coreWireMesh.rotation.y = -elapsedSec * 0.44 * speed;
      coreWireMesh.rotation.z = elapsedSec * 0.24 * speed;

      outerRing.rotation.z = elapsedSec * 0.22 * speed;
      outerRing.rotation.y = 0.34 + Math.sin(elapsedSec * 0.3) * 0.14;
      innerRing.rotation.z = -elapsedSec * 0.31 * speed;
      innerRing.rotation.x = -0.74 + Math.cos(elapsedSec * 0.36) * 0.15;

      // Floating prism shards orbiting through the atrium
      for (let i = 0; i < SHARD_COUNT; i++) {
        const seed = shardSeeds[i];
        const a = seed.angle + elapsedSec * 0.11 * speed;
        const x = Math.cos(a) * seed.radius + 0.6;
        const z = Math.sin(a) * (seed.radius * 0.55) + seed.zOffset;
        const y = seed.yBase + Math.sin(elapsedSec * 0.7 + seed.phase) * 0.24;
        dummy.position.set(x, y, z);
        dummy.rotation.set(
          elapsedSec * 0.45 + seed.phase,
          elapsedSec * 0.35 + seed.phase,
          seed.phase * 0.5
        );
        dummy.scale.setScalar(seed.scale);
        dummy.updateMatrix();
        shardInstanced.setMatrixAt(i, dummy.matrix);
      }
      shardInstanced.instanceMatrix.needsUpdate = true;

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

    // Render crisp initial 3D frame immediately, then loop while playing === true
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

  // Repaint static frame immediately when theme changes while paused
  const triggerStaticFrameRef = useRef(0);
  useEffect(() => {
    triggerStaticFrameRef.current += 1;
  }, [profile.themeId]);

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

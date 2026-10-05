"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useMemo } from "react";
import * as THREE from "three";
import { chapterIds, type ChapterId } from "@/content/chapters";
import { store } from "@/lib/store";
import { mulberry32 } from "@/lib/noise";

/** Two soft glows per chapter: one behind the model, one opposite. */
const PALETTE: Record<ChapterId, { a: string; b: string; side: number }> = {
  hero: { a: "#0b4a47", b: "#101a45", side: 1 },
  genome: { a: "#0a4a44", b: "#0f1640", side: 1 },
  cell: { a: "#2a1a6e", b: "#08263a", side: -1 },
  virus: { a: "#4a1612", b: "#0b1c33", side: 1 },
  blood: { a: "#5a0a18", b: "#2a0510", side: 0 },
  heart: { a: "#4c0b1a", b: "#141032", side: -1 },
  brain: { a: "#0d2f66", b: "#2a0f4a", side: 1 },
  cta: { a: "#0a3f3d", b: "#15103f", side: 0 },
};

const tmpA = new THREE.Color();
const tmpB = new THREE.Color();

export function Backdrop() {
  const size = useThree((s) => s.size);
  const colors = useMemo(
    () =>
      Object.fromEntries(chapterIds.map((id) => [id, { a: new THREE.Color(PALETTE[id].a), b: new THREE.Color(PALETTE[id].b) }])) as Record<
        ChapterId,
        { a: THREE.Color; b: THREE.Color }
      >,
    [],
  );

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uA: { value: new THREE.Color() },
          uB: { value: new THREE.Color() },
          uTime: { value: 0 },
          uAspect: { value: 1 },
          uSide: { value: 1 },
          uPointer: { value: new THREE.Vector2() },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() { vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uA; uniform vec3 uB; uniform float uTime; uniform float uAspect; uniform float uSide; uniform vec2 uPointer;
          varying vec2 vUv;
          float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
          void main() {
            vec2 p = vUv - 0.5;
            p.x *= uAspect;
            vec2 g1 = vec2(uSide * 0.24 * uAspect, 0.02) + uPointer * 0.03 + vec2(sin(uTime * 0.07), cos(uTime * 0.05)) * 0.04;
            vec2 g2 = vec2(-uSide * 0.42 * uAspect, -0.42);
            float d1 = length((p - g1) * vec2(1.0, 1.25));
            float d2 = length(p - g2);
            vec3 col = vec3(0.004, 0.008, 0.014);
            col += uA * exp(-d1 * d1 * 4.0) * 1.1;
            col += uB * exp(-d2 * d2 * 2.2) * 0.8;
            col *= 1.0 - 0.4 * length(p);
            col += (hash(vUv * 1024.0 + fract(uTime)) - 0.5) * 0.004;
            gl_FragColor = vec4(col, 1.0);
          }
        `,
        depthWrite: false,
        depthTest: false,
      }),
    [],
  );

  useFrame((state) => {
    const u = material.uniforms;
    u.uTime.value = state.clock.elapsedTime;
    u.uAspect.value = size.width / Math.max(1, size.height);
    (u.uPointer.value as THREE.Vector2).set(store.pointer.x, store.pointer.y);
    tmpA.setRGB(0, 0, 0);
    tmpB.setRGB(0, 0, 0);
    let total = 0;
    let side = 0;
    for (const id of chapterIds) {
      const c = store.chapters[id];
      const w = Math.pow(c.enter * (1 - c.exit), 2);
      if (w < 1e-4) continue;
      total += w;
      tmpA.r += colors[id].a.r * w; tmpA.g += colors[id].a.g * w; tmpA.b += colors[id].a.b * w;
      tmpB.r += colors[id].b.r * w; tmpB.g += colors[id].b.g * w; tmpB.b += colors[id].b.b * w;
      side += PALETTE[id].side * w;
    }
    if (total > 0) {
      tmpA.multiplyScalar(1 / total);
      tmpB.multiplyScalar(1 / total);
      side /= total;
    }
    (u.uA.value as THREE.Color).lerp(tmpA, 0.08);
    (u.uB.value as THREE.Color).lerp(tmpB, 0.08);
    u.uSide.value += (side - u.uSide.value) * 0.08;
  });

  return (
    <mesh frustumCulled={false} renderOrder={-1000} material={material}>
      <planeGeometry args={[2, 2]} />
    </mesh>
  );
}

/** Drifting particulate that parallaxes with scroll, giving the void depth. */
export function Dust({ count = 1100 }: { count?: number }) {
  const dpr = useThree((s) => s.viewport.dpr);
  const { geometry, material } = useMemo(() => {
    const rand = mulberry32(21);
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    const size = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (rand() - 0.5) * 30;
      pos[i * 3 + 1] = (rand() - 0.5) * 18;
      pos[i * 3 + 2] = -16 + rand() * 22;
      seed[i] = rand();
      size[i] = 0.4 + Math.pow(rand(), 3) * 2.6;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
    const m = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uScroll: { value: 0 }, uDpr: { value: 1 }, uColor: { value: new THREE.Color("#9ff5ea") } },
      vertexShader: /* glsl */ `
        attribute float aSeed; attribute float aSize;
        uniform float uTime; uniform float uScroll; uniform float uDpr;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          float speed = 0.35 + aSeed * 0.9;
          p.y = mod(p.y + uScroll * speed + uTime * 0.04 * speed + 9.0, 18.0) - 9.0;
          p.x += sin(uTime * 0.15 + aSeed * 40.0) * 0.35;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aSize * uDpr * (34.0 / -mv.z);
          float twinkle = 0.55 + 0.45 * sin(uTime * (0.6 + aSeed * 1.4) + aSeed * 50.0);
          vAlpha = twinkle * smoothstep(-24.0, -5.0, mv.z) * smoothstep(-1.0, -4.0, mv.z);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor; varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.0, d);
          gl_FragColor = vec4(uColor * (0.6 + 1.6 * a * a), a * a * vAlpha * 0.55);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    return { geometry: g, material: m };
  }, [count]);

  useFrame((state) => {
    material.uniforms.uTime.value = state.clock.elapsedTime;
    material.uniforms.uScroll.value = store.scrollY / Math.max(1, store.vh) * 0.9;
    material.uniforms.uDpr.value = dpr;
  });

  return <points geometry={geometry} material={material} frustumCulled={false} renderOrder={5} />;
}

"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { mulberry32 } from "@/lib/noise";
import { easeOut, partProgress, presence, smoothstep, store } from "@/lib/store";
import { Hotspot, useLayout, useNear } from "./common";
import { damp, patchMaterial, syncMaterials } from "./patch";

const ACCENT = "#6fb2ff";
export const LOBE_COLORS = ["#4f9dff", "#a66bff", "#2fe0c0", "#ffb547", "#ff5c93", "#ffe066"];
const S = 0.9;

/** Per-part orientation so each region turns toward the viewer. [yaw, pitch] */
const POSES: [number, number][] = [
  [-0.55, 0.05],
  [-0.05, 0.42],
  [-0.2, -0.12],
  [0.85, 0.08],
  [0.95, -0.32],
  [0.55, -0.42],
];

export function Brain({ geometry }: { geometry: THREE.BufferGeometry }) {
  const layout = useLayout();
  const outer = useRef<THREE.Group>(null);
  const pose = useRef({ yaw: -0.9, pitch: 0.1 });
  const weights = useRef([0, 0, 0, 0, 0, 0]);

  const data = useMemo(() => {
    const rand = mulberry32(88);
    const material = patchMaterial(
      new THREE.MeshPhysicalMaterial({
        color: "#e9bcc2",
        roughness: 0.52,
        clearcoat: 0.35,
        clearcoatRoughness: 0.4,
        sheen: 1,
        sheenColor: new THREE.Color("#ffd3de"),
        sheenRoughness: 0.55,
      }),
      {
        dissolve: { edge: ACCENT, scale: 2.4 },
        ao: 1.15,
        regions: LOBE_COLORS,
        pulse: "#7fd0ff",
        fresnel: { color: ACCENT, power: 3.5, intensity: 0.22 },
      },
    );

    // —— Connectome: arcs between random surface points with comets of light running along them ——
    const pos = geometry.getAttribute("position") as THREE.BufferAttribute;
    const nrm = geometry.getAttribute("normal") as THREE.BufferAttribute;
    const lobe = geometry.getAttribute("aLobe") as THREE.BufferAttribute;
    const cortex: number[] = [];
    for (let i = 0; i < pos.count; i += 7) if (lobe.getX(i) < 3.5) cortex.push(i);

    const ARCS = 70;
    const STEPS = 40;
    const linePos = new Float32Array(ARCS * STEPS * 2 * 3);
    const lineT = new Float32Array(ARCS * STEPS * 2);
    const lineSeed = new Float32Array(ARCS * STEPS * 2);
    const a = new THREE.Vector3(), b = new THREE.Vector3(), na = new THREE.Vector3(), nb = new THREE.Vector3();
    const mid = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Vector3();
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    let o = 0;
    for (let k = 0; k < ARCS; k++) {
      const ia = cortex[Math.floor(rand() * cortex.length)];
      let ib = ia;
      for (let tries = 0; tries < 20; tries++) {
        ib = cortex[Math.floor(rand() * cortex.length)];
        a.fromBufferAttribute(pos, ia);
        b.fromBufferAttribute(pos, ib);
        const d = a.distanceTo(b);
        if (d > 0.35 && d < 1.0) break;
      }
      a.fromBufferAttribute(pos, ia);
      b.fromBufferAttribute(pos, ib);
      na.fromBufferAttribute(nrm, ia);
      nb.fromBufferAttribute(nrm, ib);
      mid.addVectors(a, b).multiplyScalar(0.5).add(na.add(nb).normalize().multiplyScalar(a.distanceTo(b) * 0.45));
      a.addScaledVector(na.normalize(), 0.01);
      const seed = rand();
      for (let s = 0; s < STEPS; s++) {
        curve.getPoint(s / STEPS, p);
        curve.getPoint((s + 1) / STEPS, q);
        linePos.set([p.x, p.y, p.z, q.x, q.y, q.z], o * 3);
        lineT[o] = s / STEPS;
        lineT[o + 1] = (s + 1) / STEPS;
        lineSeed[o] = lineSeed[o + 1] = seed;
        o += 2;
      }
    }
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute("position", new THREE.BufferAttribute(linePos, 3));
    lineGeo.setAttribute("aT", new THREE.BufferAttribute(lineT, 1));
    lineGeo.setAttribute("aSeed", new THREE.BufferAttribute(lineSeed, 1));
    const lineMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uVis: { value: 0 }, uColor: { value: new THREE.Color(ACCENT) } },
      vertexShader: /* glsl */ `
        attribute float aT; attribute float aSeed;
        varying float vT; varying float vSeed;
        void main() { vT = aT; vSeed = aSeed; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform float uVis; uniform vec3 uColor;
        varying float vT; varying float vSeed;
        void main() {
          float head = fract(uTime * (0.22 + vSeed * 0.3) + vSeed * 7.0);
          float d = head - vT;
          float comet = smoothstep(0.28, 0.0, d) * step(0.0, d);
          float base = 0.06;
          float a = (base + comet * 1.4) * uVis;
          gl_FragColor = vec4(uColor * (1.0 + comet * 5.0) * a, a);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });

    // —— Synapse sparks on the surface ——
    const SPARKS = 380;
    const sparkPos = new Float32Array(SPARKS * 3);
    const sparkSeed = new Float32Array(SPARKS);
    for (let i = 0; i < SPARKS; i++) {
      const vi = Math.floor(rand() * pos.count);
      p.fromBufferAttribute(pos, vi).addScaledVector(na.fromBufferAttribute(nrm, vi), 0.012);
      sparkPos.set([p.x, p.y, p.z], i * 3);
      sparkSeed[i] = rand();
    }
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute("position", new THREE.BufferAttribute(sparkPos, 3));
    sparkGeo.setAttribute("aSeed", new THREE.BufferAttribute(sparkSeed, 1));
    const sparkMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uVis: { value: 0 }, uScale: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute float aSeed; uniform float uTime; uniform float uScale; varying float vA;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float flicker = pow(max(0.0, sin(uTime * (1.5 + aSeed * 3.0) + aSeed * 60.0)), 18.0);
          vA = flicker;
          gl_PointSize = (4.0 + 16.0 * flicker) * uScale * (10.0 / -mv.z);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uVis; varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.0, d);
          gl_FragColor = vec4(vec3(0.6, 0.85, 1.0) * 6.0 * a * a * vA * uVis, a * vA * uVis);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });

    return { material, lineGeo, lineMat, sparkGeo, sparkMat };
  }, [geometry]);

  const near = useNear(() => store.chapters.brain.enter > 0.2 && store.chapters.brain.exit < 1);

  useFrame((state, dt) => {
    const g = outer.current;
    if (!g) return;
    const vis = presence("brain");
    g.visible = vis > 0.002;
    if (!g.visible) return;
    const t = state.clock.elapsedTime;
    syncMaterials([data.material], vis, t);
    data.lineMat.uniforms.uTime.value = t;
    data.lineMat.uniforms.uVis.value = vis * vis;
    data.sparkMat.uniforms.uTime.value = t;
    data.sparkMat.uniforms.uVis.value = vis;
    data.sparkMat.uniforms.uScale.value = state.viewport.dpr;

    const c = store.chapters.brain;
    const { index, t: pt } = partProgress("brain", 6);
    const { sideX, fit, liftY, mobile } = layout;

    const target = index < 0 ? [-0.9, 0.1] : POSES[index];
    pose.current.yaw = damp(pose.current.yaw, target[0], 2.2, dt);
    pose.current.pitch = damp(pose.current.pitch, target[1], 2.2, dt);

    g.position.set(sideX, liftY + (1 - easeOut(c.enter)) * -2.8 + c.exit * 2.8 + Math.sin(t * 0.5) * 0.04, 0);
    g.rotation.set(pose.current.pitch, pose.current.yaw + (1 - c.enter) * 1.4, 0.04);
    g.scale.setScalar(fit * (mobile ? 2.1 : 2.55) * (0.8 + 0.2 * easeOut(c.enter)));

    const w = weights.current;
    for (let i = 0; i < 6; i++) w[i] = damp(w[i], index === i ? 1 : 0, 3.5, dt);
    data.material.userData.u.uRegionW.value = w;
    data.material.userData.u.uPulse.value = 0.45 + 0.35 * smoothstep(0.0, 1.0, pt);
  });

  const part = (i: number) => () => {
    const c = store.chapters.brain;
    return c.enter > 0.9 && c.exit < 0.15 && partProgress("brain", 6).index === i;
  };

  return (
    <group ref={outer} visible={false}>
      <mesh geometry={geometry} material={data.material} />
      <lineSegments geometry={data.lineGeo} material={data.lineMat} frustumCulled={false} />
      <points geometry={data.sparkGeo} material={data.sparkMat} frustumCulled={false} />
      {near && (
        <>
          <Hotspot position={[0.62 * S, 0.3 * S, 0.3 * S]} name="Frontal lobe" tag="Executive function" side="left" color={LOBE_COLORS[0]} active={part(0)} />
          <Hotspot position={[-0.12 * S, 0.62 * S, 0.22 * S]} name="Parietal lobe" tag="Sensory integration" side="left" color={LOBE_COLORS[1]} active={part(1)} />
          <Hotspot position={[0.2 * S, -0.26 * S, 0.62 * S]} name="Temporal lobe" tag="Language + memory" side="left" color={LOBE_COLORS[2]} active={part(2)} />
          <Hotspot position={[-0.84 * S, 0.1 * S, 0.24 * S]} name="Occipital lobe" tag="Vision" side="left" color={LOBE_COLORS[3]} active={part(3)} />
          <Hotspot position={[-0.56 * S, -0.44 * S, 0.44 * S]} name="Cerebellum" tag="Balance + coordination" side="left" color={LOBE_COLORS[4]} active={part(4)} />
          <Hotspot position={[-0.24 * S, -0.72 * S, 0.12 * S]} name="Brainstem" tag="Autonomic control" side="left" color={LOBE_COLORS[5]} active={part(5)} />
        </>
      )}
    </group>
  );
}

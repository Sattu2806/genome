"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { createNoise3D, mulberry32 } from "@/lib/noise";
import { partProgress, presence, smoothstep, store } from "@/lib/store";
import { CAMERA_Z, Hotspot, useNear } from "./common";
import { damp, patchMaterial, SNOISE_GLSL, syncMaterials } from "./patch";

const RADIUS = 2.4;
const SAMPLES = 1024;
const WINDOW = 0.26;
const ACCENT = "#ff3f63";
const FOG = new THREE.Color("#16030b");

/** Evans–Fung biconcave disc: thick rim, dimpled centre. */
function redCellGeometry() {
  const pts: THREE.Vector2[] = [];
  const N = 28;
  const thickness = (r: number) => {
    const rr = r * r;
    return 0.5 * Math.sqrt(Math.max(0, 1 - rr)) * (0.207 + 2.003 * rr - 1.123 * rr * rr);
  };
  for (let i = 0; i <= N; i++) {
    const r = Math.sin((i / N) * (Math.PI / 2));
    pts.push(new THREE.Vector2(r, thickness(r)));
  }
  for (let i = N - 1; i >= 0; i--) {
    const r = Math.sin((i / N) * (Math.PI / 2));
    pts.push(new THREE.Vector2(r, -thickness(r)));
  }
  pts[0].x = 0.0001;
  pts[pts.length - 1].x = 0.0001;
  const g = new THREE.LatheGeometry(pts, 40);
  g.deleteAttribute("uv");
  const merged = mergeVertices(g, 1e-4);
  merged.computeVertexNormals();
  return merged.scale(0.3, 0.3, 0.3);
}

type Flow = {
  offset: number;
  angle: number;
  radial: number;
  speed: number;
  axis: THREE.Vector3;
  spin: number;
  base: THREE.Quaternion;
};

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpQ2 = new THREE.Quaternion();
const tmpV = new THREE.Vector3();
const tmpS = new THREE.Vector3();
const frameX = new THREE.Vector3();
const frameY = new THREE.Vector3();
const frameZ = new THREE.Vector3();

export function Bloodstream() {
  const group = useRef<THREE.Group>(null);
  const hero = useRef<THREE.Group>(null);
  const rbc = useRef<THREE.InstancedMesh>(null);
  const carriers = useRef<THREE.InstancedMesh>(null);
  const shells = useRef<THREE.InstancedMesh>(null);
  const platelets = useRef<THREE.InstancedMesh>(null);
  const wbc = useRef<THREE.Mesh>(null);
  const heroCarrier = useRef<THREE.Group>(null);
  const carrierGlow = useRef(0.4);
  const scene = useThree((s) => s.scene);
  const small = useThree((s) => s.size.width < 820);

  const data = useMemo(() => {
    const rand = mulberry32(77);
    const noise = createNoise3D(19);

    const ctrl: THREE.Vector3[] = [];
    for (let i = 0; i < 18; i++) ctrl.push(new THREE.Vector3(Math.sin(i * 0.62) * 2.4, Math.cos(i * 0.47) * 1.6, -i * 7));
    const curve = new THREE.CatmullRomCurve3(ctrl, false, "catmullrom", 0.5);
    const frames = curve.computeFrenetFrames(SAMPLES, false);
    const points = curve.getSpacedPoints(SAMPLES);
    const length = curve.getLength();

    const tube = new THREE.TubeGeometry(curve, 700, RADIUS, 48, false);
    const vesselMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        uTime: { value: 0 },
        uVis: { value: 0 },
        uLength: { value: length },
        uFog: { value: FOG },
        uCam: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv; varying vec3 vObj; varying vec3 vViewPos; varying vec3 vNormalV;
        void main() {
          vUv = uv; vObj = position;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = mv.xyz; vNormalV = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform float uVis; uniform float uLength; uniform vec3 uFog; uniform float uCam;
        varying vec2 vUv; varying vec3 vObj; varying vec3 vViewPos; varying vec3 vNormalV;
        ${SNOISE_GLSL}
        vec2 hash2(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
        // Worley F1/F2: elongated endothelial cells aligned with the flow.
        vec3 worley(vec2 p) {
          vec2 n = floor(p); vec2 f = fract(p);
          float f1 = 8.0, f2 = 8.0; vec2 id = vec2(0.0);
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
            vec2 g = vec2(float(i), float(j));
            vec2 o = hash2(n + g);
            o = 0.5 + 0.42 * sin(uTime * 0.2 + 6.2831 * o);
            float d = length(g + o - f);
            if (d < f1) { f2 = f1; f1 = d; id = n + g; } else if (d < f2) { f2 = d; }
          }
          return vec3(f1, f2, hash2(id).x);
        }
        void main() {
          float dn = snoise(vObj * 0.35) * 0.45 + 0.5;
          float threshold = uVis * 1.2 - 0.1;
          if (dn > threshold) discard;
          float edge = 1.0 - smoothstep(0.0, 0.05, threshold - dn);

          vec2 cellUv = vec2(vUv.x * uLength * 1.1, vUv.y * 11.0);
          vec3 w = worley(cellUv * vec2(0.55, 1.0));
          float border = 1.0 - smoothstep(0.0, 0.09, w.y - w.x);
          float nucleus = 1.0 - smoothstep(0.0, 0.16, w.x);
          float veins = 1.0 - smoothstep(0.0, 0.05, abs(snoise(vec3(vUv.x * uLength * 0.08, vUv.y * 5.0, 1.3))));

          vec3 deep = vec3(0.16, 0.008, 0.02);
          vec3 flesh = vec3(0.62, 0.05, 0.09);
          vec3 col = mix(deep, flesh, 0.55 + 0.35 * w.z);
          col = mix(col, vec3(0.06, 0.0, 0.01), border * 0.75);
          col += vec3(0.9, 0.22, 0.3) * nucleus * 0.22;
          col = mix(col, vec3(0.12, 0.02, 0.12), veins * 0.5);

          vec3 v = normalize(-vViewPos);
          float facing = abs(dot(normalize(vNormalV), v));
          float rim = pow(1.0 - facing, 2.2);
          float pulse = 0.5 + 0.5 * sin(vUv.x * uLength * 0.9 - uTime * 5.0);
          col *= 0.55 + 0.9 * rim + 0.18 * pulse;
          col += vec3(1.0, 0.35, 0.42) * pow(rim, 5.0) * 0.5;

          float dist = length(vViewPos);
          col = mix(uFog, col, exp(-dist * 0.075));
          col += vec3(1.0, 0.25, 0.4) * edge * 5.0;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    const rbcMat = patchMaterial(
      new THREE.MeshPhysicalMaterial({
        color: "#b8132c",
        roughness: 0.36,
        clearcoat: 0.45,
        clearcoatRoughness: 0.35,
        sheen: 1,
        sheenColor: new THREE.Color("#ff6f82"),
        sheenRoughness: 0.4,
        emissive: new THREE.Color("#2a0006"),
      }),
      { dissolve: { edge: ACCENT, scale: 0.9 }, fresnel: { color: "#ff4d68", power: 2, intensity: 0.4 } },
    );

    const wbcGeo = (() => {
      let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(0.62, 14);
      g.deleteAttribute("normal");
      g.deleteAttribute("uv");
      g = mergeVertices(g);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        tmpV.fromBufferAttribute(p, i).normalize();
        const d = 1 + 0.08 * noise(tmpV.x * 4, tmpV.y * 4, tmpV.z * 4) + 0.05 * Math.max(0, noise(tmpV.x * 11, tmpV.y * 11, tmpV.z * 11));
        p.setXYZ(i, tmpV.x * 0.62 * d, tmpV.y * 0.62 * d, tmpV.z * 0.62 * d);
      }
      g.computeVertexNormals();
      return g;
    })();
    const wbcMat = patchMaterial(
      new THREE.MeshPhysicalMaterial({ color: "#eee6ff", roughness: 0.65, sheen: 1, sheenColor: new THREE.Color("#ffffff"), clearcoat: 0.3 }),
      { dissolve: { edge: "#c9b8ff", scale: 2.5 }, fresnel: { color: "#c8b8ff", power: 2, intensity: 0.7 }, wobble: { amp: 0.035, freq: 2.4, speed: 0.8 } },
    );

    const carrierMat = new THREE.MeshBasicMaterial({ color: new THREE.Color("#22e6ff").multiplyScalar(2.2), transparent: true });
    const shellMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color("#4ff3ff").multiplyScalar(1.4),
      wireframe: true,
      transparent: true,
      opacity: 0.7,
      toneMapped: false,
      depthWrite: false,
    });
    const plateletMat = patchMaterial(new THREE.MeshPhysicalMaterial({ color: "#ffd6a0", roughness: 0.5, sheen: 0.6, sheenColor: new THREE.Color("#fff0d0") }), {
      dissolve: { edge: ACCENT },
    });

    const makeFlow = (n: number, radialMax: number, speed: [number, number]): Flow[] =>
      Array.from({ length: n }, () => ({
        offset: rand(),
        angle: rand() * Math.PI * 2,
        radial: Math.sqrt(rand()) * radialMax,
        speed: speed[0] + rand() * (speed[1] - speed[0]),
        axis: new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(),
        spin: (rand() - 0.5) * 1.6,
        base: new THREE.Quaternion().setFromEuler(new THREE.Euler(rand() * 6, rand() * 6, rand() * 6)),
      }));

    return {
      curve,
      frames,
      points,
      length,
      tube,
      vesselMat,
      rbcGeo: redCellGeometry(),
      rbcMat,
      wbcGeo,
      wbcMat,
      carrierMat,
      shellMat,
      plateletMat,
      rbcFlow: makeFlow(small ? 220 : 420, RADIUS - 0.45, [0.55, 1.1]),
      carrierFlow: makeFlow(44, 1.2, [1.3, 2.1]),
      plateletFlow: makeFlow(90, RADIUS - 0.3, [0.6, 1.0]),
      materials: [rbcMat, wbcMat, plateletMat],
    };
  }, [small]);

  /** Position + frame of the vessel centreline at u (0..1). */
  const sampleFrame = (u: number, pos: THREE.Vector3, n: THREE.Vector3, b: THREE.Vector3, tan: THREE.Vector3) => {
    const f = Math.min(SAMPLES - 1, Math.max(0, u * SAMPLES));
    const i = Math.floor(f);
    const k = f - i;
    pos.copy(data.points[i]).lerp(data.points[i + 1], k);
    n.copy(data.frames.normals[i]).lerp(data.frames.normals[i + 1], k).normalize();
    b.copy(data.frames.binormals[i]).lerp(data.frames.binormals[i + 1], k).normalize();
    tan.copy(data.frames.tangents[i]).lerp(data.frames.tangents[i + 1], k).normalize();
  };

  const near = useNear(() => store.chapters.blood.enter > 0.15 && store.chapters.blood.exit < 1);
  const P = useMemo(() => new THREE.Vector3(), []);
  const N = useMemo(() => new THREE.Vector3(), []);
  const B = useMemo(() => new THREE.Vector3(), []);
  const T = useMemo(() => new THREE.Vector3(), []);

  useFrame((state, dt) => {
    const g = group.current;
    if (!g) return;
    const vis = presence("blood");
    const fog = scene.fog as THREE.FogExp2 | null;
    if (fog) {
      fog.density = 0.07 * smoothstep(0.2, 0.9, vis);
      fog.color.copy(FOG);
    }
    g.visible = vis > 0.002;
    if (hero.current) hero.current.visible = g.visible;
    if (!g.visible) return;

    const t = state.clock.elapsedTime;
    syncMaterials(data.materials, vis, t);
    data.vesselMat.uniforms.uTime.value = t;
    data.vesselMat.uniforms.uVis.value = vis;
    data.carrierMat.opacity = vis;
    data.shellMat.opacity = 0.7 * vis;

    const c = store.chapters.blood;
    const camU = 0.03 + 0.07 * c.enter + 0.42 * c.pin + 0.08 * c.exit;

    // Place the vessel so the centreline at camU sits on the camera, looking down the flow.
    sampleFrame(camU, P, N, B, T);
    frameZ.copy(T).negate();
    frameY.copy(N);
    frameX.crossVectors(frameY, frameZ).normalize();
    frameY.crossVectors(frameZ, frameX).normalize();
    tmpM.makeBasis(frameX, frameY, frameZ).setPosition(P).invert();
    g.matrixAutoUpdate = false;
    g.matrix.makeTranslation(0, 0, CAMERA_Z).multiply(tmpM);
    g.matrixWorldNeedsUpdate = true;

    // Blood streams toward the viewer; cells part around the lens instead of filling it.
    const place = (mesh: THREE.InstancedMesh | null, flow: Flow[], scale: number, rate: number) => {
      if (!mesh) return;
      flow.forEach((f, i) => {
        const phase = (((f.offset - t * f.speed * rate) % 1) + 1) % 1;
        const u = camU - 0.012 + phase * WINDOW;
        sampleFrame(Math.min(0.999, Math.max(0, u)), tmpV, N, B, T);
        const ahead = (u - camU) * data.length;
        const radial = Math.max(f.radial, 1.35 * (1 - smoothstep(1.5, 8, ahead)));
        const a = f.angle + t * 0.05 * f.spin;
        tmpV.addScaledVector(N, Math.cos(a) * radial).addScaledVector(B, Math.sin(a) * radial);
        tmpQ2.setFromAxisAngle(f.axis, t * f.spin);
        tmpQ.copy(f.base).multiply(tmpQ2);
        mesh.setMatrixAt(i, tmpM.compose(tmpV, tmpQ, tmpS.setScalar(scale * smoothstep(0.0, 0.04, phase))));
      });
      mesh.instanceMatrix.needsUpdate = true;
    };
    place(rbc.current, data.rbcFlow, 1, 0.012);
    place(platelets.current, data.plateletFlow, 1, 0.014);
    place(carriers.current, data.carrierFlow, 1, 0.02);
    place(shells.current, data.carrierFlow, 1, 0.02);

    const { index } = partProgress("blood", 4);
    carrierGlow.current = damp(carrierGlow.current, index === 3 ? 1 : 0.35, 3, dt);
    data.carrierMat.color.set("#22e6ff").multiplyScalar(1.2 + 2.4 * carrierGlow.current);
    if (heroCarrier.current) {
      const show = smoothstep(2.7, 3.1, partProgress("blood", 4).t);
      heroCarrier.current.visible = show > 0.01;
      heroCarrier.current.position.set(0.85 + Math.sin(t * 0.7) * 0.06, 0.15 + Math.cos(t * 0.9) * 0.05, 4.6 - (1 - show) * 10);
      heroCarrier.current.rotation.set(t * 0.4, t * 0.6, 0);
    }
    data.wbcMat.userData.u.uFresnel.value = damp(data.wbcMat.userData.u.uFresnel.value, index === 2 ? 1.6 : 0.6, 3, dt);

    // Hero cells live in camera space so the labelled ones stay framed.
    if (wbc.current) {
      const show = smoothstep(1.6, 2.1, partProgress("blood", 4).t) * (1 - smoothstep(3.1, 3.6, partProgress("blood", 4).t));
      wbc.current.position.set(1.55 + Math.sin(t * 0.5) * 0.08, -0.75 + Math.cos(t * 0.4) * 0.06, 3.2 - (1 - show) * 9);
      wbc.current.rotation.set(t * 0.2, t * 0.3, 0);
      wbc.current.visible = show > 0.01;
    }
  });

  const part = (i: number) => () => {
    const c = store.chapters.blood;
    return c.enter > 0.9 && c.exit < 0.12 && partProgress("blood", 4).index === i;
  };

  return (
    <>
      <group ref={group} visible={false}>
        <mesh geometry={data.tube} material={data.vesselMat} frustumCulled={false} />
        <instancedMesh ref={rbc} args={[data.rbcGeo, data.rbcMat, data.rbcFlow.length]} frustumCulled={false} />
        <instancedMesh ref={platelets} args={[undefined, data.plateletMat, data.plateletFlow.length]} frustumCulled={false}>
          <sphereGeometry args={[0.07, 12, 8]} />
        </instancedMesh>
        <instancedMesh ref={carriers} args={[undefined, data.carrierMat, data.carrierFlow.length]} frustumCulled={false}>
          <sphereGeometry args={[0.055, 12, 10]} />
        </instancedMesh>
        <instancedMesh ref={shells} args={[undefined, data.shellMat, data.carrierFlow.length]} frustumCulled={false}>
          <icosahedronGeometry args={[0.11, 1]} />
        </instancedMesh>
      </group>
      <group ref={hero} visible={false}>
        <mesh ref={wbc} geometry={data.wbcGeo} material={data.wbcMat} visible={false} />
        <group ref={heroCarrier} visible={false}>
          <mesh material={data.carrierMat}>
            <sphereGeometry args={[0.07, 16, 12]} />
          </mesh>
          <mesh material={data.shellMat}>
            <icosahedronGeometry args={[0.16, 1]} />
          </mesh>
        </group>
        {near && (
          <>
            <Hotspot position={[1.25, 0.55, 3.2]} name="Red blood cell" tag="7.5 µm · hemoglobin" side="right" color={ACCENT} active={part(0)} />
            <Hotspot position={[2.05, -1.25, -1.5]} name="Endothelium" tag="Vessel lining" side="left" color="#ff8fa3" active={part(1)} />
            <Hotspot position={[1.55, -0.2, 3.2]} name="White blood cell" tag="Immune patrol" side="left" color="#c8b8ff" active={part(2)} />
            <Hotspot position={[0.85, 0.15, 4.6]} name="Helixa nanocarrier" tag="Targeted payload" side="right" color="#63f4ff" active={part(3)} />
          </>
        )}
      </group>
    </>
  );
}

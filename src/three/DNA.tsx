"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { mulberry32 } from "@/lib/noise";
import { clamp01, easeInOut, easeOut, lerp, partProgress, presence, smoothstep, store } from "@/lib/store";
import { Hotspot, useLayout, useNear } from "./common";
import { patchMaterial, syncMaterials } from "./patch";

const BP = 76;
const RISE = 0.3;
const TWIST = (Math.PI * 2) / 10.5;
const RADIUS = 1;
/** Angular offset between strands; less than 180° gives real DNA its major and minor grooves. */
const GROOVE = 2.35;
const EDIT_FROM = 34;
const EDIT_TO = 40;
const MID = (BP - 1) / 2;

const LETTERS = ["A", "T", "G", "C"] as const;
type Letter = (typeof LETTERS)[number];
const COMPLEMENT: Record<Letter, Letter> = { A: "T", T: "A", G: "C", C: "G" };
const BASE_COLOR: Record<Letter, string> = { A: "#4ff0d2", T: "#6f8bff", G: "#ff5d8f", C: "#ffc46b" };

const ACCENT = "#5cf2d8";
/** In the genome chapter the helix turns only with scroll, so labelled parts land predictably. */
const GEN_SPIN_OFFSET = 0.6;
const GEN_SPIN_RATE = Math.PI * 0.9;
const genomeSpin = (pin: number) => GEN_SPIN_OFFSET + pin * GEN_SPIN_RATE;

function strandPoint(t: number, s: 0 | 1, out = new THREE.Vector3()) {
  const a = t * TWIST + (s ? GROOVE : 0);
  return out.set(Math.cos(a) * RADIUS, (t - MID) * RISE, Math.sin(a) * RADIUS);
}

const Y_AXIS = new THREE.Vector3(0, 1, 0);
const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpS = new THREE.Vector3();
const tmpV = new THREE.Vector3();

/** Matrix for a unit cylinder spanning a→b. */
function spanMatrix(a: THREE.Vector3, b: THREE.Vector3, out: THREE.Matrix4) {
  tmpV.subVectors(b, a);
  const len = tmpV.length();
  tmpQ.setFromUnitVectors(Y_AXIS, tmpV.divideScalar(len || 1));
  tmpS.set(1, len, 1);
  return out.compose(tmpV.copy(a).lerp(b, 0.5), tmpQ, tmpS);
}

/** The two half-rungs of base pair i, pulled back from the backbone and split by a hydrogen-bond gap. */
function rungEnds(i: number) {
  const p0 = strandPoint(i, 0);
  const p1 = strandPoint(i, 1);
  const mid = new THREE.Vector3().addVectors(p0, p1).multiplyScalar(0.5);
  const a0 = p0.clone().lerp(mid, 0.08);
  const a1 = p1.clone().lerp(mid, 0.08);
  const b0 = mid.clone().add(tmpV.subVectors(p0, mid).setLength(0.04));
  const b1 = mid.clone().add(tmpV.subVectors(p1, mid).setLength(0.04));
  return { a0, b0, a1, b1, mid };
}

export function DNA() {
  const layout = useLayout();
  const outer = useRef<THREE.Group>(null);
  const spinner = useRef<THREE.Group>(null);
  const editMesh = useRef<THREE.InstancedMesh>(null);
  const cas9 = useRef<THREE.Mesh>(null);
  const ring = useRef<THREE.Mesh>(null);
  const spin = useRef(0);
  const edited = useRef(false);

  const data = useMemo(() => {
    const rand = mulberry32(9);
    const seq = Array.from({ length: BP }, () => LETTERS[Math.floor(rand() * 4)]);
    const fixed = seq.map((l, i) => (i >= EDIT_FROM && i < EDIT_TO ? LETTERS[(LETTERS.indexOf(l) + 2) % 4] : l));

    const curve = (s: 0 | 1) => {
      const pts: THREE.Vector3[] = [];
      for (let t = -0.6; t <= BP - 0.4; t += 0.2) pts.push(strandPoint(t, s));
      return new THREE.CatmullRomCurve3(pts);
    };
    const backbone = [curve(0), curve(1)].map((c) => new THREE.TubeGeometry(c, BP * 10, 0.075, 12, false));

    const sphere = new THREE.SphereGeometry(0.15, 24, 16);
    const rung = new THREE.CylinderGeometry(0.055, 0.055, 1, 12, 1);

    const backboneMat = patchMaterial(
      new THREE.MeshPhysicalMaterial({
        color: "#dcefff",
        roughness: 0.2,
        metalness: 0.1,
        clearcoat: 1,
        clearcoatRoughness: 0.12,
        iridescence: 0.8,
        iridescenceIOR: 1.45,
        sheen: 0.5,
        sheenColor: new THREE.Color("#9ffcf0"),
      }),
      { dissolve: { edge: ACCENT }, fresnel: { color: ACCENT, power: 2.4, intensity: 0.55 } },
    );
    const phosphateMat = patchMaterial(
      new THREE.MeshPhysicalMaterial({ color: "#a9bcff", roughness: 0.22, metalness: 0.05, clearcoat: 1, iridescence: 0.6 }),
      { dissolve: { edge: ACCENT }, fresnel: { color: "#8fa2ff", power: 2.2, intensity: 0.5 } },
    );
    const rungMat = patchMaterial(new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.3, clearcoat: 0.7 }), {
      dissolve: { edge: ACCENT },
      colorGlow: 0.45,
    });
    const editMat = patchMaterial(new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.25, clearcoat: 0.8 }), {
      dissolve: { edge: ACCENT },
      colorGlow: 0.6,
    });
    const cas9Mat = patchMaterial(
      new THREE.MeshPhysicalMaterial({
        color: "#bdf9ff",
        roughness: 0.1,
        transmission: 0.95,
        thickness: 1.4,
        ior: 1.36,
        iridescence: 1,
        iridescenceIOR: 1.5,
        clearcoat: 1,
        attenuationColor: new THREE.Color("#2fd6ff"),
        attenuationDistance: 1.6,
      }),
      {
        dissolve: { edge: ACCENT, scale: 2.2 },
        wobble: { amp: 0.09, freq: 1.5, speed: 0.55 },
        fresnel: { color: ACCENT, power: 2, intensity: 0.9 },
      },
    );
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(ACCENT).multiplyScalar(4),
      transparent: true,
      opacity: 0,
      toneMapped: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    // Phosphate nodes on both strands
    const nodes = new THREE.InstancedMesh(sphere, phosphateMat, BP * 2);
    for (let i = 0; i < BP; i++) {
      nodes.setMatrixAt(i * 2, tmpM.makeTranslation(strandPoint(i, 0)));
      nodes.setMatrixAt(i * 2 + 1, tmpM.makeTranslation(strandPoint(i, 1)));
    }

    // Base-pair rungs outside the edit site
    const plain = [...Array(BP).keys()].filter((i) => i < EDIT_FROM || i >= EDIT_TO);
    const rungs = new THREE.InstancedMesh(rung, rungMat, plain.length * 2);
    const c = new THREE.Color();
    plain.forEach((i, k) => {
      const { a0, b0, a1, b1 } = rungEnds(i);
      rungs.setMatrixAt(k * 2, spanMatrix(a0, b0, tmpM));
      rungs.setMatrixAt(k * 2 + 1, spanMatrix(a1, b1, tmpM));
      rungs.setColorAt(k * 2, c.set(BASE_COLOR[seq[i]]));
      rungs.setColorAt(k * 2 + 1, c.set(BASE_COLOR[COMPLEMENT[seq[i]]]));
    });

    const editEnds = [...Array(EDIT_TO - EDIT_FROM).keys()].map((k) => rungEnds(EDIT_FROM + k));
    const editCenter = strandPoint((EDIT_FROM + EDIT_TO - 1) / 2, 0).setX(0).setZ(0);

    return {
      seq,
      fixed,
      backbone,
      nodes,
      rungs,
      rung,
      editEnds,
      editCenter,
      materials: [backboneMat, phosphateMat, rungMat, editMat, cas9Mat],
      backboneMat,
      editMat,
      cas9Mat,
      ringMat,
    };
  }, []);

  const editColors = (letters: Letter[]) => {
    const mesh = editMesh.current;
    if (!mesh) return;
    const c = new THREE.Color();
    for (let k = 0; k < EDIT_TO - EDIT_FROM; k++) {
      const l = letters[EDIT_FROM + k];
      mesh.setColorAt(k * 2, c.set(BASE_COLOR[l]));
      mesh.setColorAt(k * 2 + 1, c.set(BASE_COLOR[COMPLEMENT[l]]));
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  };

  const near = useNear(() => store.chapters.genome.enter > 0.2 && store.chapters.genome.exit < 1);

  useFrame((state, dt) => {
    const g = outer.current;
    const s = spinner.current;
    if (!g || !s) return;
    const now = performance.now() / 1000;
    const intro = store.introAt < 0 ? 0 : easeOut((now - store.introAt) / 2.4);
    const gen = store.chapters.genome;
    const main = intro * (1 - smoothstep(0.25, 0.88, gen.exit));
    const cta = presence("cta");
    const vis = Math.max(main, cta * 0.8);
    g.visible = vis > 0.002;
    if (!g.visible) return;

    const t = state.clock.elapsedTime;
    syncMaterials(data.materials, vis, t);

    const { sideX, fit, liftY, mobile } = layout;
    const k = easeInOut(clamp01(gen.enter));
    if (main < 0.002 && cta > 0) {
      g.position.set(0, 0.35 + (1 - cta) * -1.5, -3);
      g.rotation.set(0.2, 0, Math.PI / 2 + 0.12);
      g.scale.setScalar(0.62 * fit);
      spin.current += dt * 0.25;
    } else {
      const heroScale = (mobile ? 0.5 : 0.62) * (0.7 + 0.3 * intro);
      g.position.set(
        lerp(sideX * 1.08, sideX * 0.92, k) + store.pointer.x * 0.08,
        lerp(0.15 + liftY * 0.3 + (1 - intro) * -1.2, liftY, k) + gen.exit * 3.2,
        lerp(0, 0.5, k),
      );
      g.rotation.set(lerp(0.12, 0.3, k), 0, lerp(0.36, -0.52, k) + gen.exit * 0.6);
      g.scale.setScalar(lerp(heroScale, mobile ? 0.72 : 1.0, k) * fit);
      // Free spin only while fully in the hero; freezing it during the blend keeps the wrap seamless.
      if (k <= 0) spin.current = (spin.current + dt * 0.32) % (Math.PI * 2);
    }
    const target = genomeSpin(gen.pin);
    const delta = ((((target - spin.current) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    s.rotation.y = main < 0.002 && cta > 0 ? spin.current : spin.current + delta * k;

    // —— CRISPR choreography across parts 2 (search) and 3 (edit) ——
    const { t: pt } = partProgress("genome", 4);
    const search = clamp01(pt - 2);
    const edit = clamp01(pt - 3);

    const cas = cas9.current;
    if (cas) {
      const show = smoothstep(0.0, 0.22, search) * (1 - smoothstep(0.6, 0.95, edit)) * (near ? 1 : 0);
      cas.visible = show > 0.002;
      data.cas9Mat.userData.u.uVis.value = show * vis;
      const travel = easeInOut(clamp01(search / 0.5));
      cas.position.set(0.55, lerp(5.2, data.editCenter.y, travel), 0.25);
      cas.scale.setScalar(0.72 + 0.28 * show + 0.06 * Math.sin(t * 2.2) * edit);
      data.cas9Mat.userData.u.uFresnel.value = 0.9 + 2.2 * smoothstep(0.1, 0.4, edit) * (1 - smoothstep(0.7, 0.95, edit));
      const r = ring.current;
      if (r) {
        r.position.y = cas.position.y;
        r.scale.setScalar(1 + 0.08 * Math.sin(t * 6));
        data.ringMat.opacity = show * (1 - smoothstep(0.75, 0.85, search)) * 0.9 * vis;
      }
    }

    const mesh = editMesh.current;
    if (mesh) {
      const retract = smoothstep(0.08, 0.38, edit) * (1 - smoothstep(0.45, 0.78, edit));
      const shouldEdit = edit > 0.42;
      if (shouldEdit !== edited.current) {
        edited.current = shouldEdit;
        editColors(shouldEdit ? data.fixed : data.seq);
      }
      data.editEnds.forEach((e, k) => {
        const keep = 1 - retract;
        mesh.setMatrixAt(k * 2, spanMatrix(e.a0, tmpV.copy(e.a0).lerp(e.b0, keep).clone(), tmpM));
        mesh.setMatrixAt(k * 2 + 1, spanMatrix(e.a1, tmpV.copy(e.a1).lerp(e.b1, keep).clone(), tmpM));
      });
      mesh.instanceMatrix.needsUpdate = true;
      const flash = Math.exp(-Math.pow((edit - 0.8) / 0.09, 2));
      data.editMat.userData.u.uColorGlow.value = 0.6 + (shouldEdit ? 0.9 : 0) + 4 * flash + 1.2 * smoothstep(0.0, 0.15, search) * (1 - smoothstep(0.3, 0.45, edit)) * (0.5 + 0.5 * Math.sin(t * 5));
    }
  });

  const genomePart = (i: number) => () => {
    const gen = store.chapters.genome;
    return gen.enter > 0.9 && gen.exit < 0.15 && partProgress("genome", 4).index === i;
  };

  const labelRung = rungEnds(42).mid;
  // The backbone node nearest the camera at the middle of part one.
  const labelBackbone = (() => {
    const spinMid = genomeSpin(0.16);
    let best = { t: 29, s: 0 as 0 | 1, z: -2 };
    for (let t = 29; t <= 33; t++)
      for (const st of [0, 1] as const) {
        const z = Math.sin(t * TWIST + (st ? GROOVE : 0) - spinMid);
        if (z > best.z) best = { t, s: st, z };
      }
    return strandPoint(best.t, best.s);
  })();

  return (
    <group ref={outer}>
      <group ref={spinner}>
        <mesh geometry={data.backbone[0]} material={data.backboneMat} />
        <mesh geometry={data.backbone[1]} material={data.backboneMat} />
        <primitive object={data.nodes} />
        <primitive object={data.rungs} />
        <instancedMesh
          ref={(m) => {
            if (m && !m.instanceColor) {
              editMesh.current = m;
              editColors(data.seq);
            }
          }}
          args={[data.rung, data.editMat, (EDIT_TO - EDIT_FROM) * 2]}
          frustumCulled={false}
        />
        {near && (
          <>
            <Hotspot position={[labelBackbone.x, labelBackbone.y, labelBackbone.z]} normal={[labelBackbone.x, 0, labelBackbone.z]} name="Sugar-phosphate backbone" tag="Double helix · 2 nm" side="left" color={ACCENT} active={genomePart(0)} />
            <Hotspot position={[labelRung.x, labelRung.y, labelRung.z]} name="Base pair" tag="A·T  /  G·C" side="left" color="#ffc46b" active={genomePart(1)} />
            <Hotspot position={[data.editCenter.x + 0.3, data.editCenter.y + 0.2, 0.2]} name="Edit site" tag="Corrected sequence" side="left" color="#ff5d8f" active={genomePart(3)} />
          </>
        )}
      </group>
      {near && (
        <>
          <mesh ref={cas9} material={data.cas9Mat} visible={false}>
            <icosahedronGeometry args={[0.85, 24]} />
            <Hotspot position={[-0.55, 0.6, 0.4]} name="Cas9 + guide RNA" tag="Scanning 3.2B bases" side="left" color={ACCENT} active={genomePart(2)} />
          </mesh>
          <mesh ref={ring} material={data.ringMat} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[1.45, 0.012, 8, 128]} />
          </mesh>
        </>
      )}
    </group>
  );
}

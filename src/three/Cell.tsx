"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { mulberry32 } from "@/lib/noise";
import { easeInOut, easeOut, partProgress, presence, smoothstep, store } from "@/lib/store";
import { Hotspot, useLayout, useNear } from "./common";
import { damp, patchMaterial, syncMaterials, type PatchUniforms } from "./patch";

const R = 1.9;
const ACCENT = "#a295ff";
/** Azimuth (local) the wedge cut opens toward. */
const WEDGE_CENTER = 0.5;
/** The cut only removes material above this height, leaving a bowl. */
const CUT_FLOOR = -0.32;

const NUCLEUS_C = new THREE.Vector3(-0.08, 0.12, -0.12);
const NUCLEUS_R = 0.82;
const GOLGI_C = new THREE.Vector3(0.5, -0.78, 1.0);
const HERO_MITO = new THREE.Vector3(1.2, -0.45, 0.45);

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpV = new THREE.Vector3();
const tmpS = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

function randomUnit(rand: () => number, out = new THREE.Vector3()) {
  const u = rand() * 2 - 1;
  const a = rand() * Math.PI * 2;
  const s = Math.sqrt(1 - u * u);
  return out.set(s * Math.cos(a), u, s * Math.sin(a));
}

export function Cell() {
  const layout = useLayout();
  const group = useRef<THREE.Group>(null);
  const emphasis = useRef([0, 0, 0, 0, 0]);

  const data = useMemo(() => {
    const rand = mulberry32(33);
    const local = [new THREE.Plane(), new THREE.Plane(), new THREE.Plane()];
    const world = [new THREE.Plane(), new THREE.Plane(), new THREE.Plane()];
    const clip = { clippingPlanes: world, clipIntersection: true, side: THREE.DoubleSide };

    const membraneMat = patchMaterial(
      new THREE.MeshPhysicalMaterial({
        color: "#cdbfff",
        roughness: 0.14,
        transmission: 1,
        thickness: 0.8,
        ior: 1.26,
        iridescence: 1,
        iridescenceIOR: 1.32,
        iridescenceThicknessRange: [180, 560],
        clearcoat: 1,
        clearcoatRoughness: 0.08,
        attenuationColor: new THREE.Color("#8a6bff"),
        attenuationDistance: 5,
        ...clip,
      }),
      { dissolve: { edge: ACCENT, scale: 1.1 }, fresnel: { color: "#b6a4ff", power: 2.2, intensity: 0.8 }, wobble: { amp: 0.055, freq: 0.75, speed: 0.28 } },
    );

    const nucleusMat = patchMaterial(
      new THREE.MeshPhysicalMaterial({ color: "#5b3fe0", roughness: 0.36, clearcoat: 0.7, sheen: 1, sheenColor: new THREE.Color("#c6adff"), ...clip }),
      { dissolve: { edge: ACCENT }, cap: "#40208f", fresnel: { color: "#9b7bff", power: 2.4, intensity: 0.8 }, wobble: { amp: 0.022, freq: 2.2, speed: 0.4 } },
    );
    const nucleolusMat = patchMaterial(
      new THREE.MeshPhysicalMaterial({ color: "#ff5ad1", roughness: 0.3, clearcoat: 0.8, emissive: new THREE.Color("#4a0a3e"), ...clip }),
      { dissolve: { edge: ACCENT }, cap: "#d8409f", fresnel: { color: "#ff7ad8", power: 2, intensity: 0.6 } },
    );
    const poreMat = patchMaterial(new THREE.MeshPhysicalMaterial({ color: "#e9dcff", roughness: 0.3, clearcoat: 0.6, ...clip }), {
      dissolve: { edge: ACCENT },
    });
    const mitoMat = patchMaterial(
      new THREE.MeshPhysicalMaterial({ color: "#ff7a57", roughness: 0.4, clearcoat: 0.6, sheen: 0.8, sheenColor: new THREE.Color("#ffc2aa"), ...clip }),
      { dissolve: { edge: ACCENT }, cap: "#ffae8a", fresnel: { color: "#ff8a66", power: 2.4, intensity: 0.5 } },
    );
    const erMat = patchMaterial(
      new THREE.MeshPhysicalMaterial({ color: "#e98ad9", roughness: 0.32, clearcoat: 0.6, sheen: 0.6, sheenColor: new THREE.Color("#ffd0f4"), ...clip }),
      { dissolve: { edge: ACCENT }, cap: "#f6b0ea", fresnel: { color: "#ff8ae6", power: 2.4, intensity: 0.35 } },
    );
    const golgiMat = patchMaterial(
      new THREE.MeshPhysicalMaterial({ color: "#ffb057", roughness: 0.3, clearcoat: 0.8, sheen: 0.6, sheenColor: new THREE.Color("#ffe0b0"), ...clip }),
      { dissolve: { edge: ACCENT }, cap: "#ffd08f", fresnel: { color: "#ffb45c", power: 2.4, intensity: 0.4 } },
    );
    const vesicleMat = patchMaterial(new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.2, clearcoat: 1, ...clip }), {
      dissolve: { edge: ACCENT },
      colorGlow: 0.45,
    });
    const riboMat = patchMaterial(new THREE.MeshBasicMaterial({ color: new THREE.Color("#fbe9ff").multiplyScalar(1.6), ...clip }), {
      dissolve: { edge: ACCENT },
    });

    // —— Nucleus: pores dotted over its envelope ——
    const poreGeo = new THREE.TorusGeometry(0.045, 0.014, 6, 14);
    const pores = new THREE.InstancedMesh(poreGeo, poreMat, 90);
    for (let i = 0; i < 90; i++) {
      const n = randomUnit(rand);
      tmpQ.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
      pores.setMatrixAt(i, tmpM.compose(n.clone().multiplyScalar(NUCLEUS_R + 0.005).add(NUCLEUS_C), tmpQ, tmpS.set(1, 1, 1)));
    }

    // —— Mitochondria: bent capsules ——
    const mitoGeo = new THREE.CapsuleGeometry(0.16, 0.52, 10, 24);
    {
      const p = mitoGeo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i) / 0.42;
        p.setX(i, p.getX(i) + 0.07 * (1 - y * y));
      }
      mitoGeo.computeVertexNormals();
    }
    const mitoPositions = [HERO_MITO.clone()];
    while (mitoPositions.length < 9) {
      const d = randomUnit(rand).multiplyScalar(1.1 + rand() * 0.45);
      d.y *= 0.8;
      if (d.distanceTo(NUCLEUS_C) < NUCLEUS_R + 0.35 || d.distanceTo(GOLGI_C) < 0.6) continue;
      if (mitoPositions.some((m) => m.distanceTo(d) < 0.55)) continue;
      mitoPositions.push(d);
    }
    const mitos = new THREE.InstancedMesh(mitoGeo, mitoMat, mitoPositions.length);
    mitoPositions.forEach((p, i) => {
      tmpQ.setFromUnitVectors(UP, randomUnit(rand));
      if (i === 0) tmpQ.setFromEuler(new THREE.Euler(0.2, 0.6, 1.45));
      mitos.setMatrixAt(i, tmpM.compose(p, tmpQ, tmpS.set(1, 1, 1)));
    });

    // —— Rough ER: stacked, wavy sheets wrapping the nucleus ——
    const erGeos: THREE.BufferGeometry[] = [];
    const erPoints: THREE.Vector3[] = [];
    let erLabel = new THREE.Vector3();
    for (let s = 0; s < 5; s++) {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rand() * Math.PI, rand() * Math.PI * 2, rand() * Math.PI));
      if (s === 0) q.setFromEuler(new THREE.Euler(-0.3, 0.0, 0.15));
      const start = rand() * Math.PI * 2;
      const arc = 1.8 + rand() * 1.0;
      for (let l = 0; l < 3; l++) {
        const radius = NUCLEUS_R + 0.18 + l * 0.1;
        const pts: THREE.Vector3[] = [];
        for (let k = 0; k <= 36; k++) {
          const a = (s === 0 ? -0.2 : start) + (k / 36) * arc;
          const wave = 0.035 * Math.sin(k * 0.9 + s * 2 + l);
          const v = new THREE.Vector3(Math.cos(a) * (radius + wave), 0.05 * Math.sin(k * 0.6 + l), Math.sin(a) * (radius + wave));
          v.applyQuaternion(q).add(NUCLEUS_C);
          pts.push(v);
        }
        const curve = new THREE.CatmullRomCurve3(pts);
        erGeos.push(new THREE.TubeGeometry(curve, 90, 0.034, 6, false));
        for (let k = 0; k < 26; k++) {
          const p = curve.getPointAt(rand());
          erPoints.push(p.add(randomUnit(rand).multiplyScalar(0.045)));
        }
        if (s === 0 && l === 2) erLabel = curve.getPointAt(0.55);
      }
    }
    const erGeo = mergeGeometries(erGeos);
    erGeos.forEach((g) => g.dispose());

    // —— Golgi: a curved stack of cisternae with budding vesicles ——
    const golgiGeos: THREE.BufferGeometry[] = [];
    const golgiQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.2, 0.9, 0.5));
    for (let l = 0; l < 5; l++) {
      const radius = 0.62 - l * 0.075;
      const arc = 1.9 - l * 0.12;
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 20; k++) {
        const a = -arc / 2 + (k / 20) * arc;
        pts.push(new THREE.Vector3(Math.sin(a) * radius, Math.cos(a) * radius - 0.45, 0).applyQuaternion(golgiQ).add(GOLGI_C));
      }
      const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.05 - l * 0.004, 10, false);
      golgiGeos.push(tube);
    }
    const golgiGeo = mergeGeometries(golgiGeos);
    golgiGeos.forEach((g) => g.dispose());

    // —— Vesicles and lysosomes ——
    const vesicleGeo = new THREE.SphereGeometry(1, 16, 12);
    const vesicleCount = 34;
    const vesicles = new THREE.InstancedMesh(vesicleGeo, vesicleMat, vesicleCount);
    const vc = new THREE.Color();
    for (let i = 0; i < vesicleCount; i++) {
      const nearGolgi = i < 12;
      const p = nearGolgi
        ? GOLGI_C.clone().add(randomUnit(rand).multiplyScalar(0.45 + rand() * 0.3))
        : randomUnit(rand).multiplyScalar(1.0 + rand() * 0.65);
      const r = nearGolgi ? 0.04 + rand() * 0.03 : 0.06 + rand() * 0.06;
      vesicles.setMatrixAt(i, tmpM.compose(p, tmpQ.identity(), tmpS.setScalar(r)));
      vesicles.setColorAt(i, vc.set(nearGolgi ? "#ffd08f" : rand() > 0.5 ? "#5cf2d8" : "#7fb0ff"));
    }

    // —— Ribosomes: free in cytoplasm and studding the ER ——
    const riboGeo = new THREE.IcosahedronGeometry(0.016, 1);
    const free = 650;
    const ribos = new THREE.InstancedMesh(riboGeo, riboMat, free + erPoints.length);
    for (let i = 0; i < free; i++) {
      let p: THREE.Vector3;
      do p = randomUnit(rand).multiplyScalar(Math.cbrt(rand()) * (R - 0.15));
      while (p.distanceTo(NUCLEUS_C) < NUCLEUS_R + 0.05);
      ribos.setMatrixAt(i, tmpM.makeTranslation(p));
    }
    erPoints.forEach((p, i) => ribos.setMatrixAt(free + i, tmpM.makeTranslation(p)));

    // —— Cytoskeleton filaments ——
    const seg: number[] = [];
    for (let f = 0; f < 46; f++) {
      const dir = randomUnit(rand);
      const bend = randomUnit(rand).multiplyScalar(0.35);
      let prev = dir.clone().multiplyScalar(NUCLEUS_R + 0.05).add(NUCLEUS_C);
      for (let k = 1; k <= 14; k++) {
        const t = k / 14;
        const p = dir
          .clone()
          .multiplyScalar(NUCLEUS_R + (R - 0.1 - NUCLEUS_R) * t)
          .add(NUCLEUS_C.clone().multiplyScalar(1 - t))
          .add(tmpV.copy(bend).multiplyScalar(Math.sin(t * Math.PI)));
        seg.push(prev.x, prev.y, prev.z, p.x, p.y, p.z);
        prev = p;
      }
    }
    const cytoGeo = new THREE.BufferGeometry();
    cytoGeo.setAttribute("position", new THREE.Float32BufferAttribute(seg, 3));
    const cytoMat = new THREE.LineBasicMaterial({
      color: "#8ff3ff",
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      clippingPlanes: world,
      clipIntersection: true,
    });

    return {
      local,
      world,
      membraneMat,
      nucleusMat,
      nucleolusMat,
      mitoMat,
      erMat,
      golgiMat,
      pores,
      mitos,
      erGeo,
      erLabel,
      golgiGeo,
      vesicles,
      ribos,
      cytoGeo,
      cytoMat,
      materials: [membraneMat, nucleusMat, nucleolusMat, poreMat, mitoMat, erMat, golgiMat, vesicleMat, riboMat],
    };
  }, []);

  const near = useNear(() => store.chapters.cell.enter > 0.2 && store.chapters.cell.exit < 1);

  useFrame((state, dt) => {
    const g = group.current;
    if (!g) return;
    const vis = presence("cell");
    g.visible = vis > 0.002;
    if (!g.visible) return;
    const t = state.clock.elapsedTime;
    syncMaterials(data.materials, vis, t);
    data.cytoMat.opacity = 0.2 * vis;

    const c = store.chapters.cell;
    const { t: pt, index } = partProgress("cell", 5);
    const open = easeInOut(smoothstep(0.95, 1.55, pt));
    const { sideX, fit, liftY } = layout;

    g.position.set(-sideX, liftY + (1 - easeOut(c.enter)) * -2.6 + c.exit * 2.8, 0);
    g.rotation.set(0.3 + open * 0.14, -0.2 + c.pin * 0.6 + (1 - c.enter) * -1.1, 0.06);
    g.scale.setScalar(fit * (0.9 + 0.18 * open) * (0.82 + 0.18 * easeOut(c.enter)));
    g.updateMatrixWorld();

    // Wedge cut: two vertical half-spaces bounding the removed azimuth range, over a floor.
    const half = open * 0.98;
    const p1 = WEDGE_CENTER - half;
    const p2 = WEDGE_CENTER + half;
    data.local[0].set(tmpV.set(-Math.cos(p1), 0, Math.sin(p1)), 0);
    data.local[1].set(tmpV.set(Math.cos(p2), 0, -Math.sin(p2)), 0);
    data.local[2].set(tmpV.set(0, -1, 0), open > 0.001 ? CUT_FLOOR : 100);
    for (let i = 0; i < 3; i++) data.world[i].copy(data.local[i]).applyMatrix4(g.matrixWorld);

    // Brighten whichever organelle the copy is describing.
    const e = emphasis.current;
    for (let i = 0; i < 5; i++) e[i] = damp(e[i], index === i ? 1 : 0, 4, dt);
    (data.membraneMat.userData.u as PatchUniforms).uFresnel.value = 0.7 + 1.2 * e[0];
    data.nucleusMat.userData.u.uFresnel.value = 0.6 + 1.6 * e[1];
    data.nucleolusMat.userData.u.uFresnel.value = 0.6 + 1.2 * e[1];
    data.mitoMat.userData.u.uFresnel.value = 0.4 + 1.8 * e[2];
    data.erMat.userData.u.uFresnel.value = 0.3 + 1.8 * e[3];
    data.golgiMat.userData.u.uFresnel.value = 0.35 + 1.8 * e[4];
  });

  const cellPart = (i: number) => () => {
    const c = store.chapters.cell;
    return c.enter > 0.9 && c.exit < 0.15 && partProgress("cell", 5).index === i;
  };
  const memb = new THREE.Vector3(-0.5, 0.66, 0.56).normalize();

  return (
    <group ref={group} visible={false}>
      <mesh material={data.membraneMat} renderOrder={2}>
        <icosahedronGeometry args={[R, 48]} />
      </mesh>
      <mesh material={data.nucleusMat} position={NUCLEUS_C}>
        <icosahedronGeometry args={[NUCLEUS_R, 32]} />
      </mesh>
      <mesh material={data.nucleolusMat} position={[NUCLEUS_C.x + 0.2, NUCLEUS_C.y + 0.12, NUCLEUS_C.z + 0.22]}>
        <icosahedronGeometry args={[0.3, 12]} />
      </mesh>
      <primitive object={data.pores} />
      <primitive object={data.mitos} />
      <mesh geometry={data.erGeo} material={data.erMat} />
      <mesh geometry={data.golgiGeo} material={data.golgiMat} />
      <primitive object={data.vesicles} />
      <primitive object={data.ribos} />
      <lineSegments geometry={data.cytoGeo} material={data.cytoMat} />
      {near && (
        <>
          <Hotspot position={[memb.x * R, memb.y * R, memb.z * R]} normal={[memb.x, memb.y, memb.z]} name="Plasma membrane" tag="Lipid bilayer" side="left" color={ACCENT} active={cellPart(0)} />
          <Hotspot position={[NUCLEUS_C.x + 0.3, NUCLEUS_C.y + 0.36, NUCLEUS_C.z + 0.42]} name="Nucleus" tag="Genome + nucleolus" side="left" color="#9b7bff" active={cellPart(1)} />
          <Hotspot position={[HERO_MITO.x, HERO_MITO.y + 0.1, HERO_MITO.z]} name="Mitochondrion" tag="ATP synthesis" side="left" color="#ff8a66" active={cellPart(2)} />
          <Hotspot position={[data.erLabel.x, data.erLabel.y, data.erLabel.z]} name="Endoplasmic reticulum" tag="Protein folding" side="left" color="#ff8ae6" active={cellPart(3)} />
          <Hotspot position={[GOLGI_C.x, GOLGI_C.y + 0.15, GOLGI_C.z]} name="Golgi apparatus" tag="Packaging + export" side="left" color="#ffb45c" active={cellPart(4)} />
        </>
      )}
    </group>
  );
}

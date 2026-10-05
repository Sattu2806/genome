"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { contraction } from "@/lib/heartbeat";
import type { Organs } from "@/lib/organs";
import { easeInOut, easeOut, lerp, partProgress, presence, smoothstep, store } from "@/lib/store";
import { Hotspot, useLayout, useNear } from "./common";
import { damp, patchMaterial, syncMaterials } from "./patch";

const ACCENT = "#ff4d6d";
const REGION_COLORS = ["#ff4d6d", "#ff3b5c", "#6f8bff", "#5a6fff", "#ff7a8c", "#ff5470"];

export function Heart({ organs }: { organs: Organs }) {
  const layout = useLayout();
  const outer = useRef<THREE.Group>(null);
  const beat = useRef<THREE.Group>(null);
  const weights = useRef([0, 0, 0, 0, 0, 0]);
  const coronaryGlow = useRef(0);

  const data = useMemo(() => {
    const localPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 10);
    const worldPlane = new THREE.Plane();
    const clip = { clippingPlanes: [worldPlane] };

    const muscleMat = patchMaterial(
      new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        roughness: 0.4,
        clearcoat: 1,
        clearcoatRoughness: 0.22,
        sheen: 0.7,
        sheenColor: new THREE.Color("#ff8a9a"),
        sheenRoughness: 0.45,
        specularIntensity: 0.7,
        side: THREE.DoubleSide,
        ...clip,
      }),
      {
        dissolve: { edge: ACCENT, scale: 2.2 },
        ao: 1,
        cap: "#9e2b3c",
        fresnel: { color: "#ff4d6d", power: 3, intensity: 0.28 },
        regions: REGION_COLORS,
      },
    );

    const tubes = (curves: THREE.CatmullRomCurve3[], radius: number) =>
      mergeGeometries(curves.map((c, i) => new THREE.TubeGeometry(c, 64, i % 2 ? radius * 0.75 : radius, 8, false)));
    const arteryGeo = tubes(organs.arteries, 0.017);
    const veinGeo = tubes(organs.veins, 0.014);
    const arteryMat = patchMaterial(
      new THREE.MeshPhysicalMaterial({ color: "#e0283c", roughness: 0.3, clearcoat: 1, emissive: new THREE.Color("#3a0008"), ...clip }),
      { dissolve: { edge: ACCENT, scale: 2.2 }, fresnel: { color: "#ff6b7d", power: 2, intensity: 0.4 } },
    );
    const veinMat = patchMaterial(
      new THREE.MeshPhysicalMaterial({ color: "#3a4fbf", roughness: 0.35, clearcoat: 1, ...clip }),
      { dissolve: { edge: ACCENT, scale: 2.2 }, fresnel: { color: "#7f95ff", power: 2, intensity: 0.3 } },
    );

    return { localPlane, worldPlane, muscleMat, arteryGeo, veinGeo, arteryMat, veinMat, materials: [muscleMat, arteryMat, veinMat] };
  }, [organs]);

  const near = useNear(() => store.chapters.heart.enter > 0.2 && store.chapters.heart.exit < 1);

  useFrame((state, dt) => {
    const g = outer.current;
    const b = beat.current;
    if (!g || !b) return;
    const vis = presence("heart");
    g.visible = vis > 0.002;
    if (!g.visible) return;
    const t = state.clock.elapsedTime;
    syncMaterials(data.materials, vis, t);

    const c = store.chapters.heart;
    const { t: pt, index } = partProgress("heart", 5);
    const { sideX, fit, liftY, mobile } = layout;
    const cut = easeInOut(smoothstep(3.0, 3.55, pt));

    // Turn to present each structure: arch, pulmonary trunk, anterior surface, then face-on for the cut.
    const yaw = pt < 1 ? lerp(-0.7, -0.35, pt) : pt < 2 ? lerp(-0.35, 0.25, pt - 1) : pt < 3 ? lerp(0.25, 0.05, pt - 2) : 0.05;
    g.position.set(-sideX, liftY - 0.12 + (1 - easeOut(c.enter)) * -2.8 + c.exit * 2.8, 0);
    g.rotation.set(0.08 + (pt < 1 ? 0.12 : 0), yaw + (1 - c.enter) * -1.3 + Math.sin(t * 0.35) * 0.03, 0.12);
    g.scale.setScalar(fit * (mobile ? 1.7 : 2.0) * (0.8 + 0.2 * easeOut(c.enter)));

    const k = contraction(performance.now() / 1000);
    b.scale.set(1 - 0.03 * k, 1 - 0.018 * k, 1 - 0.03 * k);
    g.updateMatrixWorld();

    data.localPlane.constant = lerp(1.2, 0.06, cut);
    data.worldPlane.copy(data.localPlane).applyMatrix4(b.matrixWorld);

    const targets = [0, index === 0 ? 1 : 0, index === 1 ? 1 : 0, 0, 0, index === 4 ? 1 : 0];
    const w = weights.current;
    for (let i = 0; i < 6; i++) w[i] = damp(w[i], targets[i], 4, dt);
    data.muscleMat.userData.u.uRegionW.value = w;
    coronaryGlow.current = damp(coronaryGlow.current, index === 2 ? 1 : 0, 4, dt);
    data.arteryMat.userData.u.uFresnel.value = 0.4 + 3 * coronaryGlow.current * (0.7 + 0.3 * k);
    data.arteryMat.emissive.setRGB(0.05 + 0.5 * coronaryGlow.current * k, 0.0, 0.01);
    data.veinMat.userData.u.uFresnel.value = 0.3 + 1.6 * coronaryGlow.current;
  });

  const part = (i: number) => () => {
    const c = store.chapters.heart;
    return c.enter > 0.9 && c.exit < 0.15 && partProgress("heart", 5).index === i;
  };

  return (
    <group ref={outer} visible={false}>
      <group ref={beat}>
        <mesh geometry={organs.heart} material={data.muscleMat} />
        <mesh geometry={data.arteryGeo} material={data.arteryMat} />
        <mesh geometry={data.veinGeo} material={data.veinMat} />
        {near && (
          <>
            <Hotspot position={[0.12, 0.8, -0.2]} name="Aorta" tag="Oxygen-rich outflow" side="left" color="#ff3b5c" active={part(0)} />
            <Hotspot position={[0.02, 0.42, 0.3]} name="Pulmonary artery" tag="To the lungs" side="left" color="#6f8bff" active={part(1)} />
            <Hotspot position={[0.08, -0.12, 0.45]} name="Coronary arteries" tag="Feeding the muscle" side="left" color="#ff6b7d" active={part(2)} />
            <Hotspot position={[-0.38, 0.24, 0.07]} name="Right atrium" tag="Receives venous blood" side="left" color="#8f9dff" active={part(3)} />
            <Hotspot position={[-0.22, -0.08, 0.07]} name="Right ventricle" tag="Pumps to the lungs" side="left" color="#ff8a9a" active={part(3)} />
            <Hotspot position={[0.1, -0.12, 0.07]} name="Left ventricle" tag="Thickest wall" side="right" color={ACCENT} active={part(4)} />
          </>
        )}
      </group>
    </group>
  );
}

"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { createNoise3D, mulberry32 } from "@/lib/noise";
import { clamp01, easeInOut, easeOut, partProgress, presence, smoothstep, store } from "@/lib/store";
import { Hotspot, useLayout, useNear } from "./common";
import { damp, patchMaterial, syncMaterials } from "./patch";

const R = 1.15;
const SPIKES = 68;
const ANTIBODIES = 22;
const ACCENT = "#ff6b5e";

const UP = new THREE.Vector3(0, 1, 0);
const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpQ2 = new THREE.Quaternion();
const tmpV = new THREE.Vector3();
const tmpS = new THREE.Vector3(1, 1, 1);

function fibonacciSphere(n: number) {
  const pts: THREE.Vector3[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    pts.push(new THREE.Vector3(Math.cos(golden * i) * r, y, Math.sin(golden * i) * r));
  }
  return pts;
}

/** The trimeric spike: a slender stalk flaring into a bulbous crown. */
function spikeGeometry() {
  const profile = [
    [0.0, -0.05], [0.05, -0.05], [0.045, 0.06], [0.036, 0.16], [0.042, 0.22], [0.08, 0.27], [0.115, 0.33],
    [0.125, 0.39], [0.11, 0.44], [0.07, 0.475], [0.0, 0.49],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const lathe = new THREE.LatheGeometry(profile, 18);
  // Three lobes in the crown, like the real trimer.
  const p = lathe.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const a = Math.atan2(z, x);
    const lobe = 1 + 0.18 * Math.cos(a * 3) * smoothstep(0.24, 0.36, y);
    p.setXYZ(i, x * lobe, y, z * lobe);
  }
  lathe.computeVertexNormals();
  return lathe;
}

/** Immunoglobulin G: an Fc stem and two Fab arms. Local +y points out of the arms. */
function antibodyGeometry() {
  const stem = new THREE.CapsuleGeometry(0.038, 0.17, 6, 12).translate(0, -0.14, 0);
  const armL = new THREE.CapsuleGeometry(0.034, 0.17, 6, 12).rotateZ(0.72).translate(-0.085, 0.08, 0);
  const armR = new THREE.CapsuleGeometry(0.034, 0.17, 6, 12).rotateZ(-0.72).translate(0.085, 0.08, 0);
  const hinge = new THREE.SphereGeometry(0.048, 12, 10);
  const tipL = new THREE.SphereGeometry(0.04, 10, 8).translate(-0.17, 0.16, 0);
  const tipR = new THREE.SphereGeometry(0.04, 10, 8).translate(0.17, 0.16, 0);
  const parts = [stem, armL, armR, hinge, tipL, tipR].map((g) => {
    g.deleteAttribute("uv");
    return g.index ? g.toNonIndexed() : g;
  });
  return mergeGeometries(parts)!.scale(1.25, 1.25, 1.25);
}

export function Virus() {
  const layout = useLayout();
  const group = useRef<THREE.Group>(null);
  const antibodies = useRef<THREE.InstancedMesh>(null);
  const bound = useRef(-1);

  const data = useMemo(() => {
    const rand = mulberry32(51);
    const noise = createNoise3D(5);

    // Envelope with a lumpy, membranous surface
    let body: THREE.BufferGeometry = new THREE.IcosahedronGeometry(R, 40);
    body.deleteAttribute("normal");
    body.deleteAttribute("uv");
    body = mergeVertices(body);
    const pos = body.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      tmpV.fromBufferAttribute(pos, i);
      const n = tmpV.clone().normalize();
      const d = 1 + 0.03 * noise(n.x * 3.2, n.y * 3.2, n.z * 3.2) + 0.012 * noise(n.x * 10, n.y * 10, n.z * 10);
      pos.setXYZ(i, n.x * R * d, n.y * R * d, n.z * R * d);
    }
    body.computeVertexNormals();

    const bodyMat = patchMaterial(
      new THREE.MeshPhysicalMaterial({
        color: "#8f9aa6",
        roughness: 0.62,
        clearcoat: 0.25,
        sheen: 1,
        sheenColor: new THREE.Color("#d6e6ff"),
        sheenRoughness: 0.5,
      }),
      { dissolve: { edge: ACCENT, scale: 1.8 }, fresnel: { color: "#7fb8ff", power: 2.3, intensity: 0.45 } },
    );
    const spikeMat = patchMaterial(
      new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.42, clearcoat: 0.6, sheen: 0.6, sheenColor: new THREE.Color("#ffb3a8") }),
      { dissolve: { edge: ACCENT, scale: 1.8 }, colorGlow: 0.12, fresnel: { color: "#ff6b5e", power: 2.2, intensity: 0.3 } },
    );
    const proteinMat = patchMaterial(new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.45, clearcoat: 0.4 }), {
      dissolve: { edge: ACCENT, scale: 1.8 },
      colorGlow: 0.15,
    });
    const antibodyMat = patchMaterial(
      new THREE.MeshPhysicalMaterial({ color: "#d9f4ff", roughness: 0.25, clearcoat: 1, iridescence: 0.6, emissive: new THREE.Color("#0d3a4a") }),
      { dissolve: { edge: "#5cf2d8", scale: 2.4 }, fresnel: { color: "#5cf2d8", power: 1.8, intensity: 0.9 } },
    );

    const dirs = fibonacciSphere(SPIKES).map((d) =>
      d.add(new THREE.Vector3((rand() - 0.5) * 0.18, (rand() - 0.5) * 0.18, (rand() - 0.5) * 0.18)).normalize(),
    );
    const spikes = new THREE.InstancedMesh(spikeGeometry(), spikeMat, SPIKES);
    const c = new THREE.Color();
    const spikeScale: number[] = [];
    dirs.forEach((d, i) => {
      const s = 0.9 + rand() * 0.25;
      spikeScale.push(s);
      tmpQ.setFromUnitVectors(UP, d);
      tmpQ2.setFromAxisAngle(UP, rand() * Math.PI);
      tmpQ.multiply(tmpQ2);
      spikes.setMatrixAt(i, tmpM.compose(tmpV.copy(d).multiplyScalar(R * 0.97), tmpQ, tmpS.setScalar(s)));
      spikes.setColorAt(i, c.set("#ff4a4a"));
    });

    // Membrane (orange) and envelope (yellow) proteins between the spikes
    const protGeo = new THREE.CylinderGeometry(0.05, 0.058, 0.07, 6);
    const protCount = 140;
    const proteins = new THREE.InstancedMesh(protGeo, proteinMat, protCount);
    for (let i = 0; i < protCount; i++) {
      const u = rand() * 2 - 1, a = rand() * Math.PI * 2, s = Math.sqrt(1 - u * u);
      const d = tmpV.set(s * Math.cos(a), u, s * Math.sin(a));
      tmpQ.setFromUnitVectors(UP, d);
      proteins.setMatrixAt(i, tmpM.compose(d.clone().multiplyScalar(R * 1.02), tmpQ, tmpS.setScalar(i < 30 ? 1.2 : 0.8)));
      proteins.setColorAt(i, c.set(i < 30 ? "#ffd84a" : "#ff9a3a"));
    }

    // Antibodies dock onto a spread-out subset of spikes
    const targets = [...Array(SPIKES).keys()].sort(() => rand() - 0.5).slice(0, ANTIBODIES);
    const abs = targets.map((si, k) => {
      const d = dirs[si];
      const dock = d.clone().multiplyScalar(R + 0.49 * spikeScale[si] + 0.26);
      const dockQ = new THREE.Quaternion().setFromUnitVectors(UP, d.clone().negate());
      const start = d
        .clone()
        .multiplyScalar(R + 3.4 + rand() * 1.4)
        .add(new THREE.Vector3((rand() - 0.5) * 1.6, (rand() - 0.5) * 1.6, (rand() - 0.5) * 1.6));
      const startQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(rand() * 6, rand() * 6, rand() * 6));
      return { spike: si, dock, dockQ, start, startQ, delay: (k / ANTIBODIES) * 0.55, spin: rand() * 6 };
    });

    return {
      body,
      bodyMat,
      spikeMat,
      antibodyMat,
      spikes,
      proteins,
      abGeo: antibodyGeometry(),
      abs,
      dirs,
      spikeScale,
      materials: [bodyMat, spikeMat, proteinMat, antibodyMat],
    };
  }, []);

  const near = useNear(() => store.chapters.virus.enter > 0.2 && store.chapters.virus.exit < 1);

  useFrame((state, dt) => {
    const g = group.current;
    if (!g) return;
    const vis = presence("virus");
    g.visible = vis > 0.002;
    if (!g.visible) return;
    const t = state.clock.elapsedTime;
    syncMaterials(data.materials, vis, t);

    const c = store.chapters.virus;
    const { t: pt, index } = partProgress("virus", 4);
    const { sideX, fit, liftY } = layout;
    const neutral = smoothstep(3.0, 3.6, pt);

    g.position.set(sideX, liftY + (1 - easeOut(c.enter)) * -2.6 + c.exit * 2.8 + Math.sin(t * 0.6) * 0.05, 0);
    g.rotation.set(0.25 + Math.sin(t * 0.3) * 0.04, -0.6 + c.pin * 1.6 + (1 - c.enter) * 1.4, 0.1);
    g.scale.setScalar(fit * (1.05 + 0.1 * smoothstep(0.8, 1.6, pt) - 0.08 * neutral) * (0.75 + 0.25 * easeOut(c.enter)));

    data.spikeMat.userData.u.uColorGlow.value = damp(data.spikeMat.userData.u.uColorGlow.value, index === 1 ? 0.9 : 0.12 * (1 - neutral), 4, dt);
    data.bodyMat.userData.u.uFresnel.value = damp(data.bodyMat.userData.u.uFresnel.value, index === 0 ? 1.4 : 0.45, 4, dt);
    (data.bodyMat.userData.u.uFresnelColor.value as THREE.Color).lerpColors(new THREE.Color("#7fb8ff"), new THREE.Color("#5cf2d8"), neutral);
    data.antibodyMat.userData.u.uFresnel.value = 0.9 + 1.6 * neutral * (0.6 + 0.4 * Math.sin(t * 3));

    const mesh = antibodies.current;
    if (mesh) {
      const arrive = clamp01(pt - 2);
      let docked = 0;
      data.abs.forEach((a, i) => {
        const p = easeInOut(clamp01((arrive - a.delay) / 0.42));
        if (p >= 1) docked++;
        const wander = (1 - p) * 0.25;
        tmpV.copy(a.start).lerp(a.dock, p);
        tmpV.x += Math.sin(t * 0.8 + a.spin) * wander;
        tmpV.y += Math.cos(t * 0.7 + a.spin) * wander;
        tmpQ.copy(a.startQ).slerp(a.dockQ, p);
        tmpQ2.setFromAxisAngle(UP, (1 - p) * t * 0.6 + a.spin);
        tmpQ.multiply(tmpQ2);
        const s = smoothstep(0, 0.15, arrive - a.delay * 0.5) * (pt > 2 ? 1 : 0);
        mesh.setMatrixAt(i, tmpM.compose(tmpV, tmpQ, tmpS.setScalar(Math.max(0.0001, s))));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (docked !== bound.current) {
        bound.current = docked;
        const col = new THREE.Color();
        data.abs.forEach((a, i) => data.spikes.setColorAt(a.spike, col.set(i < docked ? "#ffa07a" : "#ff4a4a")));
        if (data.spikes.instanceColor) data.spikes.instanceColor.needsUpdate = true;
      }
    }
  });

  const part = (i: number) => () => {
    const c = store.chapters.virus;
    return c.enter > 0.9 && c.exit < 0.15 && partProgress("virus", 4).index === i;
  };

  // Labels go on whatever faces the camera, toward the copy, at the middle of their part.
  const yawAt = (partMid: number) => -0.6 + (0.05 + 0.9 * (partMid / 4)) * 1.6;
  const score = (d: THREE.Vector3, yaw: number) => {
    const x = d.x * Math.cos(yaw) + d.z * Math.sin(yaw);
    const z = -d.x * Math.sin(yaw) + d.z * Math.cos(yaw);
    return z - 0.55 * x - 0.3 * Math.abs(d.y - 0.25);
  };
  const envelopeDir = new THREE.Vector3(-0.8, 0.3, 0.52).normalize();
  const spikeIdx = data.dirs.reduce((best, d, i) => (score(d, yawAt(1.5)) > score(data.dirs[best], yawAt(1.5)) ? i : best), 0);
  const spikeTip = data.dirs[spikeIdx].clone().multiplyScalar(R + 0.5 * data.spikeScale[spikeIdx]);
  const ab = data.abs.reduce((best, a) => (score(a.dock.clone().normalize(), yawAt(2.6)) > score(best.dock.clone().normalize(), yawAt(2.6)) ? a : best), data.abs[0]);
  const abDir = ab.dock.clone().normalize();

  return (
    <group ref={group} visible={false}>
      <mesh geometry={data.body} material={data.bodyMat} />
      <primitive object={data.spikes} />
      <primitive object={data.proteins} />
      <instancedMesh ref={antibodies} args={[data.abGeo, data.antibodyMat, ANTIBODIES]} frustumCulled={false} />
      {near && (
        <>
          <Hotspot position={[envelopeDir.x * R, envelopeDir.y * R, envelopeDir.z * R]} normal={[envelopeDir.x, envelopeDir.y, envelopeDir.z]} name="Lipid envelope" tag="~100 nm particle" side="left" color="#7fb8ff" active={part(0)} />
          <Hotspot position={[spikeTip.x, spikeTip.y, spikeTip.z]} normal={[data.dirs[spikeIdx].x, data.dirs[spikeIdx].y, data.dirs[spikeIdx].z]} name="Spike protein" tag="Binds ACE2" side="left" color={ACCENT} active={part(1)} />
          <Hotspot position={[ab.dock.x, ab.dock.y, ab.dock.z]} normal={[abDir.x, abDir.y, abDir.z]} name="Neutralizing antibody" tag="IgG · docked" side="left" color="#5cf2d8" active={part(2)} />
          <Hotspot position={[0, R + 0.7, 0.3]} name="Neutralized virion" tag="Cannot enter cells" side="left" color="#5cf2d8" active={part(3)} />
        </>
      )}
    </group>
  );
}

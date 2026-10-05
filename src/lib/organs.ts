"use client";

import * as THREE from "three";
import type { MeshPayload, OrganRequest, OrganResponse } from "@/workers/organs.worker";

export type Organs = {
  heart: THREE.BufferGeometry;
  arteries: THREE.CatmullRomCurve3[];
  veins: THREE.CatmullRomCurve3[];
  brain: THREE.BufferGeometry;
  ms: number;
};

function toGeometry(p: MeshPayload) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(p.position, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(p.normal, 3));
  g.setAttribute("aAO", new THREE.BufferAttribute(p.ao, 1));
  g.setIndex(new THREE.BufferAttribute(p.index, 1));
  g.computeBoundingSphere();
  return g;
}

const toCurve = (pts: Float32Array) => {
  const v: THREE.Vector3[] = [];
  for (let i = 0; i < pts.length; i += 3) v.push(new THREE.Vector3(pts[i], pts[i + 1], pts[i + 2]));
  return new THREE.CatmullRomCurve3(v, false, "centripetal");
};

let pending: Promise<Organs> | null = null;

/** Starts sculpting on first call; later calls share the same promise. */
export function loadOrgans(): Promise<Organs> {
  if (pending) return pending;
  pending = new Promise<Organs>((resolve, reject) => {
    const worker = new Worker(new URL("../workers/organs.worker.ts", import.meta.url), { type: "module" });
    const small = window.matchMedia("(max-width: 820px)").matches;
    worker.onmessage = (e: MessageEvent<OrganResponse>) => {
      const { heart, brain, ms } = e.data;
      const heartGeom = toGeometry(heart);
      heartGeom.setAttribute("color", new THREE.BufferAttribute(heart.color, 3));
      heartGeom.setAttribute("aLobe", new THREE.BufferAttribute(heart.region, 1));
      const brainGeom = toGeometry(brain);
      brainGeom.setAttribute("aLobe", new THREE.BufferAttribute(brain.lobe, 1));
      worker.terminate();
      resolve({
        heart: heartGeom,
        arteries: heart.arteries.map(toCurve),
        veins: heart.veins.map(toCurve),
        brain: brainGeom,
        ms,
      });
    };
    worker.onerror = (err) => {
      worker.terminate();
      reject(err);
    };
    const req: OrganRequest = small ? { heartRes: 84, brainRes: 112 } : { heartRes: 118, brainRes: 156 };
    worker.postMessage(req);
  });
  return pending;
}

"use client";

import { Html } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useRef, useState, type CSSProperties } from "react";
import * as THREE from "three";

export const CAMERA_Z = 10;
export const FOV = 32;

/** Where models sit for the current viewport: beside the copy on desktop, centred on mobile. */
export function useLayout() {
  const size = useThree((s) => s.size);
  const aspect = size.width / Math.max(1, size.height);
  const height = 2 * CAMERA_Z * Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  const width = height * aspect;
  const mobile = size.width < 820;
  return {
    mobile,
    width,
    height,
    /** Horizontal offset for a model paired with a text column. */
    sideX: mobile ? 0 : Math.min(width * 0.24, 3.6),
    /** Shrinks models on narrow screens so they fit the width. */
    fit: mobile ? Math.min(1, width / 4.4) : Math.min(1.12, Math.max(0.82, aspect / 1.6)),
    /** Vertical nudge on mobile so the model sits above the copy. */
    liftY: mobile ? height * 0.2 : 0,
  };
}

/** Re-renders only when `test` flips, so heavy children mount just around their chapter. */
export function useNear(test: () => boolean) {
  const [near, setNear] = useState(false);
  const current = useRef(false);
  useFrame(() => {
    const n = test();
    if (n !== current.current) {
      current.current = n;
      setNear(n);
    }
  });
  return near;
}

const tmpP = new THREE.Vector3();
const tmpN = new THREE.Vector3();
const tmpC = new THREE.Vector3();
const normalMatrix = new THREE.Matrix3();

type HotspotProps = {
  position: [number, number, number];
  name: string;
  tag: string;
  side?: "left" | "right";
  color?: string;
  /** Hide while the surface faces away from the camera. */
  normal?: [number, number, number];
  active: () => boolean;
};

/** A pinned label in 3D space; its reveal is pure CSS, toggled when `active` flips. */
export function Hotspot({ position, name, tag, side = "right", color, normal, active }: HotspotProps) {
  const anchor = useRef<THREE.Group>(null);
  const el = useRef<HTMLDivElement>(null);
  const on = useRef(false);

  useFrame(({ camera }) => {
    const a = anchor.current;
    if (!a || !el.current) return;
    let show = active();
    if (show && normal) {
      a.getWorldPosition(tmpP);
      normalMatrix.getNormalMatrix(a.matrixWorld);
      tmpN.set(normal[0], normal[1], normal[2]).applyMatrix3(normalMatrix).normalize();
      tmpC.copy(camera.position).sub(tmpP).normalize();
      if (tmpN.dot(tmpC) < 0.05) show = false;
    }
    if (show !== on.current) {
      on.current = show;
      el.current.classList.toggle("on", show);
    }
  });

  return (
    <group ref={anchor} position={position}>
      <Html zIndexRange={[30, 0]} style={{ pointerEvents: "none" }}>
        <div ref={el} className="hotspot" data-side={side} style={{ "--hs": color } as CSSProperties}>
          <i className="pin" />
          <i className="leader" />
          <div className="card">
            <b>{name}</b>
            <span>{tag}</span>
          </div>
        </div>
      </Html>
    </group>
  );
}

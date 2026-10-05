"use client";

import { Environment, Lightformer, PerformanceMonitor } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Bloom, ChromaticAberration, EffectComposer, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { Suspense, use, useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { loadOrgans } from "@/lib/organs";
import { store } from "@/lib/store";
import { Backdrop, Dust } from "./Atmosphere";
import { Bloodstream } from "./Bloodstream";
import { Brain } from "./Brain";
import { Cell } from "./Cell";
import { CAMERA_Z, FOV } from "./common";
import { DNA } from "./DNA";
import { Heart } from "./Heart";
import { damp } from "./patch";
import { Virus } from "./Virus";

function Rig() {
  useFrame((state, dt) => {
    const cam = state.camera as THREE.PerspectiveCamera;
    cam.position.x = damp(cam.position.x, store.pointer.x * 0.24, 2.5, dt);
    cam.position.y = damp(cam.position.y, store.pointer.y * 0.16, 2.5, dt);
    cam.lookAt(0, 0, 0);
    // A touch of lens breathing when scrolling fast.
    const kick = Math.min(Math.abs(store.velocity) * 0.04, 2.5);
    const fov = damp(cam.fov, FOV + kick, 4, dt);
    if (Math.abs(fov - cam.fov) > 0.001) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
  });
  return null;
}

function Lights() {
  return (
    <>
      <ambientLight intensity={0.12} />
      <directionalLight position={[5, 6, 8]} intensity={2.4} color="#f4fbff" />
      <directionalLight position={[-7, -2, -5]} intensity={2.2} color="#4fe6d2" />
      <directionalLight position={[-6, 4, 3]} intensity={0.9} color="#ffc2d1" />
      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={3} color="#e2f6ff" position={[0, 5, 6]} scale={[12, 3, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={1.8} color="#ffd1dc" position={[-7, 0, 3]} scale={[3, 10, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={2.4} color="#5cf2d8" position={[7, 1, -3]} scale={[4, 8, 1]} target={[0, 0, 0]} />
        <Lightformer form="ring" intensity={1.4} color="#8b7cff" position={[0, -6, 2]} scale={6} target={[0, 0, 0]} />
      </Environment>
    </>
  );
}

function Effects() {
  const small = useThree((s) => s.size.width < 820);
  const offset = useMemo(() => new THREE.Vector2(0.0006, 0.0006), []);
  return (
    <EffectComposer multisampling={small ? 0 : 4} enableNormalPass={false}>
      <Bloom mipmapBlur intensity={0.9} luminanceThreshold={0.82} luminanceSmoothing={0.3} radius={0.72} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <ChromaticAberration offset={offset} radialModulation modulationOffset={0.4} />
      <Vignette offset={0.3} darkness={0.7} />
    </EffectComposer>
  );
}

function Organs() {
  const organs = use(loadOrgans());
  return (
    <>
      <Heart organs={organs} />
      <Brain geometry={organs.brain} />
      <Ready />
    </>
  );
}

/** Compiles every shader up front, then tells the preloader the scene can be revealed. */
function Ready() {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    let cancelled = false;
    const hidden: THREE.Object3D[] = [];
    scene.traverse((o) => {
      if (!o.visible) {
        hidden.push(o);
        o.visible = true;
      }
    });
    gl.compileAsync(scene, camera)
      .catch(() => undefined)
      .finally(() => {
        hidden.forEach((o) => (o.visible = false));
        if (cancelled) return;
        requestAnimationFrame(() => {
          (window as unknown as { __helixaReady?: boolean }).__helixaReady = true;
          window.dispatchEvent(new Event("helixa:ready"));
        });
      });
    return () => {
      cancelled = true;
    };
  }, [gl, scene, camera]);
  return null;
}

export default function Scene() {
  // Start sharp; step resolution down if the GPU can't hold the frame rate, and back up when it recovers.
  const [dpr, setDpr] = useState(() => Math.min(1.6, window.devicePixelRatio || 1));
  return (
    <div className="pointer-events-none fixed inset-0 z-0" aria-hidden>
      <Canvas
        flat
        dpr={dpr}
        gl={{ antialias: false, powerPreference: "high-performance", stencil: false }}
        camera={{ fov: FOV, position: [0, 0, CAMERA_Z], near: 0.1, far: 220 }}
        onCreated={({ gl, scene }) => {
          gl.localClippingEnabled = true;
          // Fog always exists (density animates) so materials never recompile mid-scroll.
          scene.fog = new THREE.FogExp2("#16030b", 0);
        }}
      >
        <PerformanceMonitor
          bounds={() => [45, 58]}
          onDecline={() => setDpr((d) => Math.max(1, +(d - 0.3).toFixed(2)))}
          onIncline={() => setDpr((d) => Math.min(Math.min(2, window.devicePixelRatio), +(d + 0.2).toFixed(2)))}
          flipflops={4}
          onFallback={() => setDpr(1)}
        />
        <Rig />
        <Backdrop />
        <Lights />
        <Dust />
        <DNA />
        <Cell />
        <Virus />
        <Bloodstream />
        <Suspense fallback={null}>
          <Organs />
        </Suspense>
        <Effects />
      </Canvas>
    </div>
  );
}

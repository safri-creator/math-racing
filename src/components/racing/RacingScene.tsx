"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Environment, Html, PerspectiveCamera, useGLTF } from "@react-three/drei";
import { Component, Suspense, useEffect, useMemo, useRef, type ReactNode } from "react";
import * as THREE from "three";
import { useReducedMotion } from "framer-motion";
import { KTX2Loader } from "three-stdlib";

type Rider = {
  id: string;
  name: string;
  progress: number;
  color: string;
  lane: number;
  fallen?: boolean;
  rank?: number;
};
const PROGRESS_TO_TRACK_UNIT = 0.88;
const TRACK_HALF_WIDTH = 8.1;
const LANE_SPACING = 2.6;
type BikeProps = Rider & { action?: string; isPlayer?: boolean; row?: number; rank?: number; showcase?: boolean };

function Bike({ color, progress, lane, row = 0, rank = 0, name, fallen = false, action = "", isPlayer = false, showcase = false }: BikeProps) {
  const prefersReducedMotion = useReducedMotion();
  const root = useRef<THREE.Group>(null);
  const wheels = useRef<THREE.Group[]>([]);
  const rider = useRef<THREE.Group>(null);
  const boost = useRef<THREE.Mesh>(null);
  const actionStarted = useRef(0);
  const previousAction = useRef("");
  const targetZ = -Math.min(100, Math.max(0, progress)) * PROGRESS_TO_TRACK_UNIT + row * 3.4;

  useFrame((state, delta) => {
    const g = root.current;
    if (!g) return;
    if (prefersReducedMotion) {
      g.position.set((lane - 2) * LANE_SPACING, fallen ? 0.16 : 0.08, targetZ);
      g.rotation.set(0, 0, fallen ? (lane < 0 ? -1.12 : 1.12) : 0);
      if (boost.current) boost.current.visible = false;
      return;
    }
    if (action !== previousAction.current) {
      previousAction.current = action;
      actionStarted.current = state.clock.elapsedTime;
    }
    const elapsed = state.clock.elapsedTime - actionStarted.current;
    const wrong = action.includes("wrong") && elapsed < 0.9 && !fallen;
    const stunt = action.includes("atraksi") && elapsed < 1.25 && !fallen && !wrong;
    const turbo = action.includes("turbo") && elapsed < 1.1 && !fallen && !wrong;
    const speed = action.includes("kecepatan") && elapsed < 1.1 && !fallen && !wrong;
    const targetX = (lane - 2) * LANE_SPACING + (wrong ? Math.sin(elapsed * 22) * 0.22 : 0);
    g.position.x = THREE.MathUtils.damp(g.position.x, targetX, 4, delta);
    g.position.z = THREE.MathUtils.damp(g.position.z, targetZ, 2.5, delta);
    g.position.y = THREE.MathUtils.damp(g.position.y, fallen ? 0.16 : stunt ? 0.65 : 0.08 + Math.sin(state.clock.elapsedTime * 11 + lane) * 0.018, 5, delta);
    const lean = fallen ? (lane < 0 ? -1.12 : 1.12) : wrong ? Math.sin(elapsed * 22) * 0.18 : stunt ? -0.18 : turbo ? lane * -0.08 : Math.sin(state.clock.elapsedTime * 2.5 + lane) * 0.025;
    g.rotation.z = THREE.MathUtils.damp(g.rotation.z, lean, 5, delta);
    g.rotation.x = THREE.MathUtils.damp(g.rotation.x, stunt ? -0.48 : 0, 4, delta);
    if (rider.current) {
      const tuck = turbo || speed;
      rider.current.rotation.x = THREE.MathUtils.damp(rider.current.rotation.x, fallen ? 0.45 : tuck ? -0.34 : stunt ? -0.65 : -0.08, 5, delta);
      rider.current.rotation.z = THREE.MathUtils.damp(rider.current.rotation.z, fallen ? (lane < 0 ? -0.35 : 0.35) : wrong ? Math.sin(elapsed * 22) * 0.1 : lean * 0.22, 5, delta);
      rider.current.position.y = 1.34 + Math.sin(state.clock.elapsedTime * 7 + lane) * (fallen ? 0.005 : 0.014);
    }
    wheels.current.forEach((wheel) => {
      wheel.rotation.x -= delta * (fallen ? 0.4 : 7 + progress * 0.08);
    });
    if (boost.current) {
      boost.current.visible = turbo || speed;
      const pulse = 0.75 + Math.sin(state.clock.elapsedTime * 28) * 0.2;
      boost.current.scale.set(1, pulse, pulse);
    }
  });

  return (
    <group ref={root} position={[(lane - 2) * 2.6, 0.08, targetZ]} scale={showcase ? 1.48 : 1}>
      {/* MotoGP prototype: slick tires, racing rims, brakes and swingarm */}
      {[{ z: -0.98 }, { z: 0.92 }].map((wheel, i) => (
        <group key={i} position={[0, 0.38, wheel.z]} ref={(node) => { if (node) wheels.current[i] = node; }}>
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.39, 0.39, 0.24, 40]} />
            <meshStandardMaterial color="#05070b" roughness={0.96} />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.255, 0.255, 0.245, 32]} />
            <meshStandardMaterial color="#aebbd0" metalness={0.88} roughness={0.22} />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 2]} position={[0, 0, 0.126]}>
            <cylinderGeometry args={[0.19, 0.19, 0.012, 32]} />
            <meshStandardMaterial color="#68778d" metalness={0.9} roughness={0.28} />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 2]} position={[0, 0, 0.137]}>
            <torusGeometry args={[0.145, 0.018, 8, 32]} />
            <meshStandardMaterial color="#d6e1ef" metalness={0.85} />
          </mesh>
          {Array.from({ length: 8 }, (_, j) => (
            <mesh key={j} position={[0, 0.19 * Math.sin(j * Math.PI / 4), 0.145 * Math.cos(j * Math.PI / 4)]} rotation={[j * Math.PI / 4, 0, 0]}>
              <boxGeometry args={[0.018, 0.13, 0.018]} />
              <meshStandardMaterial color="#66758a" metalness={0.8} />
            </mesh>
          ))}
        </group>
      ))}
      {/* Lightweight frame, rear swingarm and racing engine */}
      <mesh position={[0, 0.68, 0.05]} rotation={[0.12, 0, 0]}>
        <boxGeometry args={[0.34, 0.38, 0.92]} />
        <meshStandardMaterial color="#303d51" metalness={0.88} roughness={0.32} />
      </mesh>
      <mesh position={[0, 0.62, 0.62]} rotation={[0.18, 0, 0]}>
        <boxGeometry args={[0.13, 0.13, 0.72]} />
        <meshStandardMaterial color="#8998aa" metalness={0.92} roughness={0.24} />
      </mesh>
      <mesh position={[0, 0.76, 0.18]}>
        <boxGeometry args={[0.46, 0.42, 0.48]} />
        <meshStandardMaterial color="#151d2b" metalness={0.8} roughness={0.3} />
      </mesh>
      {/* Sculpted aerodynamic fuel tank and one-piece MotoGP fairing */}
      <mesh position={[0, 0.96, 0.16]} rotation={[0.18, 0, 0]} scale={[0.43, 0.3, 0.66]} castShadow>
        <sphereGeometry args={[1, 32, 24]} />
        <meshStandardMaterial color={color} metalness={0.62} roughness={0.22} />
      </mesh>
      <mesh position={[0, 0.91, -0.42]} rotation={[-0.12, 0, 0]} scale={[0.42, 0.35, 0.7]} castShadow>
        <sphereGeometry args={[1, 24, 18]} />
        <meshStandardMaterial color={color} metalness={0.58} roughness={0.2} />
      </mesh>
      {/* Pointed front nose, windscreen and side winglets */}
      <mesh position={[0, 1.02, -0.86]} rotation={[-Math.PI / 2, 0, 0]} castShadow>
        <coneGeometry args={[0.34, 0.82, 5]} />
        <meshStandardMaterial color={color} metalness={0.58} roughness={0.2} />
      </mesh>
      <mesh position={[0, 1.22, -0.53]} rotation={[-0.55, 0, 0]}>
        <sphereGeometry args={[0.25, 20, 14]} />
        <meshPhysicalMaterial color="#8bdcff" transparent opacity={0.48} roughness={0.12} metalness={0.25} />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[side * 0.39, 0.91, -0.54]} rotation={[0, 0, side * -0.12]} castShadow>
            <boxGeometry args={[0.36, 0.055, 0.42]} />
            <meshStandardMaterial color={color} metalness={0.65} roughness={0.2} />
          </mesh>
          <mesh position={[side * 0.28, 0.83, -0.72]} rotation={[0, 0, side * 0.18]}>
            <boxGeometry args={[0.24, 0.035, 0.32]} />
            <meshStandardMaterial color="#101827" metalness={0.75} />
          </mesh>
          {/* inverted fork and front brake caliper */}
          <mesh position={[side * 0.13, 0.68, -0.77]} rotation={[-0.28, 0, 0]}>
            <cylinderGeometry args={[0.045, 0.055, 0.83, 12]} />
            <meshStandardMaterial color="#c2d0df" metalness={0.92} roughness={0.2} />
          </mesh>
          <mesh position={[side * 0.17, 0.43, -0.98]}>
            <boxGeometry args={[0.1, 0.17, 0.12]} />
            <meshStandardMaterial color="#e3b84e" metalness={0.75} />
          </mesh>
        </group>
      ))}
      {/* rear seat cowl, tail section and compact exhaust */}
      <mesh position={[0, 1.12, 0.62]} rotation={[0.2, 0, 0]} castShadow>
        <coneGeometry args={[0.27, 0.68, 6]} />
        <meshStandardMaterial color={color} metalness={0.6} roughness={0.22} />
      </mesh>
      <mesh position={[0.28, 0.58, 0.44]} rotation={[Math.PI / 2, 0, 0.12]}>
        <cylinderGeometry args={[0.085, 0.11, 0.55, 16]} />
        <meshStandardMaterial color="#9aa9ba" metalness={0.95} roughness={0.22} />
      </mesh>
      {/* clip-on racing handlebars and rear-view delete / race controls */}
      <mesh position={[0, 1.17, -0.68]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.035, 0.035, 0.92, 12]} />
        <meshStandardMaterial color="#aebdd0" metalness={0.92} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 0.43, 1.14, -0.69]} rotation={[0.18, 0, side * 0.12]}>
          <cylinderGeometry args={[0.045, 0.045, 0.22, 10]} />
          <meshStandardMaterial color="#111722" roughness={0.7} />
        </mesh>
      ))}
      {/* Detailed racing rider in a tucked MotoGP riding posture */}
      <group ref={rider} position={[0, 1.34, 0.02]}>
        {/* leather racing suit torso, shoulder hump and chest protector */}
        <mesh position={[0, 0.16, -0.22]} rotation={[-0.82, 0, 0]} castShadow>
          <capsuleGeometry args={[0.235, 0.5, 8, 18]} />
          <meshStandardMaterial color={color} metalness={0.12} roughness={0.72} />
        </mesh>
        <mesh position={[0, 0.35, -0.34]} rotation={[-0.82, 0, 0]}>
          <boxGeometry args={[0.32, 0.24, 0.08]} />
          <meshStandardMaterial color="#202b3c" metalness={0.35} roughness={0.62} />
        </mesh>
        <mesh position={[0, 0.28, -0.27]} rotation={[-0.82, 0, 0]}>
          <boxGeometry args={[0.16, 0.22, 0.035]} />
          <meshStandardMaterial color="#e8edf4" metalness={0.25} roughness={0.55} />
        </mesh>
        <mesh position={[0, 0.43, 0.03]} rotation={[-0.1, 0, 0]}>
          <capsuleGeometry args={[0.14, 0.24, 5, 12]} />
          <meshStandardMaterial color="#252d3b" roughness={0.8} />
        </mesh>
        {/* full-face racing helmet, visor, chin bar and crown */}
        <group position={[0, 0.54, -0.48]} rotation={[-0.16, 0, 0]}>
          <mesh castShadow>
            <sphereGeometry args={[0.225, 32, 24]} />
            <meshStandardMaterial color="#151d2b" metalness={0.48} roughness={0.23} />
          </mesh>
          <mesh position={[0, -0.105, -0.085]} rotation={[0.28, 0, 0]}>
            <boxGeometry args={[0.25, 0.13, 0.22]} />
            <meshStandardMaterial color={color} metalness={0.42} roughness={0.28} />
          </mesh>
          <mesh position={[0, 0.015, -0.185]} rotation={[0.12, 0, 0]}>
            <sphereGeometry args={[0.145, 24, 14]} />
            <meshPhysicalMaterial color="#72dfff" transparent opacity={0.78} metalness={0.62} roughness={0.1} clearcoat={1} />
          </mesh>
          <mesh position={[0, 0.205, 0.005]} rotation={[0, 0, 0]}>
            <boxGeometry args={[0.07, 0.018, 0.25]} />
            <meshStandardMaterial color="#f4f7ff" emissive="#315dff" emissiveIntensity={0.45} />
          </mesh>
          {[-1, 1].map((side) => (
            <mesh key={side} position={[side * 0.205, -0.015, 0.005]}>
              <sphereGeometry args={[0.065, 16, 12]} />
              <meshStandardMaterial color="#303b4e" metalness={0.45} />
            </mesh>
          ))}
        </group>
        {/* arms: shoulder pads, bent forearms, gauntlet gloves on clip-ons */}
        {[-1, 1].map((side) => (
          <group key={side}>
            <mesh position={[side * 0.205, 0.29, -0.27]} rotation={[-0.62, 0, side * -0.52]} castShadow>
              <capsuleGeometry args={[0.095, 0.27, 6, 12]} />
              <meshStandardMaterial color={color} roughness={0.68} />
            </mesh>
            <mesh position={[side * 0.34, 0.12, -0.48]} rotation={[-0.35, 0, side * 0.12]} castShadow>
              <capsuleGeometry args={[0.072, 0.3, 6, 12]} />
              <meshStandardMaterial color="#202b3c" roughness={0.66} />
            </mesh>
            <mesh position={[side * 0.43, 0.015, -0.67]} rotation={[0.1, 0, side * 0.18]}>
              <boxGeometry args={[0.14, 0.105, 0.15]} />
              <meshStandardMaterial color="#101722" metalness={0.28} roughness={0.65} />
            </mesh>
            {/* thigh and knee slider tucked against the tank */}
            <mesh position={[side * 0.19, -0.12, 0.12]} rotation={[0.72, 0, side * 0.32]} castShadow>
              <capsuleGeometry args={[0.105, 0.31, 6, 12]} />
              <meshStandardMaterial color={color} roughness={0.72} />
            </mesh>
            <mesh position={[side * 0.28, -0.2, 0.32]} rotation={[0.2, 0, side * 0.2]}>
              <sphereGeometry args={[0.105, 16, 12]} />
              <meshStandardMaterial color="#252d3b" metalness={0.18} roughness={0.62} />
            </mesh>
            {/* shin and armored racing boot */}
            <mesh position={[side * 0.27, -0.3, 0.43]} rotation={[0.35, 0, side * 0.12]} castShadow>
              <capsuleGeometry args={[0.075, 0.27, 6, 12]} />
              <meshStandardMaterial color="#171f2c" roughness={0.7} />
            </mesh>
            <mesh position={[side * 0.28, -0.42, 0.58]} rotation={[0.18, 0, 0]}>
              <boxGeometry args={[0.16, 0.17, 0.3]} />
              <meshStandardMaterial color="#080e18" metalness={0.32} roughness={0.58} />
            </mesh>
            <mesh position={[side * 0.36, -0.35, 0.52]}>
              <sphereGeometry args={[0.055, 12, 10]} />
              <meshStandardMaterial color="#c7d2df" metalness={0.75} />
            </mesh>
          </group>
        ))}
      </group>
      {/* headlight and boost flame */}
      <mesh position={[0, 1.02, -0.99]}>
        <sphereGeometry args={[0.12, 16, 12]} />
        <meshBasicMaterial color="#dff8ff" />
      </mesh>
      <pointLight position={[0, 1, -1.1]} color="#9deaff" intensity={3} distance={5} />
      <mesh ref={boost} position={[0, 0.68, 1.08]} rotation={[Math.PI / 2, 0, 0]} visible={false}>
        <coneGeometry args={[0.19, 1.25, 16]} />
        <meshBasicMaterial color="#20cfff" transparent opacity={0.72} />
      </mesh>
      {showcase ? <Html position={[0, 2.45, -0.18]} center>
        <div className={"mr-ref-racer-label " + (rank === 1 ? "leader" : "")}><b>{rank || "—"}</b><span>{name}</span><i><span style={{width: Math.max(0, Math.min(100, progress)) + "%"}} /></i></div>
      </Html> : <Html position={[0, 2.2, 0]} center distanceFactor={14}>
        <div className="racer-tag"><b>#{rank || "—"}</b> {isPlayer ? "ANDA · " : ""}{name}<small>{Math.round(progress)}% PROGRES</small></div>
      </Html>}
      {fallen && <Html position={[0, 2.8, 0]} center distanceFactor={14}><div className="racer-fallen">MOTOR JATUH</div></Html>}
    </group>
  );
}



function RaceSceneFallback() {
  return (
    <div className="mr-race-fallback" role="img" aria-label="Pratinjau arena balap MATH RACING">
      <div className="mr-race-fallback-sky" />
      <div className="mr-race-fallback-lights"><i /><i /><i /><i /><i /><i /></div>
      <div className="mr-race-fallback-stands">MATH RACING · GRAND PRIX · MATH RACING · GRAND PRIX</div>
      <div className="mr-race-fallback-track"><div className="mr-race-fallback-grid" /></div>
      <div className="mr-race-fallback-finish"><b>FINISH</b></div>
      <div className="mr-race-fallback-bike red">
        <svg viewBox="0 0 260 150" aria-hidden="true">
          <defs><linearGradient id="bikeRed" x2="0" y2="1"><stop stopColor="#ff647c"/><stop offset="1" stopColor="#a80e35"/></linearGradient></defs>
          <g fill="none" stroke="#080d17" strokeWidth="15"><circle cx="48" cy="112" r="28"/><circle cx="207" cy="112" r="28"/></g>
          <g fill="none" stroke="#c8d5e8" strokeWidth="4"><circle cx="48" cy="112" r="17"/><circle cx="207" cy="112" r="17"/></g>
          <path d="M48 112 93 72 150 76 207 112M93 72 116 112 48 112M150 76 170 44 207 112" fill="none" stroke="#aebed2" strokeWidth="8" strokeLinejoin="round"/>
          <path d="M84 79 Q103 47 148 58 L182 80 161 99 93 99Z" fill="url(#bikeRed)" stroke="#ff9eaf" strokeWidth="3"/>
          <path d="M142 60 Q157 33 188 44 L204 62 171 74Z" fill="#e9f3ff" opacity=".75"/>
          <path d="M104 58 Q117 22 147 28 L166 47 145 58Z" fill="#171d2b" stroke="#e4edf8" strokeWidth="3"/>
          <path d="M117 28 Q129 5 150 15 L158 33 143 43Z" fill="#0d1729" stroke="#ff405f" strokeWidth="4"/>
          <path d="M98 83 69 62 54 68 81 91" fill="#151e2d" stroke="#ff405f" strokeWidth="5"/>
          <path d="M165 42 197 38 210 45" fill="none" stroke="#d5e1f0" strokeWidth="5" strokeLinecap="round"/>
        </svg>
      </div>
      <div className="mr-race-fallback-bike blue">
        <svg viewBox="0 0 260 150" aria-hidden="true">
          <defs><linearGradient id="bikeBlue" x2="0" y2="1"><stop stopColor="#55e4ff"/><stop offset="1" stopColor="#0755c7"/></linearGradient></defs>
          <g fill="none" stroke="#080d17" strokeWidth="15"><circle cx="48" cy="112" r="28"/><circle cx="207" cy="112" r="28"/></g>
          <g fill="none" stroke="#c8d5e8" strokeWidth="4"><circle cx="48" cy="112" r="17"/><circle cx="207" cy="112" r="17"/></g>
          <path d="M48 112 93 72 150 76 207 112M93 72 116 112 48 112M150 76 170 44 207 112" fill="none" stroke="#aebed2" strokeWidth="8" strokeLinejoin="round"/>
          <path d="M84 79 Q103 47 148 58 L182 80 161 99 93 99Z" fill="url(#bikeBlue)" stroke="#9bf0ff" strokeWidth="3"/>
          <path d="M142 60 Q157 33 188 44 L204 62 171 74Z" fill="#e9f3ff" opacity=".75"/>
          <path d="M104 58 Q117 22 147 28 L166 47 145 58Z" fill="#171d2b" stroke="#e4edf8" strokeWidth="3"/>
          <path d="M117 28 Q129 5 150 15 L158 33 143 43Z" fill="#0d1729" stroke="#31cfff" strokeWidth="4"/>
          <path d="M98 83 69 62 54 68 81 91" fill="#151e2d" stroke="#31cfff" strokeWidth="5"/>
          <path d="M165 42 197 38 210 45" fill="none" stroke="#d5e1f0" strokeWidth="5" strokeLinecap="round"/>
        </svg>
      </div>
      <div className="mr-race-fallback-caption"><b>3D RACING ARENA</b><span>LIVE · RACE YOUR BRAIN</span></div>
    </div>
  );
}

class RacingCanvasBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() { return { hasError: true }; }
  render() { return this.state.hasError ? <RaceSceneFallback /> : this.props.children; }
}

class MotorcycleModelBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() { return { hasError: true }; }
  render() { return this.state.hasError ? this.props.fallback : this.props.children; }
}

function MotoGpShowcaseBike({ color, progress, lane, name, rank = 0 }: Rider) {
  const prefersReducedMotion = useReducedMotion();
  const gl = useThree((state) => state.gl);
  const { scene } = useGLTF("https://tevy.dev/models/sport-motorcycle/v1/lod0.glb", true, true, (loader) => {
    loader.setKTX2Loader(new KTX2Loader().setTranscoderPath("https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/basis/").detectSupport(gl));
  });
  const model = useMemo(() => {
    const clone = scene.clone(true);
    clone.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      node.castShadow = true; node.receiveShadow = true;
      const tint = (mat: THREE.Material) => { const copy = mat.clone(); if (copy.name.toLowerCase().includes("body")) (copy as THREE.MeshStandardMaterial).color.set(color); return copy; };
      node.material = Array.isArray(node.material) ? node.material.map(tint) : tint(node.material);
    });
    return clone;
  }, [scene, color]);
  const wheels = useMemo(() => { const found: THREE.Object3D[] = []; model.traverse((node) => { if (node.name === "wheel_F" || node.name === "wheel_R") found.push(node); }); return found; }, [model]);
  useFrame((_, delta) => { if (!prefersReducedMotion) wheels.forEach((wheel) => { wheel.rotation.x -= delta * (8 + progress * 0.08); }); });
  const x = (lane - 2) * 2.6;
  // The landing-page showcase deliberately spreads the five demo riders from
  // the foreground toward the finish so the labels and motorcycles are legible.
  const z = -15 - (Math.min(100, Math.max(0, progress)) - 40) * 1.9;
  return <group position={[x, 0.05, z]} rotation={[0, Math.PI, 0]} scale={2.2}>
    <primitive object={model} />
    <Html position={[0, 2.55, -0.12]} center>
      <div className={"mr-ref-racer-label " + (rank === 1 ? "leader" : "")}><b>{rank || "—"}</b><span>{name}</span><i><span style={{width: Math.max(0, Math.min(100, progress)) + "%"}} /></i></div>
    </Html>
    <group position={[0, 0.82, 0.08]}>
      <mesh position={[0, 0.22, -0.22]} rotation={[-0.92, 0, 0]} castShadow><capsuleGeometry args={[0.19, 0.38, 7, 16]} /><meshStandardMaterial color={color} roughness={0.68}/></mesh>
      <mesh position={[0, 0.48, -0.34]}><sphereGeometry args={[0.19, 24, 18]}/><meshStandardMaterial color="#121b2a" metalness={0.55} roughness={0.2}/></mesh>
      <mesh position={[0, 0.48, -0.505]}><sphereGeometry args={[0.115, 20, 14]}/><meshPhysicalMaterial color="#76dcff" metalness={0.7} roughness={0.08} transparent opacity={0.78} clearcoat={1}/></mesh>
      {[-1,1].map(side => <group key={side}>
        <mesh position={[side*0.22,0.2,-0.28]} rotation={[0.15,0,side*-0.78]}><capsuleGeometry args={[0.075,0.32,6,12]}/><meshStandardMaterial color={color}/></mesh>
        <mesh position={[side*0.32,0.03,-0.45]} rotation={[0.25,0,side*-0.3]}><capsuleGeometry args={[0.055,0.12,5,10]}/><meshStandardMaterial color="#151b27"/></mesh>
        <mesh position={[side*0.18,-0.12,0.22]} rotation={[0.2,0,side*0.48]}><capsuleGeometry args={[0.09,0.3,6,12]}/><meshStandardMaterial color={color}/></mesh>
        <mesh position={[side*0.2,-0.29,-0.02]}><boxGeometry args={[0.13,0.12,0.24]}/><meshStandardMaterial color="#111722"/></mesh>
      </group>)}
      <mesh position={[0,0.02,0.03]} rotation={[-0.45,0,0]}><capsuleGeometry args={[0.18,0.24,6,12]}/><meshStandardMaterial color="#171e2b"/></mesh>
    </group>
  </group>;
}



function ArenaSky() {
  const geometry = useMemo(() => {
    const sky = new THREE.SphereGeometry(150, 128, 64);
    const position = sky.attributes.position;
    const colors: number[] = [];
    const stops = [
      { at: 0.34, color: new THREE.Color("#070d2a") },
      { at: 0.48, color: new THREE.Color("#20245b") },
      { at: 0.57, color: new THREE.Color("#71316f") },
      { at: 0.64, color: new THREE.Color("#df527e") },
      { at: 0.69, color: new THREE.Color("#ff9b58") },
      { at: 0.74, color: new THREE.Color("#63306e") },
      { at: 1, color: new THREE.Color("#080d2c") },
    ];
    for (let i = 0; i < position.count; i++) {
      const t = (position.getY(i) / 150 + 1) / 2;
      let lower = stops[0], upper = stops[stops.length - 1];
      for (let j = 0; j < stops.length - 1; j++) if (t >= stops[j].at && t <= stops[j + 1].at) { lower = stops[j]; upper = stops[j + 1]; break; }
      const mix = THREE.MathUtils.clamp((t - lower.at) / Math.max(0.001, upper.at - lower.at), 0, 1);
      const color = lower.color.clone().lerp(upper.color, mix);
      // Layered procedural cloud bands give the stadium the purple-magenta
      // championship sunset from the reference without loading an HDR image.
      const azimuth = Math.atan2(position.getZ(i), position.getX(i));
      const cloudNoise =
        Math.sin(azimuth * 11.5 + t * 26) * Math.cos(azimuth * 3.2 - t * 13) * 0.58 +
        Math.sin(azimuth * 24 + t * 51) * 0.24 +
        Math.cos(azimuth * 5.4 + t * 68) * 0.18;
      const cloudBand = Math.exp(-Math.pow((t - 0.67) / 0.19, 2));
      const cloud = THREE.MathUtils.smoothstep(cloudNoise, 0.08, 0.72) * cloudBand;
      const cloudColor = new THREE.Color(t > 0.66 ? "#5141bd" : "#f044a1");
      color.lerp(cloudColor, cloud * 0.72);
      const duskGlow = Math.exp(-Math.pow((t - 0.59) / 0.075, 2));
      color.lerp(new THREE.Color("#ff8d64"), duskGlow * 0.12);
      colors.push(color.r, color.g, color.b);
    }
    sky.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    return sky;
  }, []);
  return <mesh geometry={geometry} position={[0, 0, -35]} renderOrder={-10}>
    <meshBasicMaterial vertexColors side={THREE.BackSide} depthWrite={false} fog={false} />
  </mesh>;
}

function StadiumCrowd() {
  const bodies = useRef<THREE.InstancedMesh>(null);
  const heads = useRef<THREE.InstancedMesh>(null);
  const people = useMemo(() => {
    const palette = ["#e7f2ff", "#ff405f", "#13c9ff", "#ffc34d", "#a66cff", "#38e58c", "#f3a0c4"];
    const result: { x:number; y:number; z:number; color:string; lean:number }[] = [];
    for (let segment = 0; segment < 18; segment++) for (const side of [-1, 1]) {
      for (let row = 0; row < 5; row++) for (let col = 0; col < 11; col++) {
        const seed = segment * 127 + row * 29 + col * 13 + (side > 0 ? 7 : 0);
        result.push({
          x: side * 11.4 + (col - 5) * 0.36,
          y: 0.92 + row * 0.42 + ((seed % 5) * 0.025),
          z: 7 - segment * 4.7 - 1.45 + row * 0.45 + ((seed % 7) * 0.035),
          color: palette[seed % palette.length],
          lean: side * -0.1,
        });
      }
    }
    return result;
  }, []);
  useEffect(() => {
    if (!bodies.current || !heads.current) return;
    const body = new THREE.Object3D(), head = new THREE.Object3D();
    people.forEach((p, i) => {
      body.position.set(p.x, p.y, p.z); body.rotation.set(0, p.lean, 0); body.scale.set(1, 1 + (i % 3) * 0.08, 1); body.updateMatrix();
      bodies.current!.setMatrixAt(i, body.matrix); bodies.current!.setColorAt(i, new THREE.Color(p.color));
      head.position.set(p.x, p.y + 0.29, p.z - (p.lean > 0 ? 0.035 : -0.035)); head.scale.setScalar(0.12); head.updateMatrix();
      heads.current!.setMatrixAt(i, head.matrix); heads.current!.setColorAt(i, new THREE.Color(i % 5 === 0 ? "#f3c8a8" : "#cbd8ec"));
    });
    bodies.current.instanceMatrix.needsUpdate = true; heads.current.instanceMatrix.needsUpdate = true;
    if (bodies.current.instanceColor) bodies.current.instanceColor.needsUpdate = true;
    if (heads.current.instanceColor) heads.current.instanceColor.needsUpdate = true;
  }, [people]);
  return <>
    <instancedMesh ref={bodies} args={[undefined, undefined, people.length]} castShadow>
      <capsuleGeometry args={[0.105, 0.28, 3, 7]} />
      <meshStandardMaterial roughness={0.78} metalness={0.05} />
    </instancedMesh>
    <instancedMesh ref={heads} args={[undefined, undefined, people.length]} castShadow>
      <sphereGeometry args={[1, 8, 6]} />
      <meshStandardMaterial roughness={0.82} />
    </instancedMesh>
  </>;
}

function Track() {
  const dashes = useMemo(() => Array.from({ length: 72 }, (_, i) => i), []);
  const lights = useMemo(() => Array.from({ length: 34 }, (_, i) => i), []);
  const grandstandRows = useMemo(() => Array.from({ length: 18 }, (_, i) => i), []);
  return (
    <group>
      <ArenaSky />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.16, -24]} receiveShadow>
        <planeGeometry args={[180, 220]} />
        <meshStandardMaterial color="#080d19" roughness={0.95} />
      </mesh>
      <mesh position={[0, -0.04, -25]} receiveShadow>
        <boxGeometry args={[TRACK_HALF_WIDTH * 2, 0.22, 150]} />
        <meshStandardMaterial color="#343a43" roughness={0.98} metalness={0.015} />
      </mesh>
      <mesh position={[0, 0.075, -25]} receiveShadow>
        <boxGeometry args={[5.2, 0.008, 145]} />
        <meshStandardMaterial color="#252b34" roughness={1} transparent opacity={0.56} />
      </mesh>
      {Array.from({ length: 150 }, (_, i) => {
        const x = (((i * 37) % 145) / 145 - 0.5) * 15.2;
        const z = 46 - ((i * 53) % 148);
        return <mesh key={"asphalt-grain-" + i} position={[x, 0.076, z]} rotation={[-Math.PI / 2, 0, (i % 7) * 0.2]}>
          <planeGeometry args={[0.08 + (i % 3) * 0.035, 0.018 + (i % 4) * 0.008]} />
          <meshBasicMaterial color={i % 2 ? "#737b84" : "#111820"} transparent opacity={0.22} />
        </mesh>;
      })}
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[side * 7.45, 0.035, -25]}>
            <boxGeometry args={[1.05, 0.08, 150]} />
            <meshStandardMaterial color="#e8e8e8" roughness={0.85} />
          </mesh>
          {Array.from({ length: 75 }, (_, i) => (
            <mesh key={"kerb-" + i} position={[side * 7.45, 0.083, 48 - i * 1.98]}>
              <boxGeometry args={[1.05, 0.035, 0.99]} />
              <meshStandardMaterial color={i % 2 ? "#d52d43" : "#f1f2f3"} roughness={0.82} />
            </mesh>
          ))}
          <mesh position={[side * 5.15, 0.02, -25]}>
            <boxGeometry args={[0.12, 0.045, 150]} />
            <meshStandardMaterial color="#f4f6f8" roughness={0.85} />
          </mesh>
          <mesh position={[side * 2.65, 0.085, -25]}>
            <boxGeometry args={[0.045, 0.025, 150]} />
            <meshStandardMaterial color="#e8edf4" roughness={0.9} />
          </mesh>
          <mesh position={[side * 8.55, 0.72, -25]}>
            <boxGeometry args={[0.28, 1.35, 150]} />
            <meshStandardMaterial color="#aeb8c3" metalness={0.72} roughness={0.34} />
          </mesh>
          <mesh position={[side * 8.55, 1.43, -25]}>
            <boxGeometry args={[0.34, 0.09, 150]} />
            <meshStandardMaterial color="#e2e8ef" metalness={0.8} roughness={0.24} />
          </mesh>
          {Array.from({ length: 31 }, (_, i) => (
            <group key={"fence-" + side + "-" + i} position={[side * 8.75, 2.2, 47 - i * 4.8]}>
              <mesh><boxGeometry args={[0.08, 2.0, 0.08]} /><meshStandardMaterial color="#738296" metalness={0.78} /></mesh>
              <mesh position={[0, 0.72, 0]}><boxGeometry args={[0.045, 0.035, 4.8]} /><meshStandardMaterial color="#9ba8b8" metalness={0.75} /></mesh>
            </group>
          ))}
        </group>
      ))}
      {/* Long colored light reflections on the wet asphalt */}
      {[
        {x:-3.6,z:0,color:"#d52cff",w:0.12},
        {x:-2.4,z:-5,color:"#ffbd26",w:0.1},
        {x:2.1,z:-10,color:"#17eaff",w:0.12},
        {x:3.6,z:-16,color:"#23ff78",w:0.1},
        {x:-4.6,z:-22,color:"#147bff",w:0.1},
      ].map((streak,i)=><mesh key={"reflection-"+i} position={[streak.x,0.092,streak.z]} rotation={[-Math.PI/2,0,(i%2?0.035:-0.035)]}>
        <planeGeometry args={[streak.w,66-i*5]}/><meshBasicMaterial color={streak.color} transparent opacity={0.28} depthWrite={false}/>
      </mesh>)}
      <mesh position={[0, 0.09, -25]}>
        <boxGeometry args={[0.07, 0.04, 150]} />
        <meshStandardMaterial color="#ffd35a" emissive="#ffc13b" emissiveIntensity={0.6} />
      </mesh>
      {dashes.map((i) => (
        <mesh key={i} position={[0, 0.095, 12 - i * 1.9]}>
          <boxGeometry args={[0.1, 0.035, 0.95]} />
          <meshStandardMaterial color="#dce8fa" emissive="#dce8fa" emissiveIntensity={0.15} />
        </mesh>
      ))}
      {/* start grid and finish gantry */}
      <group position={[0, 0.12, 7]}>
        {Array.from({ length: 16 }, (_, i) => (
          <mesh key={i} position={[(i % 8) * 1.25 - 4.375, 0, Math.floor(i / 8) * 0.48]}>
            <boxGeometry args={[0.62, 0.035, 0.24]} />
            <meshBasicMaterial color={(i + Math.floor(i / 8)) % 2 ? "#111827" : "#f5f8ff"} />
          </mesh>
        ))}
      </group>
      <group position={[0, 0, -86]}>
        {/* Broad portal silhouette with luminous amber outer frame */}
        <mesh position={[0, 9.15, -0.12]}><boxGeometry args={[18.4, 1.7, 1.02]} /><meshStandardMaterial color="#ff9c25" emissive="#ff7a12" emissiveIntensity={2.8} metalness={0.45} /></mesh>
        <mesh position={[0, 9.15, 0.48]}><boxGeometry args={[17.2, 1.2, 0.16]} /><meshStandardMaterial color="#071b42" emissive="#123d8a" emissiveIntensity={0.85} metalness={0.55} /></mesh>
        {[-1, 1].map((side) => <group key={side}>
          <mesh position={[side * 8.25, 4.7, -0.12]}><boxGeometry args={[0.82, 9.4, 1.02]} /><meshStandardMaterial color="#ff9c25" emissive="#ff7415" emissiveIntensity={2.2} metalness={0.5} /></mesh>
          <mesh position={[side * 8.25, 4.7, 0.48]}><boxGeometry args={[0.5, 9.0, 0.16]} /><meshStandardMaterial color="#09204a" emissive="#117dff" emissiveIntensity={1.1} /></mesh>
          <mesh position={[side * 6.2, 9.65, -0.1]} rotation={[0,0,side * -0.17]}><boxGeometry args={[3.3,0.28,0.85]}/><meshStandardMaterial color="#ffb52f" emissive="#ff8a16" emissiveIntensity={2.5}/></mesh>
        </group>)}
        {Array.from({length:18},(_,i)=><mesh key={"finish-check-"+i} position={[(i-8.5)*0.82,9.15,0.59]}>
          <boxGeometry args={[0.64,0.52,0.09]}/><meshBasicMaterial color={i%2===Math.floor(i/9)%2?"#f5f7ff":"#07101f"}/>
        </mesh>)}
        <Html position={[0, 9.18, 0.7]} center><div className="racer-finish mr-ref-finish-banner">FINISH</div></Html>
      </group>
      {/* stadium grandstands and LED boards */}
      {lights.map((i) => {
        const side = i % 2 === 0 ? -1 : 1;
        const row = Math.floor(i / 2);
        return (
          <group key={i} position={[side * (8 + (row % 3) * 0.35), 0, 8 - row * 4.3]}>
            <mesh position={[0, 1.2, 0]} rotation={[0, side * 0.08, 0]}>
              <boxGeometry args={[1.8, 2.4, 0.55]} />
              <meshStandardMaterial color="#111b34" metalness={0.35} roughness={0.7} />
            </mesh>
            <mesh position={[0, 2.55, 0]}>
              <boxGeometry args={[1.45, 0.13, 0.16]} />
              <meshStandardMaterial color={row % 2 ? "#26dfff" : "#a45cff"} emissive={row % 2 ? "#087dff" : "#792cff"} emissiveIntensity={2.5} />
            </mesh>
            <pointLight position={[0, 2.4, 0]} color={row % 2 ? "#16bfff" : "#8a35ff"} intensity={1.2} distance={7} />
          </group>
        );
      })}

      {/* LED cyan chevrons along both track barriers */}
      {Array.from({length:16},(_,i)=>[-1,1].map(side=><group key={"arrow-"+i+"-"+side} position={[side*7.95,1.28,27-i*7.1]}>
        <mesh position={[-0.16,0,0]} rotation={[0,0,-Math.PI/4]}><boxGeometry args={[0.16,0.78,0.12]}/><meshStandardMaterial color="#16dfff" emissive="#00bfff" emissiveIntensity={3.1}/></mesh>
        <mesh position={[0.16,0,0]} rotation={[0,0,Math.PI/4]}><boxGeometry args={[0.16,0.78,0.12]}/><meshStandardMaterial color="#16dfff" emissive="#00bfff" emissiveIntensity={3.1}/></mesh>
      </group>))}
      <StadiumCrowd />
      {/* Grandstands with illuminated seating and crowd silhouettes */}
      {grandstandRows.map((i) => [-1, 1].map((side) => (
        <group key={`stand-${i}-${side}`} position={[side * 11.4, 0, 7 - i * 4.7]}>
          <mesh position={[0, 0.3, 0]} rotation={[0, 0, side * -0.08]}>
            <boxGeometry args={[4.4, 0.6, 4.3]} />
            <meshStandardMaterial color="#101a31" metalness={0.22} roughness={0.82} />
          </mesh>
          {[0, 1, 2, 3].map((row) => (
            <mesh key={row} position={[0, 0.9 + row * 0.42, -1.35 + row * 0.55]}>
              <boxGeometry args={[4.15, 0.12, 0.32]} />
              <meshStandardMaterial color={row % 2 ? "#182c50" : "#243a62"} emissive={row % 2 ? "#123c70" : "#532c88"} emissiveIntensity={0.22} />
            </mesh>
          ))}
          <mesh position={[0, 3.15, 1.95]}>
            <boxGeometry args={[4.5, 0.16, 0.18]} />
            <meshStandardMaterial color={i % 2 ? "#28dfff" : "#b35cff"} emissive={i % 2 ? "#079fff" : "#8a32ff"} emissiveIntensity={2.2} />
          </mesh>
        </group>
      )))}
      {/* Distant low-poly hills keep the circuit from appearing as a floating strip */}
      {[-1, 1].map((side) => (
        <group key={`hills-${side}`}>
          {[0, 1, 2, 3, 4].map((i) => (
            <mesh key={i} position={[side * (24 + (i % 2) * 7), 1.8 + (i % 3), -18 - i * 19]} scale={[1.8 + (i % 2) * 0.5, 1.5 + (i % 3) * 0.45, 2.8]}>
              <coneGeometry args={[3.8, 8, 5]} />
              <meshStandardMaterial color={i % 2 ? "#101c39" : "#17264a"} roughness={1} />
            </mesh>
          ))}
        </group>
      ))}
      {/* Floodlight pylons and overhead race lighting */}
      {[-1, 1].map((side) => Array.from({ length: 7 }, (_, i) => (
        <group key={`flood-${side}-${i}`} position={[side * 13.9, 0, 2 - i * 12]}>
          <mesh position={[0, 4.1, 0]}>
            <boxGeometry args={[0.22, 8.2, 0.22]} />
            <meshStandardMaterial color="#536783" metalness={0.8} />
          </mesh>
          <mesh position={[-side * 0.7, 8.1, 0]}>
            <boxGeometry args={[2.1, 0.22, 0.55]} />
            <meshStandardMaterial color="#1b2b4b" emissive="#1c4c87" emissiveIntensity={0.7} />
          </mesh>
          {Array.from({ length: 4 }, (_, lamp) => (
            <mesh key={lamp} position={[-side * 0.25 - lamp * 0.28, 7.92, 0.04]}>
              <boxGeometry args={[0.18, 0.08, 0.32]} />
              <meshBasicMaterial color="#c8f3ff" />
            </mesh>
          ))}
          <pointLight position={[-side * 0.7, 7.7, 0]} color={i % 2 ? "#45cfff" : "#a65cff"} intensity={5} distance={16} />
        </group>
      )))}
      {/* Championship flags above the grandstands */}
      {Array.from({length:12},(_,i)=>[-1,1].map(side=><group key={"stadium-flag-"+i+"-"+side} position={[side*13.6,5.35,13-i*12.5]}>
        <mesh position={[0,0.75,0]}><cylinderGeometry args={[0.035,0.045,1.5,8]}/><meshStandardMaterial color="#c9d6e8" metalness={0.82}/></mesh>
        <mesh position={[side*0.48,1.18,0]}><planeGeometry args={[0.96,0.56]}/><meshStandardMaterial color={i%3===0?"#f6f8ff":i%3===1?"#e72c49":"#08234f"} side={THREE.DoubleSide} emissive={i%3===1?"#4a0715":"#07152b"} emissiveIntensity={0.25}/></mesh>
        <mesh position={[side*0.48,1.18,0.012]}><planeGeometry args={[0.82,0.42]}/><meshBasicMaterial color={i%3===0?"#e52a47":i%3===1?"#f4f7ff":"#ffd33f"} side={THREE.DoubleSide}/></mesh>
      </group>))}
      {/* Large illuminated circuit identity boards */}
      {[-1, 1].map((side) => (
        <group key={`billboard-${side}`} position={[side * 9.1, 3.1, -35]} rotation={[0, side * -0.18, 0]}>
          <mesh><boxGeometry args={[0.22, 3.2, 7.8]} /><meshStandardMaterial color="#08142c" emissive="#123f7b" emissiveIntensity={0.55} /></mesh>
          <Html position={[side * -0.14, 0, 0]} center rotation={[0, side * -Math.PI / 2, 0]} transform>
            <div className="racer-finish" style={{fontSize: "12px", letterSpacing: "2px"}}>MATH RACING</div>
          </Html>
        </group>
      ))}
    </group>
  );
}

function CameraRig({ riders, showcase = false }: { riders: Rider[]; showcase?: boolean }) {
  const prefersReducedMotion = useReducedMotion();
  useFrame((state, delta) => {
    if (showcase) {
      const cameraTarget = new THREE.Vector3(0, 7.0, 21);
      const lookTarget = new THREE.Vector3(0, 1.0, -34);
      if (prefersReducedMotion) state.camera.position.copy(cameraTarget);
      else state.camera.position.lerp(cameraTarget, 1 - Math.exp(-delta * 2.2));
      state.camera.lookAt(lookTarget);
      return;
    }
    const leader = riders.reduce((best, item) => item.progress > best.progress ? item : best, riders[0]);
    const z = leader ? -Math.min(100, Math.max(0, leader.progress)) * PROGRESS_TO_TRACK_UNIT : 0;
    const target = new THREE.Vector3(0, 7.2, z + 15);
    if (prefersReducedMotion) state.camera.position.copy(target);
    else state.camera.position.lerp(target, 1 - Math.exp(-delta * 1.5));
    state.camera.lookAt(0, 1.15, z - 7);
  });
  return null;
}

export default function RacingScene({
  riders = [],
  className = "",
  action = "",
  playerId,
  showcase = false,
}: {
  riders?: Rider[];
  className?: string;
  action?: string;
  playerId?: string;
  showcase?: boolean;
}) {
  const defaults = riders.length ? riders : [
    { id: "demo-1", name: "Pembalap 01", progress: 8, color: "#ff315a", lane: 1 },
    { id: "demo-2", name: "Pembalap 02", progress: 5, color: "#20baff", lane: 3 },
  ];
  return (
    <div className={`racing-canvas ${className}`}>
      <RacingCanvasBoundary>
        <Canvas shadows dpr={showcase ? [1, 1.25] : [1, 1.6]} gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }} camera={{ position: showcase ? [0, 7.0, 21] : [0, 11.5, 25], fov: showcase ? 30 : 60 }}>
          <fog attach="fog" args={["#060b18", 35, 125]} />
          <ambientLight intensity={0.85} />
          <hemisphereLight args={["#a9d7ff", "#11152b", 1.1]} />
          <directionalLight position={[8, 18, 10]} intensity={2.2} castShadow shadow-mapSize={[1024, 1024]} />
          <pointLight position={[-10, 8, -25]} color="#248bff" intensity={65} distance={60} />
          <pointLight position={[10, 8, -35]} color="#a22dff" intensity={60} distance={60} />
          {/* Keep the core arena synchronous: optional HDR environment/model downloads
              must never suspend the entire track and leave a blank canvas. */}
          <PerspectiveCamera makeDefault position={showcase ? [0, 7.0, 21] : [0, 11.5, 25]} fov={showcase ? 30 : 60} />
          <Track />
          {defaults.map((r) => showcase ? (
            <MotorcycleModelBoundary key={r.id} fallback={<Bike {...r} showcase />}>
              <Suspense fallback={<Bike {...r} showcase />}>
                <MotoGpShowcaseBike {...r} />
              </Suspense>
            </MotorcycleModelBoundary>
          ) : <Bike key={r.id} {...r} rank={r.rank} action={r.id === playerId ? action : ""} isPlayer={r.id === playerId} />)}
          <CameraRig riders={defaults} showcase={showcase} />
          <ContactShadows position={[0, -0.02, 0]} opacity={0.38} blur={2.8} scale={45} />
          {!showcase && <Suspense fallback={null}><Environment preset="night" /></Suspense>}
        </Canvas>
      </RacingCanvasBoundary>
    </div>
  );
}

import React, { Suspense, useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Html, PerspectiveCamera, ContactShadows, Environment } from "@react-three/drei";
import * as THREE from "three";

const COLORS = ["#f97316", "#38bdf8", "#a3e635", "#c084fc", "#fb7185", "#facc15"];

function Wheel({ position, spin = 0 }) {
  const ref = useRef();
  useFrame((_, delta) => { if (ref.current) ref.current.rotation.x -= delta * (4 + spin * 8); });
  return <group ref={ref} position={position}>
    <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
      <cylinderGeometry args={[0.34, 0.34, 0.16, 24]} />
      <meshStandardMaterial color="#10151e" roughness={0.88} />
    </mesh>
    <mesh rotation={[0, 0, Math.PI / 2]}>
      <cylinderGeometry args={[0.19, 0.19, 0.18, 20]} />
      <meshStandardMaterial color="#aeb8c6" metalness={0.8} roughness={0.25} />
    </mesh>
    <mesh rotation={[0, 0, Math.PI / 2]}>
      <cylinderGeometry args={[0.055, 0.055, 0.2, 12]} />
      <meshStandardMaterial color="#e2e8f0" metalness={0.7} />
    </mesh>
  </group>;
}

function Motorcycle({ color = "#f97316", boost = false, crashed = false }) {
  const bike = useRef();
  const rider = useRef();
  useFrame((state, delta) => {
    if (!bike.current) return;
    const t = state.clock.elapsedTime;
    bike.current.position.y = Math.sin(t * 9) * 0.018;
    bike.current.rotation.z = THREE.MathUtils.damp(bike.current.rotation.z, crashed ? -0.95 : (boost ? -0.07 : 0), 5, delta);
    if (rider.current) rider.current.rotation.x = THREE.MathUtils.damp(rider.current.rotation.x, boost ? -0.2 : -0.08, 4, delta);
  });
  return <group ref={bike}>
    <Wheel position={[0, 0.36, -0.72]} spin={boost ? 1 : 0} />
    <Wheel position={[0, 0.36, 0.72]} spin={boost ? 1 : 0} />
    <mesh position={[0, 0.66, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
      <capsuleGeometry args={[0.17, 0.68, 5, 10]} />
      <meshStandardMaterial color={color} metalness={0.48} roughness={0.3} />
    </mesh>
    <mesh position={[0, 0.91, -0.12]} castShadow>
      <boxGeometry args={[0.34, 0.19, 0.52]} />
      <meshStandardMaterial color="#111827" metalness={0.55} roughness={0.28} />
    </mesh>
    <mesh position={[0, 0.78, 0.43]} rotation={[0.18, 0, 0]} castShadow>
      <boxGeometry args={[0.36, 0.12, 0.3]} />
      <meshStandardMaterial color="#0b1220" roughness={0.35} />
    </mesh>
    <mesh position={[0, 0.8, -0.78]} rotation={[Math.PI / 2, 0, 0]}>
      <coneGeometry args={[0.14, 0.28, 16]} />
      <meshStandardMaterial color="#f8fafc" emissive="#f8fafc" emissiveIntensity={0.8} />
    </mesh>
    <group ref={rider} position={[0, 1.12, -0.02]}>
      <mesh position={[0, 0.24, -0.04]} rotation={[0.45, 0, 0]} castShadow>
        <capsuleGeometry args={[0.19, 0.42, 5, 10]} />
        <meshStandardMaterial color="#202c42" roughness={0.72} />
      </mesh>
      <mesh position={[0, 0.62, 0.04]} castShadow>
        <sphereGeometry args={[0.19, 20, 16]} />
        <meshStandardMaterial color={color} metalness={0.28} roughness={0.25} />
      </mesh>
      <mesh position={[0, 0.62, 0.19]} scale={[0.14, 0.075, 0.045]}>
        <sphereGeometry args={[1, 16, 12]} />
        <meshStandardMaterial color="#07111f" metalness={0.6} roughness={0.12} />
      </mesh>
      {[-1, 1].map(side => <mesh key={side} position={[side * 0.22, 0.12, -0.2]} rotation={[0.65, 0, side * -0.45]}>
        <capsuleGeometry args={[0.065, 0.34, 4, 8]} />
        <meshStandardMaterial color="#303b4d" />
      </mesh>)}
    </group>
    {boost && <pointLight position={[0, 0.5, 1.05]} color="#38bdf8" intensity={2.2} distance={3} />}
    {crashed && <mesh position={[0, 0.12, 0]} rotation={[0, 0, -0.4]}>
      <torusGeometry args={[0.72, 0.045, 8, 24]} />
      <meshBasicMaterial color="#fb7185" />
    </mesh>}
  </group>;
}

function Track({ x, accent }) {
  const dashes = useMemo(() => Array.from({ length: 24 }, (_, i) => i), []);
  return <group position={[x, 0, 0]}>
    <mesh position={[0, -0.16, -23]} receiveShadow>
      <boxGeometry args={[5.5, 0.3, 68]} />
      <meshStandardMaterial color="#222b39" roughness={0.96} />
    </mesh>
    <mesh position={[0, 0.005, -23]} receiveShadow>
      <boxGeometry args={[5.05, 0.04, 67.5]} />
      <meshStandardMaterial color="#3a4656" roughness={0.92} />
    </mesh>
    {[-2.45, 2.45].map((edge, i) => <mesh key={i} position={[edge, 0.06, -23]}>
      <boxGeometry args={[0.12, 0.12, 67.5]} />
      <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.35} />
    </mesh>)}
    {dashes.map(i => <mesh key={i} position={[0, 0.045, 9 - i * 2.8]}>
      <boxGeometry args={[0.09, 0.025, 1.25]} />
      <meshStandardMaterial color="#e2e8f0" />
    </mesh>)}
    <mesh position={[0, 0.08, 8.5]}>
      <boxGeometry args={[5.1, 0.035, 0.35]} />
      <meshStandardMaterial color="#f8fafc" />
    </mesh>
    <mesh position={[0, 0.08, -56.5]}>
      <boxGeometry args={[5.1, 0.035, 0.65]} />
      <meshStandardMaterial color="#facc15" emissive="#facc15" emissiveIntensity={0.45} />
    </mesh>
    <Html position={[0, 0.3, 10]} center distanceFactor={15}>
      <div style={{ color: "white", background: accent, padding: "4px 12px", borderRadius: 7, font: "900 11px Inter, sans-serif", whiteSpace: "nowrap" }}>TRACK {x < 0 ? "A" : "B"}</div>
    </Html>
  </group>;
}

function Stadium() {
  const seats = useMemo(() => Array.from({ length: 16 }, (_, i) => i), []);
  return <group>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.42, -22]}>
      <planeGeometry args={[100, 100]} />
      <meshStandardMaterial color="#101b2c" roughness={1} />
    </mesh>
    {[-1, 1].map(side => <group key={side} position={[side * 12, 0, -22]}>
      {seats.map(i => <group key={i} position={[0, 0, -53 + i * 4]}>
        <mesh position={[0, 1.1, 0]} rotation={[0, 0, side * 0.12]} castShadow>
          <boxGeometry args={[7, 2.2, 3.8]} />
          <meshStandardMaterial color={i % 2 ? "#253954" : "#344b69"} roughness={0.9} />
        </mesh>
        <mesh position={[side * -0.1, 2.3, 0]}>
          <boxGeometry args={[6.8, 0.12, 3.7]} />
          <meshStandardMaterial color={i % 3 ? "#38bdf8" : "#f97316"} emissive={i % 3 ? "#38bdf8" : "#f97316"} emissiveIntensity={0.18} />
        </mesh>
      </group>)}
    </group>)}
    <mesh position={[0, 5.2, -55]}>
      <boxGeometry args={[13, 2.2, 0.8]} />
      <meshStandardMaterial color="#111827" metalness={0.45} />
    </mesh>
    <Html position={[0, 5.2, -54.5]} center distanceFactor={20}>
      <div style={{ color: "#facc15", font: "900 22px Orbitron, sans-serif", letterSpacing: 3, textShadow: "0 2px 8px #000" }}>MATH RACING</div>
    </Html>
  </group>;
}

function Racer({ racer, index, isSelf, boost }) {
  const progress = Math.max(0, Math.min(100, Number(racer.progress) || 0));
  const stableKey = String(racer.id || racer.name || index);
  const stableHash = Array.from(stableKey).reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 7);
  const lane = stableHash % 2;
  const offset = ((stableHash % 10000) / 9999 - 0.5) * 3.4;
  const x = (lane === 0 ? -3.15 : 3.15) + offset;
  const z = 8 - progress * 0.64;
  const crashed = racer.status === "disqualified";
  const color = racer.color || COLORS[index % COLORS.length];
  return <group position={[x, 0, z]}>
    <Motorcycle color={color} boost={boost && isSelf} crashed={crashed} />
    <Html position={[0, 2.2, 0]} center distanceFactor={13} occlude={false}>
      <div style={{ minWidth: 82, textAlign: "center", padding: "4px 7px", borderRadius: 7, background: isSelf ? "#075985" : "rgba(8,15,30,.88)", border: isSelf ? "1px solid #7dd3fc" : "1px solid #64748b", color: "white", font: "800 10px Inter, sans-serif", whiteSpace: "nowrap" }}>
        {String(racer.name || "PEMBALAP").slice(0, 20)}<br />
        <span style={{ color: crashed ? "#fda4af" : "#fde68a" }}>{crashed ? "DNF" : Math.round(progress) + "%"}</span>
      </div>
    </Html>
  </group>;
}

function Scene({ racers, playerId, boost }) {
  return <>
    <PerspectiveCamera makeDefault position={[0, 18, 33]} rotation={[-0.3, 0, 0]} fov={48} near={0.1} far={180} />
    <color attach="background" args={["#071426"]} />
    <fog attach="fog" args={["#0b1b30", 55, 115]} />
    <ambientLight intensity={1.15} />
    <hemisphereLight args={["#dbeafe", "#182235", 0.8]} />
    <directionalLight position={[8, 18, 10]} intensity={2.2} castShadow shadow-mapSize-width={1024} shadow-mapSize-height={1024} />
    <pointLight position={[-10, 12, -20]} color="#38bdf8" intensity={35} distance={55} />
    <pointLight position={[10, 12, -20]} color="#fb923c" intensity={30} distance={55} />
    <Stadium />
    <Track x={-3.15} accent="#38bdf8" />
    <Track x={3.15} accent="#f97316" />
    {racers.map((r, i) => <Racer key={r.id || r.name || i} racer={r} index={i} isSelf={r.id === playerId} boost={boost} />)}
    <ContactShadows position={[0, -0.19, -20]} opacity={0.32} scale={35} blur={2.8} far={18} />
  </>;
}

export default function Race3D({ boost = false, height = "100%", className = "", players = [], player = null, playerId = null, progress = 0 }) {
  const racers = players.length ? players : (player ? [player] : (playerId ? [{ id: playerId, name: "ANDA", progress }] : []));
  return <div className={className} style={{ width: "100%", height, minHeight: 320, overflow: "hidden", borderRadius: 18, background: "#071426", position: "relative" }}>
    <Canvas
      dpr={[1, 1.5]}
      shadows
      gl={{ antialias: true, powerPreference: "high-performance", alpha: false }}
      camera={{ position: [0, 18, 33], fov: 48 }}
      fallback={<div style={{ padding: 24, color: "white", textAlign: "center" }}>Perangkat ini tidak mendukung WebGL. Gunakan browser terbaru dengan akselerasi grafis aktif.</div>}
    >
      <Suspense fallback={null}>
        <Scene racers={racers} playerId={playerId} boost={boost} />
      </Suspense>
    </Canvas>
    <div style={{ position: "absolute", left: 14, top: 12, padding: "7px 12px", borderRadius: 10, color: "white", background: "rgba(3,10,24,.78)", border: "1px solid rgba(96,165,250,.45)", font: "800 12px Orbitron, sans-serif", letterSpacing: 1, pointerEvents: "none" }}>
      MATH RACING · TRUE 3D ARENA
    </div>
  </div>;
}

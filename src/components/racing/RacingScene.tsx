"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { Html, PerspectiveCamera } from "@react-three/drei";
import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

type Rider = {
  id: string;
  name: string;
  progress: number;
  color: string;
  lane?: number;
};

type RankedRider = Rider & { rank: number; safeProgress: number };

const MAX_RIDERS = 100;
const LANES = 10;
const LANE_GAP = 2.15;
const START_Z = 22;
const PROGRESS_SCALE = 0.38;
const PALETTE = ["#ff315a", "#21b8ff", "#ffd13b", "#a45cff", "#55ed9a", "#ff8c36", "#3de1d1"];

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, Number.isFinite(value) ? value : 0));
}

function rankedRiders(input: Rider[]): RankedRider[] {
  return input.slice(0, MAX_RIDERS).map((rider, index) => ({
    ...rider,
    rank: index + 1,
    safeProgress: clamp(Number(rider.progress), 0, 100),
    color: rider.color || PALETTE[index % PALETTE.length],
  }));
}

/**
 * One instanced fleet keeps the scene practical for a full 100-rider classroom.
 * The participant id remains the identity key; rank only controls the target
 * grid position, so labels never become attached to another student's bike.
 */
function BikeFleet({ riders }: { riders: RankedRider[] }) {
  const fairingRef = useRef<THREE.InstancedMesh>(null);
  const chassisRef = useRef<THREE.InstancedMesh>(null);
  const riderRef = useRef<THREE.InstancedMesh>(null);
  const helmetRef = useRef<THREE.InstancedMesh>(null);
  const frontWheelRef = useRef<THREE.InstancedMesh>(null);
  const rearWheelRef = useRef<THREE.InstancedMesh>(null);
  const tailLightRef = useRef<THREE.InstancedMesh>(null);
  const labelRefs = useRef(new Map<string, THREE.Group>());
  const positions = useRef(new Map<string, THREE.Vector3>());
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const fairingGeometry = useMemo(() => {
    const geometry = new THREE.ConeGeometry(0.34, 0.92, 10, 1);
    geometry.rotateX(-Math.PI / 2);
    return geometry;
  }, []);
  const chassisGeometry = useMemo(() => {
    const geometry = new THREE.CapsuleGeometry(0.16, 0.72, 4, 8);
    geometry.rotateX(Math.PI / 2);
    return geometry;
  }, []);
  const riderGeometry = useMemo(() => new THREE.CapsuleGeometry(0.16, 0.42, 4, 8), []);
  const helmetGeometry = useMemo(() => new THREE.SphereGeometry(0.19, 12, 10), []);
  const wheelGeometry = useMemo(() => {
    const geometry = new THREE.CylinderGeometry(0.29, 0.29, 0.15, 14);
    geometry.rotateZ(Math.PI / 2);
    return geometry;
  }, []);
  const tailLightGeometry = useMemo(() => new THREE.BoxGeometry(0.22, 0.07, 0.04), []);
  const paintMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#ffffff", metalness: 0.72, roughness: 0.24 }),
    [],
  );
  const darkMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#172033", metalness: 0.48, roughness: 0.38 }),
    [],
  );
  const tireMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#080b12", roughness: 0.92, metalness: 0.04 }),
    [],
  );
  const lightMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#ff173d", emissive: "#ff092d", emissiveIntensity: 3.5 }),
    [],
  );

  useEffect(() => {
    const paintMeshes = [fairingRef.current, helmetRef.current];
    for (const mesh of paintMeshes) {
      if (!mesh) continue;
      riders.forEach((rider, index) => mesh.setColorAt(index, new THREE.Color(rider.color)));
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }, [riders]);

  useFrame((state, delta) => {
    const fairing = fairingRef.current;
    const chassis = chassisRef.current;
    const riderMesh = riderRef.current;
    const helmet = helmetRef.current;
    const frontWheel = frontWheelRef.current;
    const rearWheel = rearWheelRef.current;
    const tailLight = tailLightRef.current;
    if (!fairing || !chassis || !riderMesh || !helmet || !frontWheel || !rearWheel || !tailLight) return;

    const time = state.clock.elapsedTime;
    riders.forEach((rider, index) => {
      const lane = index % LANES;
      const row = Math.floor(index / LANES);
      const targetX = (lane - (LANES - 1) / 2) * LANE_GAP;
      const targetZ = START_Z - rider.safeProgress * PROGRESS_SCALE + row * 1.05;
      let position = positions.current.get(rider.id);
      if (!position) {
        position = new THREE.Vector3(targetX, 0, targetZ);
        positions.current.set(rider.id, position);
      }
      position.x = THREE.MathUtils.damp(position.x, targetX, 2.8, delta);
      position.z = THREE.MathUtils.damp(position.z, targetZ, 2.8, delta);

      const bob = Math.sin(time * 8 + index * 0.37) * 0.018;
      const lean = Math.sin(time * 1.7 + index * 0.21) * 0.025;
      const wheelSpin = time * (5.5 + rider.safeProgress * 0.095);

      const setMatrix = (
        mesh: THREE.InstancedMesh,
        y: number,
        z: number,
        rotationX = 0,
        rotationY = 0,
        rotationZ = 0,
        scaleX = 1,
        scaleY = 1,
        scaleZ = 1,
      ) => {
        dummy.position.set(position!.x, y + bob, position!.z + z);
        dummy.rotation.set(rotationX, rotationY, rotationZ);
        dummy.scale.set(scaleX, scaleY, scaleZ);
        dummy.updateMatrix();
        mesh.setMatrixAt(index, dummy.matrix);
      };

      setMatrix(fairing, 0.67, -0.27, 0, 0, lean, 1, 0.88, 1);
      setMatrix(chassis, 0.68, 0.12, Math.PI / 2, 0, lean, 0.9, 0.92, 1);
      setMatrix(riderMesh, 1.04, 0.02, -0.34, 0, lean, 1, 1, 0.92);
      setMatrix(helmet, 1.38, -0.16, 0, 0, lean);
      setMatrix(frontWheel, 0.31, -0.66, wheelSpin, 0, Math.PI / 2);
      setMatrix(rearWheel, 0.31, 0.66, wheelSpin, 0, Math.PI / 2);
      setMatrix(tailLight, 0.75, 0.48, 0, 0, 0, 1, 1, 1);

      const label = labelRefs.current.get(rider.id);
      if (label) label.position.set(position.x, 0.05, position.z);
    });

    for (const mesh of [fairing, chassis, riderMesh, helmet, frontWheel, rearWheel, tailLight]) {
      mesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      <instancedMesh ref={fairingRef} args={[fairingGeometry, paintMaterial, riders.length]} />
      <instancedMesh ref={chassisRef} args={[chassisGeometry, darkMaterial, riders.length]} />
      <instancedMesh ref={riderRef} args={[riderGeometry, darkMaterial, riders.length]} />
      <instancedMesh ref={helmetRef} args={[helmetGeometry, paintMaterial, riders.length]} />
      <instancedMesh ref={frontWheelRef} args={[wheelGeometry, tireMaterial, riders.length]} />
      <instancedMesh ref={rearWheelRef} args={[wheelGeometry, tireMaterial, riders.length]} />
      <instancedMesh ref={tailLightRef} args={[tailLightGeometry, lightMaterial, riders.length]} />
      {riders.map((rider) => (
        <group
          key={rider.id}
          ref={(node) => {
            if (node) labelRefs.current.set(rider.id, node);
            else labelRefs.current.delete(rider.id);
          }}
        >
          <Html position={[0, 2.05, 0]} center distanceFactor={21} style={{ pointerEvents: "none" }}>
            <div
              className="racer-tag"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 5,
                maxWidth: 170,
                padding: "4px 6px",
                borderColor: rider.color,
                background: "rgba(3, 12, 30, .94)",
                fontSize: 9,
                lineHeight: 1.15,
                boxShadow: `0 0 12px ${rider.color}66`,
              }}
            >
              <b style={{ color: rider.color, flexShrink: 0 }}>P{rider.rank}</b>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{rider.name}</span>
              <small style={{ color: "#8fffc0", flexShrink: 0 }}>{Math.round(rider.safeProgress)}%</small>
            </div>
          </Html>
        </group>
      ))}
    </group>
  );
}

function Crowd() {
  const crowdRef = useRef<THREE.InstancedMesh>(null);
  const geometry = useMemo(() => new THREE.SphereGeometry(0.13, 6, 5), []);
  const material = useMemo(() => new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.82 }), []);
  const people = useMemo(
    () =>
      Array.from({ length: 360 }, (_, index) => {
        const row = Math.floor(index / 40);
        const column = index % 40;
        const side = index % 2 === 0 ? -1 : 1;
        const color = ["#f2c6a0", "#e8eefc", "#ff5478", "#39d7ff", "#ffd34d", "#9b7cff"][index % 6];
        return {
          x: side * (14.2 + row * 0.72),
          y: 2.2 + (row % 3) * 0.48,
          z: 39 - column * 2.05,
          color,
        };
      }),
    [],
  );

  useEffect(() => {
    const mesh = crowdRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    people.forEach((person, index) => {
      dummy.position.set(person.x, person.y, person.z);
      dummy.scale.set(1, 1 + (index % 3) * 0.12, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
      mesh.setColorAt(index, new THREE.Color(person.color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [people]);

  return <instancedMesh ref={crowdRef} args={[geometry, material, people.length]} />;
}

function Track() {
  const dashes = useMemo(() => Array.from({ length: 38 }, (_, index) => index), []);
  const kerbs = useMemo(() => Array.from({ length: 34 }, (_, index) => index), []);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.35, -3]} receiveShadow>
        <planeGeometry args={[220, 180]} />
        <meshStandardMaterial color="#070b19" roughness={1} />
      </mesh>
      <mesh position={[0, -0.08, -3]} receiveShadow>
        <boxGeometry args={[25.5, 0.34, 108]} />
        <meshStandardMaterial color="#252b3b" roughness={0.28} metalness={0.2} />
      </mesh>
      <mesh position={[0, 0.095, -3]} receiveShadow>
        <boxGeometry args={[24.7, 0.025, 107]} />
        <meshStandardMaterial color="#343b4b" roughness={0.32} metalness={0.16} />
      </mesh>
      {Array.from({ length: 9 }, (_, index) => {
        const x = (index - 4) * 2.45;
        return (
          <mesh key={index} position={[x, 0.12, -3]}>
            <boxGeometry args={[0.035, 0.018, 106]} />
            <meshStandardMaterial color="#a9b7d0" emissive="#344b73" emissiveIntensity={0.22} />
          </mesh>
        );
      })}
      {dashes.map((index) => (
        <group key={index} position={[0, 0.125, 42 - index * 2.4]}>
          <mesh position={[-12.35, 0, 0]}>
            <boxGeometry args={[0.12, 0.025, 0.95]} />
            <meshStandardMaterial color="#f3f6ff" />
          </mesh>
          <mesh position={[12.35, 0, 0]}>
            <boxGeometry args={[0.12, 0.025, 0.95]} />
            <meshStandardMaterial color="#f3f6ff" />
          </mesh>
        </group>
      ))}
      {kerbs.map((index) => (
        <group key={index} position={[0, 0.02, 39 - index * 3.1]}>
          <mesh position={[-12.95, 0, 0]}>
            <boxGeometry args={[1.05, 0.1, 1.5]} />
            <meshStandardMaterial color={index % 2 ? "#f4f5fb" : "#e72e58"} roughness={0.5} />
          </mesh>
          <mesh position={[12.95, 0, 0]}>
            <boxGeometry args={[1.05, 0.1, 1.5]} />
            <meshStandardMaterial color={index % 2 ? "#e72e58" : "#f4f5fb"} roughness={0.5} />
          </mesh>
        </group>
      ))}
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[side * 13.7, 0.75, -3]}>
            <boxGeometry args={[0.72, 1.45, 108]} />
            <meshStandardMaterial color="#10182c" metalness={0.42} roughness={0.42} />
          </mesh>
          <mesh position={[side * 13.32, 1.12, -3]}>
            <boxGeometry args={[0.08, 0.12, 108]} />
            <meshStandardMaterial color="#16bfff" emissive="#087dff" emissiveIntensity={2.1} />
          </mesh>
          <mesh position={[side * 15.1, 2.0, -3]}>
            <boxGeometry args={[1.2, 3.8, 108]} />
            <meshStandardMaterial color="#0b142b" roughness={0.9} />
          </mesh>
          {Array.from({ length: 15 }, (_, index) => (
            <mesh key={index} position={[side * 14.42, 1.15, 37 - index * 5.6]}>
              <boxGeometry args={[0.1, 0.55, 1.7]} />
              <meshStandardMaterial color="#1a9fff" emissive="#087cff" emissiveIntensity={1.5} />
            </mesh>
          ))}
        </group>
      ))}
      <mesh position={[0, 0.14, -24]}>
        <boxGeometry args={[24.6, 0.035, 1.25]} />
        <meshStandardMaterial color="#f7f8ff" emissive="#d8e8ff" emissiveIntensity={0.35} />
      </mesh>
      {Array.from({ length: 20 }, (_, index) => (
        <mesh key={index} position={[-11.6 + index * 1.22, 0.17, -24]}>
          <boxGeometry args={[0.6, 0.025, 1.25]} />
          <meshStandardMaterial color={index % 2 ? "#080d1c" : "#f8faff"} />
        </mesh>
      ))}
      <group position={[0, 0, -28]}>
        {[-12.4, 12.4].map((x) => (
          <mesh key={x} position={[x, 4.0, 0]}>
            <boxGeometry args={[0.62, 8, 0.8]} />
            <meshStandardMaterial color="#132b58" metalness={0.6} roughness={0.25} emissive="#154b9b" emissiveIntensity={0.8} />
          </mesh>
        ))}
        <mesh position={[0, 7.55, 0]}>
          <boxGeometry args={[25.2, 0.85, 0.9]} />
          <meshStandardMaterial color="#111c3d" metalness={0.6} roughness={0.24} emissive="#4b20c9" emissiveIntensity={1.4} />
        </mesh>
        <Html position={[0, 7.6, 0.52]} center distanceFactor={34}>
          <div style={{ font: "italic 900 20px Orbitron, sans-serif", color: "white", textShadow: "0 0 12px #168cff, 0 0 20px #e52fff", whiteSpace: "nowrap" }}>
            🏁 MATH <span style={{ color: "#ff405f" }}>RACING</span> · FINISH
          </div>
        </Html>
      </group>
      <Crowd />
    </group>
  );
}

function FollowCamera({ riders }: { riders: RankedRider[] }) {
  const target = useMemo(() => new THREE.Vector3(), []);
  const desired = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }, delta) => {
    if (!riders.length) return;
    const progresses = riders.map((rider) => rider.safeProgress);
    const average = progresses.reduce((sum, value) => sum + value, 0) / progresses.length;
    const spread = Math.max(...progresses) - Math.min(...progresses);
    const averageRow = (riders.length - 1) / LANES / 2;
    const centerZ = START_Z - average * PROGRESS_SCALE + averageRow * 1.05;
    const distance = 27 + spread * 0.22 + Math.sqrt(riders.length) * 0.24;
    const height = 11 + spread * 0.12 + Math.sqrt(riders.length) * 0.18;
    desired.set(0, height, centerZ + distance);
    target.set(0, 0.9, centerZ - 2.5);
    camera.position.lerp(desired, 1 - Math.exp(-delta * 2.2));
    camera.lookAt(target);
  });
  return null;
}

export default function RacingScene({ riders = [], className = "" }: { riders?: Rider[]; className?: string }) {
  const source = riders.length
    ? riders
    : [
        { id: "demo-1", name: "Pembalap 01", progress: 28, color: "#ff315a" },
        { id: "demo-2", name: "Pembalap 02", progress: 18, color: "#20baff" },
        { id: "demo-3", name: "Pembalap 03", progress: 12, color: "#ffd13b" },
      ];
  const ranked = useMemo(() => rankedRiders(source), [source]);

  return (
    <div className={`racing-canvas ${className}`}>
      <Canvas
        dpr={[1, 1.25]}
        gl={{ antialias: true, powerPreference: "high-performance", alpha: false }}
        camera={{ position: [0, 13, 42], fov: 54, near: 0.1, far: 220 }}
        onCreated={({ gl }) => {
          gl.outputColorSpace = THREE.SRGBColorSpace;
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.12;
        }}
      >
        <color attach="background" args={["#070d20"]} />
        <fog attach="fog" args={["#070d20", 48, 150]} />
        <ambientLight intensity={1.05} />
        <hemisphereLight args={["#9fc8ff", "#111322", 1.15]} />
        <directionalLight position={[8, 18, 12]} intensity={2.0} />
        <pointLight position={[-14, 10, -22]} color="#168cff" intensity={150} distance={62} />
        <pointLight position={[14, 9, -26]} color="#d52cff" intensity={135} distance={58} />
        <pointLight position={[-12, 7, 28]} color="#24d9ff" intensity={90} distance={46} />
        <pointLight position={[12, 7, 28]} color="#ff315a" intensity={85} distance={46} />
        <Suspense fallback={null}>
          <PerspectiveCamera makeDefault position={[0, 13, 42]} fov={54} near={0.1} far={220} />
          <FollowCamera riders={ranked} />
          <Track />
          <BikeFleet riders={ranked} />
        </Suspense>
      </Canvas>
    </div>
  );
}

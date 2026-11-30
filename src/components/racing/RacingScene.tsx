"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { ContactShadows, Environment, Html, PerspectiveCamera } from "@react-three/drei";
import { Suspense, useMemo, useRef } from "react";
import * as THREE from "three";

type Rider = { id: string; name: string; progress: number; color: string; lane: number; fallen?: boolean };
function Bike({ color, progress, lane, name, fallen = false }: Rider) {
  const group = useRef<THREE.Group>(null);
  const wheelA = useRef<THREE.Mesh>(null);
  const wheelB = useRef<THREE.Mesh>(null);
  useFrame((state, delta) => {
    const g = group.current; if (!g) return;
    const targetZ = 12 - Math.min(100, Math.max(0, progress)) * 0.23;
    g.position.z = THREE.MathUtils.damp(g.position.z, targetZ, 2.4, delta);
    g.position.x = THREE.MathUtils.damp(g.position.x, lane * 1.45, 3, delta);
    g.position.y = fallen ? 0.045 : 0.1 + Math.sin(state.clock.elapsedTime * 8 + lane) * 0.025;
    const leanTarget = fallen ? (lane < 0 ? -1.2 : 1.2) : Math.sin(state.clock.elapsedTime * 2 + lane) * 0.035;
    g.rotation.z = THREE.MathUtils.damp(g.rotation.z, leanTarget, fallen ? 5 : 3, delta);
    if (wheelA.current) wheelA.current.rotation.x -= delta * (fallen ? 0.5 : 4 + progress * .05);
    if (wheelB.current) wheelB.current.rotation.x -= delta * (fallen ? 0.5 : 4 + progress * .05);
  });
  return <group ref={group} position={[lane * 1.45, 0, 12]}>
    <mesh position={[0,.48,0]} castShadow><capsuleGeometry args={[.2,.85,5,10]}/><meshStandardMaterial color={color} metalness={.65} roughness={.28}/></mesh>
    <mesh position={[0,.71,-.18]} castShadow><boxGeometry args={[.34,.2,.55]}/><meshStandardMaterial color="#10192d" metalness={.5}/></mesh>
    {[{z:-.65,ref:wheelA},{z:.65,ref:wheelB}].map((w,i)=><mesh key={i} ref={w.ref} position={[0,.32,w.z]} rotation={[0,0,Math.PI/2]} castShadow><cylinderGeometry args={[.29,.29,.16,24]}/><meshStandardMaterial color="#111827" roughness={.8}/></mesh>)}
    <group position={[0,.93,-.02]}><mesh castShadow><capsuleGeometry args={[.17,.34,4,10]}/><meshStandardMaterial color="#202c42"/></mesh><mesh position={[0,.42,.02]} castShadow><sphereGeometry args={[.18,20,16]}/><meshStandardMaterial color={color} metalness={.3}/></mesh><mesh position={[0,.43,.17]}><sphereGeometry args={[.11,14,10]}/><meshStandardMaterial color="#07111f" metalness={.8}/></mesh></group>
    <Html position={[0,1.7,0]} center distanceFactor={13}><div className="racer-tag">{name} · {Math.round(progress)}%</div></Html>
  </group>;
}
function Track() {
  const dashes = useMemo(() => Array.from({length:28},(_,i)=>i),[]);
  return <group>
    <mesh rotation={[-Math.PI/2,0,0]} position={[0,-.14,-2]} receiveShadow><planeGeometry args={[90,90]}/><meshStandardMaterial color="#070c1e"/></mesh>
    {[-1,1].map((lane)=><group key={lane} position={[lane*1.5,0,0]}>
      <mesh position={[0,-.02,-2]} receiveShadow><boxGeometry args={[2.8,.18,34]}/><meshStandardMaterial color="#242d43" roughness={.88}/></mesh>
      {[-1.35,1.35].map((x,i)=><mesh key={i} position={[x,.07,-2]}><boxGeometry args={[.045,.04,34]}/><meshStandardMaterial color={i?"#ffad32":"#35ddff"} emissive={i?"#ff7b20":"#00bfff"} emissiveIntensity={1.8}/></mesh>)}
      {dashes.map(i=><mesh key={i} position={[0,.08,14-i*1.15]}><boxGeometry args={[.035,.02,.48]}/><meshStandardMaterial color="#d6e8ff"/></mesh>)}
      <mesh position={[0,.13,-19]}><boxGeometry args={[2.8,.16,.25]}/><meshStandardMaterial color="#f7f7ff" emissive="#d5e7ff"/></mesh>
    </group>)}
    <mesh position={[0,2,-20]}><boxGeometry args={[10,.45,.25]}/><meshStandardMaterial color="#151d3e" emissive="#582cff" emissiveIntensity={1.2}/></mesh>
    {Array.from({length:16},(_,i)=><mesh key={i} position={[(i%2?1:-1)*(6+Math.floor(i/2)*1.4),1.1,-10-Math.floor(i/2)*2]}><boxGeometry args={[.14,2.2,.2]}/><meshStandardMaterial color={i%3===0?"#6d35ff":"#143a74"} emissive="#243cff" emissiveIntensity={.6}/></mesh>)}
  </group>;
}
export default function RacingScene({ riders = [], className = "" }: { riders?: Rider[]; className?: string }) {
  const defaults = riders.length ? riders : [{id:"demo-1",name:"Pembalap",progress:28,color:"#ff335d",lane:-1},{id:"demo-2",name:"Rival",progress:18,color:"#20baff",lane:1}];
  return <div className={`racing-canvas ${className}`}>
    <Canvas shadows dpr={[1,1.5]} gl={{ antialias:true, powerPreference:"high-performance" }} camera={{position:[0,8,20],fov:45}}>
      <color attach="background" args={["#071025"]}/><fog attach="fog" args={["#071025",24,58]}/>
      <ambientLight intensity={1.1}/><directionalLight position={[8,14,8]} intensity={2.3} castShadow/><pointLight position={[-7,4,-12]} color="#3b8cff" intensity={75}/><pointLight position={[7,3,-10]} color="#c026ff" intensity={60}/>
      <Suspense fallback={null}><PerspectiveCamera makeDefault position={[0,8,20]} fov={45}/><Track/>{defaults.map((r)=><Bike key={r.id} {...r}/>)}<ContactShadows position={[0,-.03,0]} opacity={.45} blur={2.5} scale={35}/><Environment preset="night"/></Suspense>
    </Canvas>
  </div>;
}

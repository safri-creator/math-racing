import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';

/**
 * MATH RACING futuristic motorcycle + rider.
 * Put math-racing-futuristic.glb in /public and use inside <Canvas>.
 * The source model is Z-up; this component converts it to Three.js Y-up.
 */
export default function MathRacingGLBRacer({
  modelUrl = '/math-racing-futuristic.glb',
  boost = false,
  crashed = false,
  scale = 0.52,
  position = [0, 0, 0],
  color = null,
}) {
  const root = useRef();
  const { scene } = useGLTF(modelUrl);

  const model = useMemo(() => {
    const clone = scene.clone(true);
    clone.traverse((object) => {
      if (!object.isMesh) return;
      object.castShadow = true;
      object.receiveShadow = true;
      object.geometry = object.geometry.clone();
      if (Array.isArray(object.material)) {
        object.material = object.material.map((material) => material.clone());
      } else if (object.material) {
        object.material = object.material.clone();
      }

      const name = object.name.toLowerCase();
      if (name.includes('wide_tire')) {
        object.geometry.computeBoundingBox();
        const center = new THREE.Vector3();
        object.geometry.boundingBox.getCenter(center);
        object.geometry.translate(-center.x, -center.y, -center.z);
        object.position.add(center);
        object.userData.isMRWheel = true;
      }
      if (name === 'tail_light') object.userData.isMRTailLight = true;
      if (color && (name.includes('fairing') || name.includes('body'))) {
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => {
          if (material?.color) material.color.set(color);
        });
      }
    });
    return clone;
  }, [scene, color]);

  useFrame((state, delta) => {
    const group = root.current;
    if (!group) return;
    const targetLean = crashed ? -0.85 : boost ? -0.055 : 0;
    group.rotation.z = THREE.MathUtils.damp(group.rotation.z, targetLean, 5, delta);
    group.position.y = position[1] + Math.sin(state.clock.elapsedTime * (boost ? 15 : 8)) * 0.008;
    group.traverse((object) => {
      if (object.userData.isMRWheel) object.rotation.x -= delta * (boost ? 22 : 11);
      if (object.userData.isMRTailLight) {
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        const pulse = 0.65 + 0.35 * Math.sin(state.clock.elapsedTime * 12);
        materials.forEach((material) => {
          if (material?.emissive) material.emissiveIntensity = crashed ? 2.2 : pulse;
        });
      }
    });
  });

  return (
    <group ref={root} position={position} scale={scale} rotation={[-Math.PI / 2, 0, 0]}>
      <primitive object={model} />
    </group>
  );
}

useGLTF.preload('/math-racing-futuristic.glb');

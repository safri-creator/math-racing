# MATH RACING Futuristic GLB Integration

This branch adds an isolated React Three Fiber component for the futuristic motorcycle + rider model.

## Asset placement
Copy `math-racing-futuristic.glb` into the app's `public/` directory. The component loads it from `/math-racing-futuristic.glb`.

## Component
`src/MathRacingGLBRacer.jsx`

The current arena dependencies already include `@react-three/fiber`, `@react-three/drei`, and `three`.

## Integration into the existing arena
Import in the existing Race3D component:

```jsx
import MathRacingGLBRacer from './MathRacingGLBRacer.jsx';
```

Inside the existing `Racer` position group, replace only the old procedural `<Motorcycle ... />` with:

```jsx
<MathRacingGLBRacer
  boost={boost && isSelf}
  crashed={crashed}
  scale={0.52}
  position={[0, 0, 0]}
/>
```

Keep the current track, camera, lighting, player labels, player progress, boost state, crash state, app screens, and responsive layout unchanged.

## Animation
- Front and rear wide tires are assigned centered pivots and spin continuously.
- Boost increases wheel spin and adds a slight forward lean.
- The rear brake/tail light pulses.
- Crash state applies a stronger lean and brighter rear light.

## Important
This is staged on branch `feature/math-racing-futuristic-glb`; the live arena has not been changed. The GLB binary still needs to be copied into `public/`, then the component can be wired into the current `Race3D.jsx` after checking the live target and confirming model framing on desktop, tablet, and mobile.

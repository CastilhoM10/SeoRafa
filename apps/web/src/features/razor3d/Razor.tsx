import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  CanvasTexture,
  ClampToEdgeWrapping,
  MathUtils,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  SRGBColorSpace,
  type Group,
} from 'three';
import {
  SCALE_DEPTH,
  SCALE_OFFSET,
  makeBladeGeometry,
  makeEdgeGeometry,
  makeScaleGeometry,
} from './razor-geometry';

/**
 * The look of a hollow-ground blade, top to bottom: a satin spine, the polished concave
 * grind (darker, it mirrors the room) and the bright bevel at the edge. A 1×256 gradient
 * mapped on the blade's height (ExtrudeGeometry's face UVs are the shape's x/y).
 */
function grindTexture() {
  const c = document.createElement('canvas');
  c.width = 1;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createLinearGradient(0, 256, 0, 0); // canvas y is flipped against UV v
    g.addColorStop(0, '#ffffff'); // edge bevel
    g.addColorStop(0.1, '#f0f0f0');
    g.addColorStop(0.14, '#7d8187'); // grind line
    g.addColorStop(0.55, '#a9adb3');
    g.addColorStop(0.8, '#8c9096');
    g.addColorStop(0.84, '#d7d9dc'); // spine shoulder
    g.addColorStop(1, '#c4c6c9');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1, 256);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = ClampToEdgeWrapping;
  // blade height runs y = -0.62 … 0.26 → v 0 … 1
  t.repeat.set(1, 1 / 0.88);
  t.offset.set(0, 0.62 / 0.88);
  return t;
}

/** Fully closed, the blade turns almost half a circle back into the handle. */
const CLOSED_ANGLE = Math.PI * 0.92;

/**
 * The razor. `openRef.current` (0 closed … 1 open straight) is read every frame and the
 * blade eases towards it, so a scroll position or a constant can drive it without React
 * re-renders.
 */
export function Razor({ openRef }: { openRef: RefObject<number> }) {
  const blade = useRef<Group>(null);

  const geo = useMemo(
    () => ({ blade: makeBladeGeometry(), scale: makeScaleGeometry(), edge: makeEdgeGeometry() }),
    [],
  );
  const mat = useMemo(
    () => ({
      steel: new MeshPhysicalMaterial({
        map: grindTexture(),
        color: '#ffffff',
        metalness: 1,
        roughness: 0.16,
        anisotropy: 0.7,
        anisotropyRotation: Math.PI / 2,
      }),
      horn: new MeshPhysicalMaterial({
        color: '#22180f',
        metalness: 0.2,
        roughness: 0.26,
        clearcoat: 1,
        clearcoatRoughness: 0.12,
      }),
      gold: new MeshPhysicalMaterial({ color: '#e2bb3d', metalness: 1, roughness: 0.22 }),
      edge: new MeshStandardMaterial({
        color: '#ffdb65',
        emissive: '#f7aa1c',
        emissiveIntensity: 0.9,
        metalness: 0.6,
        roughness: 0.3,
      }),
    }),
    [],
  );
  useEffect(
    () => () => {
      Object.values(geo).forEach((g) => g.dispose());
      mat.steel.map?.dispose();
      Object.values(mat).forEach((m) => m.dispose());
    },
    [geo, mat],
  );

  useFrame((_, dt) => {
    const b = blade.current;
    if (!b) return;
    const target = (1 - MathUtils.clamp(openRef.current, 0, 1)) * CLOSED_ANGLE;
    b.rotation.z = MathUtils.damp(b.rotation.z, target, 5, Math.min(dt, 0.05));
  });

  const front = SCALE_OFFSET;
  const back = -SCALE_OFFSET - SCALE_DEPTH;
  const outer = SCALE_OFFSET + SCALE_DEPTH + 0.016;

  return (
    <group>
      {/* the two scales of the handle, with a gold inlay on each outer face */}
      <mesh geometry={geo.scale} material={mat.horn} position-z={front} />
      <mesh geometry={geo.scale} material={mat.horn} position-z={back} />
      <mesh material={mat.gold} position={[-1.65, 0, outer]}>
        <boxGeometry args={[2.5, 0.014, 0.004]} />
      </mesh>
      <mesh material={mat.gold} position={[-1.65, 0, -outer]}>
        <boxGeometry args={[2.5, 0.014, 0.004]} />
      </mesh>

      {/* pins: the pivot and the far end */}
      <mesh material={mat.gold} rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.05, 0.05, outer * 2 + 0.01, 24]} />
      </mesh>
      <mesh material={mat.gold} position-x={-3.15} rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.04, 0.04, outer * 2 + 0.01, 20]} />
      </mesh>

      {/* the blade turns on the pivot */}
      <group ref={blade}>
        <mesh geometry={geo.blade} material={mat.steel} />
        <mesh geometry={geo.edge} material={mat.edge} />
      </group>
    </group>
  );
}

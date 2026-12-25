import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Float, Lightformer, PerformanceMonitor, Sparkles } from '@react-three/drei';
import { MathUtils, type Group } from 'three';
import { pointer, trackPointer } from './pointer';
import { Razor } from './Razor';

export type RazorVariant = 'hero' | 'services';

/**
 * Places and turns the razor: a slow turn-in on arrival (hero), then it follows the pointer
 * with damping so it feels weighted, not glued to the mouse.
 */
function Rig({ variant, children }: { variant: RazorVariant; children: ReactNode }) {
  const group = useRef<Group>(null);
  const { viewport } = useThree();
  const born = useRef<number | null>(null);
  const narrow = viewport.aspect < 0.9;

  const layout =
    variant === 'hero'
      ? narrow
        ? { x: 0.1, y: viewport.height * 0.22, s: viewport.width * 0.15, base: [0.12, -0.12, 0.45] }
        : { x: viewport.width * 0.23, y: 0.3, s: 0.48, base: [0.1, -0.12, 0.3] }
      : { x: 0, y: 0, s: Math.min(0.5, viewport.width / 6.4), base: [0.15, -0.18, 0.55] };

  useFrame((state, dt) => {
    const g = group.current;
    if (!g) return;
    born.current ??= state.clock.elapsedTime;
    const t = MathUtils.clamp((state.clock.elapsedTime - born.current) / 1.6, 0, 1);
    const intro = variant === 'hero' ? 1 - (1 - t) ** 3 : 1; // ease-out cubic
    const step = Math.min(dt, 0.05);
    const [bx = 0, by = 0, bz = 0] = layout.base;
    g.rotation.x = MathUtils.damp(g.rotation.x, bx + pointer.y * 0.25, 3, step);
    g.rotation.y = MathUtils.damp(g.rotation.y, by + pointer.x * 0.45 + (1 - intro) * 1.6, 3, step);
    g.rotation.z = MathUtils.damp(g.rotation.z, bz, 3, step);
    g.position.set(layout.x, layout.y, (1 - intro) * -2.5);
  });

  return (
    <group ref={group} scale={layout.s}>
      {/* centre the razor's length on the group origin */}
      <group position-x={0.17}>{children}</group>
    </group>
  );
}

/** Studio light baked once into the reflections: no HDR file to download. */
function StudioLight() {
  return (
    <Environment resolution={256} frames={1} environmentIntensity={1.2}>
      {/* narrow strips, not a wall of light: polished steel reads as bright bands on dark */}
      <Lightformer
        form="rect"
        intensity={1.8}
        color="#fff6e6"
        position={[2.6, 0.5, 6]}
        scale={[0.8, 12, 1]}
      />
      <Lightformer
        form="rect"
        intensity={1}
        color="#ffe6a8"
        position={[-2.8, -0.5, 6]}
        scale={[0.5, 12, 1]}
      />
      <Lightformer
        form="rect"
        intensity={5}
        color="#fff2d4"
        position={[0, 3.5, 2]}
        scale={[10, 0.5, 1]}
      />
      <Lightformer
        form="rect"
        intensity={3}
        color="#ffdb65"
        position={[-5, 0.5, 1]}
        rotation-y={Math.PI / 2}
        scale={[6, 1.2, 1]}
      />
      <Lightformer form="ring" intensity={2} color="#ffffff" position={[3, 1.5, -2]} scale={2.5} />
      <Lightformer
        form="rect"
        intensity={0.8}
        color="#f7aa1c"
        position={[0, -3.5, 1]}
        scale={[10, 0.6, 1]}
      />
    </Environment>
  );
}

/**
 * One WebGL stage with the razor. It fills its parent, never takes pointer events, renders
 * only while on screen and drops resolution if the device struggles. Loaded lazily.
 */
export default function RazorStage({
  variant,
  openRef,
  onShown,
}: {
  variant: RazorVariant;
  openRef: RefObject<number>;
  onShown?: () => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const [onScreen, setOnScreen] = useState(true);
  const [shown, setShown] = useState(false);
  const [dpr, setDpr] = useState(() => Math.min(window.devicePixelRatio, 1.75));
  const phone = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;

  useEffect(() => trackPointer(), []);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setOnScreen(Boolean(e?.isIntersecting)));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div
      ref={wrap}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 transition-opacity duration-1000 ease-out"
      style={{ opacity: shown ? 1 : 0 }}
    >
      <Canvas
        frameloop={onScreen ? 'always' : 'never'}
        dpr={phone ? Math.min(dpr, 1.25) : dpr}
        camera={{ position: [0, 0, 7], fov: 30 }}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        onCreated={() => {
          setShown(true);
          onShown?.();
        }}
      >
        <PerformanceMonitor onDecline={() => setDpr(1)} />
        <ambientLight intensity={0.25} />
        <directionalLight position={[-3, 4, 5]} intensity={1.6} color="#fff1d0" />
        {/* gold rim from behind: separates the dark handle from the dark page */}
        <directionalLight position={[4, 2, -4]} intensity={2.4} color="#ffc94a" />
        <StudioLight />
        <Rig variant={variant}>
          <Float
            speed={1.1}
            rotationIntensity={0.15}
            floatIntensity={variant === 'hero' ? 0.5 : 0.25}
          >
            <Razor openRef={openRef} />
          </Float>
        </Rig>
        {variant === 'hero' && (
          <Sparkles
            count={phone ? 22 : 48}
            scale={[12, 7, 5]}
            size={phone ? 2.4 : 2}
            speed={0.22}
            opacity={0.55}
            color="#ffdb65"
          />
        )}
      </Canvas>
    </div>
  );
}

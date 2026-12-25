/**
 * A classic straight razor, modelled in code (no model file to download). Units are scene
 * units; the pivot pin sits at the origin, the blade points along +x when fully open and the
 * handle (the two scales) runs along -x.
 */
import { ExtrudeGeometry, QuadraticBezierCurve3, Shape, TubeGeometry, Vector3 } from 'three';

/**
 * Blade profile: a straight spine, a square point, the edge with a slight "smile", the
 * shoulder down to the shank, and the tang with its tail hooking down past the pivot (where
 * the barber rests a finger): the tail is what makes it read as a razor and not a knife.
 */
function bladeShape() {
  const s = new Shape();
  s.moveTo(0.42, 0.24);
  s.lineTo(2.92, 0.24); // spine
  s.lineTo(3.06, 0.2);
  s.lineTo(3.06, -0.48); // square point
  s.quadraticCurveTo(3.05, -0.56, 2.94, -0.56);
  s.quadraticCurveTo(1.95, -0.62, 1.02, -0.5); // the edge ("o fio"), slightly smiling
  s.bezierCurveTo(0.74, -0.47, 0.56, -0.26, 0.44, -0.12); // shoulder
  s.lineTo(0.1, -0.1); // shank
  s.lineTo(-0.58, -0.07); // tang
  s.quadraticCurveTo(-0.9, -0.06, -0.93, -0.24); // tail hooking down
  s.quadraticCurveTo(-0.95, -0.33, -0.86, -0.3);
  s.quadraticCurveTo(-0.8, 0.12, -0.58, 0.13);
  s.lineTo(0.22, 0.15);
  s.quadraticCurveTo(0.34, 0.21, 0.42, 0.24);
  return s;
}

/** One scale of the handle: long, slightly tapered, rounded at both ends. */
function handleShape() {
  const s = new Shape();
  s.moveTo(0.3, 0.2);
  s.lineTo(-3.0, 0.3);
  s.quadraticCurveTo(-3.46, 0.3, -3.46, 0);
  s.quadraticCurveTo(-3.46, -0.32, -3.0, -0.32);
  s.lineTo(0.3, -0.22);
  s.quadraticCurveTo(0.56, 0, 0.3, 0.2);
  return s;
}

export const BLADE_DEPTH = 0.035;
export const SCALE_DEPTH = 0.045;
/** Gap between the scales, the blade folds inside it. */
export const SCALE_OFFSET = 0.03;

export function makeBladeGeometry() {
  const g = new ExtrudeGeometry(bladeShape(), {
    depth: BLADE_DEPTH,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 2,
    curveSegments: 24,
  });
  g.translate(0, 0, -BLADE_DEPTH / 2);
  return g;
}

export function makeScaleGeometry() {
  return new ExtrudeGeometry(handleShape(), {
    depth: SCALE_DEPTH,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.014,
    bevelSegments: 4,
    curveSegments: 24,
  });
}

/** A hairline along the cutting edge: the gold "fio" the whole site is drawn from. */
export function makeEdgeGeometry() {
  const curve = new QuadraticBezierCurve3(
    new Vector3(1.02, -0.506, 0),
    new Vector3(1.95, -0.626, 0),
    new Vector3(2.94, -0.566, 0),
  );
  return new TubeGeometry(curve, 48, 0.007, 6, false);
}

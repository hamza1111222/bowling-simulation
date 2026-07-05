/**
 * @fileoverview Math utilities for physics simulation.
 * Provides vector operations, clamping, interpolation, and geometric helpers.
 * Avoids allocations in hot paths by reusing temporary objects.
 */

// ═══════════════════════════════════════════════════════
//  3D VECTOR CLASS (allocation-free physics math)
// ═══════════════════════════════════════════════════════

/**
 * Lightweight 3D vector for physics calculations.
 * Mutable for performance — avoids GC pressure in the physics loop.
 */
export class Vec3 {
  /**
   * @param {number} x
   * @param {number} y
   * @param {number} z
   */
  constructor(x = 0, y = 0, z = 0) {
    this.x = x;
    this.y = y;
    this.z = z;
  }

  /** @returns {Vec3} New copy */
  clone() {
    return new Vec3(this.x, this.y, this.z);
  }

  /**
   * Set components.
   * @param {number} x
   * @param {number} y
   * @param {number} z
   * @returns {Vec3} this
   */
  set(x, y, z) {
    this.x = x;
    this.y = y;
    this.z = z;
    return this;
  }

  /**
   * Copy from another Vec3.
   * @param {Vec3} v
   * @returns {Vec3} this
   */
  copy(v) {
    this.x = v.x;
    this.y = v.y;
    this.z = v.z;
    return this;
  }

  /**
   * Add another vector in-place.
   * @param {Vec3} v
   * @returns {Vec3} this
   */
  add(v) {
    this.x += v.x;
    this.y += v.y;
    this.z += v.z;
    return this;
  }

  /**
   * Subtract another vector in-place.
   * @param {Vec3} v
   * @returns {Vec3} this
   */
  sub(v) {
    this.x -= v.x;
    this.y -= v.y;
    this.z -= v.z;
    return this;
  }

  /**
   * Scale by scalar in-place.
   * @param {number} s
   * @returns {Vec3} this
   */
  scale(s) {
    this.x *= s;
    this.y *= s;
    this.z *= s;
    return this;
  }

  /**
   * Add scaled vector: this += v * s
   * @param {Vec3} v
   * @param {number} s
   * @returns {Vec3} this
   */
  addScaled(v, s) {
    this.x += v.x * s;
    this.y += v.y * s;
    this.z += v.z * s;
    return this;
  }

  /** @returns {number} Squared magnitude */
  lengthSq() {
    return this.x * this.x + this.y * this.y + this.z * this.z;
  }

  /** @returns {number} Magnitude */
  length() {
    return Math.sqrt(this.lengthSq());
  }

  /**
   * Normalize in-place. Returns zero vector if length is 0.
   * @returns {Vec3} this
   */
  normalize() {
    const len = this.length();
    if (len > 1e-10) {
      this.x /= len;
      this.y /= len;
      this.z /= len;
    } else {
      this.x = 0;
      this.y = 0;
      this.z = 0;
    }
    return this;
  }

  /**
   * Dot product.
   * @param {Vec3} v
   * @returns {number}
   */
  dot(v) {
    return this.x * v.x + this.y * v.y + this.z * v.z;
  }

  /**
   * Cross product: this = this × v
   * @param {Vec3} v
   * @returns {Vec3} this
   */
  cross(v) {
    const cx = this.y * v.z - this.z * v.y;
    const cy = this.z * v.x - this.x * v.z;
    const cz = this.x * v.y - this.y * v.x;
    this.x = cx;
    this.y = cy;
    this.z = cz;
    return this;
  }

  /**
   * Negate in-place.
   * @returns {Vec3} this
   */
  negate() {
    this.x = -this.x;
    this.y = -this.y;
    this.z = -this.z;
    return this;
  }

  /**
   * Linear interpolation toward target.
   * @param {Vec3} target
   * @param {number} t
   * @returns {Vec3} this
   */
  lerp(target, t) {
    this.x += (target.x - this.x) * t;
    this.y += (target.y - this.y) * t;
    this.z += (target.z - this.z) * t;
    return this;
  }

  /** @returns {number[]} [x, y, z] */
  toArray() {
    return [this.x, this.y, this.z];
  }

  /** @returns {string} */
  toString() {
    return `(${this.x.toFixed(3)}, ${this.y.toFixed(3)}, ${this.z.toFixed(3)})`;
  }
}

// ═══════════════════════════════════════════════════════
//  STATIC VECTOR OPERATIONS (return new Vec3)
// ═══════════════════════════════════════════════════════

/**
 * Cross product of a and b → new Vec3.
 * @param {Vec3} a
 * @param {Vec3} b
 * @returns {Vec3}
 */
export function cross(a, b) {
  return new Vec3(
    a.y * b.z - a.z * b.y,
    a.z * b.x - a.x * b.z,
    a.x * b.y - a.y * b.x
  );
}

/**
 * Dot product.
 * @param {Vec3} a
 * @param {Vec3} b
 * @returns {number}
 */
export function dot(a, b) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

/**
 * a - b → new Vec3.
 * @param {Vec3} a
 * @param {Vec3} b
 * @returns {Vec3}
 */
export function sub(a, b) {
  return new Vec3(a.x - b.x, a.y - b.y, a.z - b.z);
}

/**
 * a + b → new Vec3.
 * @param {Vec3} a
 * @param {Vec3} b
 * @returns {Vec3}
 */
export function add(a, b) {
  return new Vec3(a.x + b.x, a.y + b.y, a.z + b.z);
}

/**
 * v * s → new Vec3.
 * @param {Vec3} v
 * @param {number} s
 * @returns {Vec3}
 */
export function scale(v, s) {
  return new Vec3(v.x * s, v.y * s, v.z * s);
}

/**
 * Normalize → new Vec3.
 * @param {Vec3} v
 * @returns {Vec3}
 */
export function normalize(v) {
  return v.clone().normalize();
}

// ═══════════════════════════════════════════════════════
//  SCALAR UTILITIES
// ═══════════════════════════════════════════════════════

/**
 * Clamp value between min and max.
 * @param {number} val
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
export function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

/**
 * Linear interpolation.
 * @param {number} a
 * @param {number} b
 * @param {number} t
 * @returns {number}
 */
export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * Smooth step (Hermite interpolation).
 * @param {number} edge0
 * @param {number} edge1
 * @param {number} x
 * @returns {number}
 */
export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Map value from one range to another.
 * @param {number} value
 * @param {number} inMin
 * @param {number} inMax
 * @param {number} outMin
 * @param {number} outMax
 * @returns {number}
 */
export function mapRange(value, inMin, inMax, outMin, outMax) {
  return outMin + ((value - inMin) / (inMax - inMin)) * (outMax - outMin);
}

/**
 * Degrees to radians.
 * @param {number} deg
 * @returns {number}
 */
export function degToRad(deg) {
  return deg * (Math.PI / 180);
}

/**
 * Radians to degrees.
 * @param {number} rad
 * @returns {number}
 */
export function radToDeg(rad) {
  return rad * (180 / Math.PI);
}

// ═══════════════════════════════════════════════════════
//  GEOMETRY UTILITIES
// ═══════════════════════════════════════════════════════

/**
 * Closest point on line segment AB to point P.
 * Returns parameter t ∈ [0,1] and the closest point.
 * @param {Vec3} a - Segment start
 * @param {Vec3} b - Segment end
 * @param {Vec3} p - Query point
 * @returns {{ t: number, point: Vec3 }}
 */
export function closestPointOnSegment(a, b, p) {
  const ab = sub(b, a);
  const ap = sub(p, a);
  const abLenSq = ab.lengthSq();

  if (abLenSq < 1e-10) {
    return { t: 0, point: a.clone() };
  }

  const t = clamp(dot(ap, ab) / abLenSq, 0, 1);
  const point = new Vec3(
    a.x + ab.x * t,
    a.y + ab.y * t,
    a.z + ab.z * t
  );

  return { t, point };
}

/**
 * Closest points between two line segments.
 * Returns parameters (s, t) and the two closest points.
 * @param {Vec3} a1 - First segment start
 * @param {Vec3} b1 - First segment end
 * @param {Vec3} a2 - Second segment start
 * @param {Vec3} b2 - Second segment end
 * @returns {{ s: number, t: number, point1: Vec3, point2: Vec3 }}
 */
export function closestPointsBetweenSegments(a1, b1, a2, b2) {
  const d1 = sub(b1, a1);
  const d2 = sub(b2, a2);
  const r = sub(a1, a2);

  const a = dot(d1, d1);
  const e = dot(d2, d2);
  const f = dot(d2, r);

  if (a < 1e-10 && e < 1e-10) {
    return { s: 0, t: 0, point1: a1.clone(), point2: a2.clone() };
  }

  let s, t;

  if (a < 1e-10) {
    s = 0;
    t = clamp(f / e, 0, 1);
  } else {
    const c = dot(d1, r);
    if (e < 1e-10) {
      t = 0;
      s = clamp(-c / a, 0, 1);
    } else {
      const b = dot(d1, d2);
      const denom = a * e - b * b;

      s = denom !== 0 ? clamp((b * f - c * e) / denom, 0, 1) : 0;
      t = (b * s + f) / e;

      if (t < 0) {
        t = 0;
        s = clamp(-c / a, 0, 1);
      } else if (t > 1) {
        t = 1;
        s = clamp((b - c) / a, 0, 1);
      }
    }
  }

  const point1 = new Vec3(
    a1.x + d1.x * s,
    a1.y + d1.y * s,
    a1.z + d1.z * s
  );
  const point2 = new Vec3(
    a2.x + d2.x * t,
    a2.y + d2.y * t,
    a2.z + d2.z * t
  );

  return { s, t, point1, point2 };
}

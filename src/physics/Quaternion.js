/**
 * @fileoverview Phase 2 — Quaternion Mathematics.
 * 
 * Implements Hamilton's quaternion (1843) for gimbal-lock-free
 * 3D rotation representation.
 * 
 * From the physics study:
 * "اكتشف وليام هاميلتون عام 1843 أن الدوران في الفضاء الثلاثي يحتاج أربعة أرقام لا ثلاثة"
 * 
 * Quaternion: q = (x, y, z, w) = (sin(θ/2)·axis, cos(θ/2))
 * θ/2 because quaternion rotates twice to produce one 3D rotation.
 */

import { Vec3 } from '../utils/MathUtils.js';

/**
 * Unit quaternion for rotation representation.
 * Convention: q = (x, y, z, w) where w is the scalar part.
 */
export class Quat {
  /**
   * @param {number} x - i component
   * @param {number} y - j component
   * @param {number} z - k component
   * @param {number} w - scalar (real) component
   */
  constructor(x = 0, y = 0, z = 0, w = 1) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.w = w;
  }

  /** @returns {Quat} */
  clone() {
    return new Quat(this.x, this.y, this.z, this.w);
  }

  /**
   * Set components.
   * @param {number} x
   * @param {number} y
   * @param {number} z
   * @param {number} w
   * @returns {Quat} this
   */
  set(x, y, z, w) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.w = w;
    return this;
  }

  /**
   * Copy from another quaternion.
   * @param {Quat} q
   * @returns {Quat} this
   */
  copy(q) {
    this.x = q.x;
    this.y = q.y;
    this.z = q.z;
    this.w = q.w;
    return this;
  }

  /**
   * Set identity (no rotation).
   * Special case from document: q = (0, 0, 0, 1) means θ = 0°
   * @returns {Quat} this
   */
  identity() {
    return this.set(0, 0, 0, 1);
  }

  /**
   * Create from axis-angle representation.
   * q = (sin(θ/2)·axis, cos(θ/2))
   * 
   * From the document: "أي دوران يمكن وصفه بمحور دوران وزاوية دوران حوله"
   * 
   * @param {Vec3} axis - Unit rotation axis
   * @param {number} angle - Rotation angle in radians
   * @returns {Quat} this
   */
  setFromAxisAngle(axis, angle) {
    const halfAngle = angle / 2;
    const s = Math.sin(halfAngle);
    this.x = axis.x * s;
    this.y = axis.y * s;
    this.z = axis.z * s;
    this.w = Math.cos(halfAngle);
    return this;
  }

  /**
   * Squared length.
   * @returns {number}
   */
  lengthSq() {
    return this.x * this.x + this.y * this.y + this.z * this.z + this.w * this.w;
  }

  /**
   * Length (norm).
   * @returns {number}
   */
  length() {
    return Math.sqrt(this.lengthSq());
  }

  /**
   * Normalize to unit quaternion.
   * 
   * From the document: "يجب أن يظل الـ Quaternion دائماً قيمة وحدة"
   * "يُعاد التطبيع كل بضع frames لمنع تراكم أخطاء التقريب العددي"
   * 
   * @returns {Quat} this
   */
  normalize() {
    const len = this.length();
    if (len > 1e-10) {
      const invLen = 1 / len;
      this.x *= invLen;
      this.y *= invLen;
      this.z *= invLen;
      this.w *= invLen;
    } else {
      this.identity();
    }
    return this;
  }

  /**
   * Multiply: this = this × q (Hamilton product).
   * Used for composing rotations.
   * 
   * From the document: "تركيب الدورانات بالضرب المباشر"
   * 
   * @param {Quat} q
   * @returns {Quat} this
   */
  multiply(q) {
    const ax = this.x, ay = this.y, az = this.z, aw = this.w;
    const bx = q.x, by = q.y, bz = q.z, bw = q.w;

    this.x = aw * bx + ax * bw + ay * bz - az * by;
    this.y = aw * by - ax * bz + ay * bw + az * bx;
    this.z = aw * bz + ax * by - ay * bx + az * bw;
    this.w = aw * bw - ax * bx - ay * by - az * bz;

    return this;
  }

  /**
   * Premultiply: this = q × this
   * @param {Quat} q
   * @returns {Quat} this
   */
  premultiply(q) {
    const ax = q.x, ay = q.y, az = q.z, aw = q.w;
    const bx = this.x, by = this.y, bz = this.z, bw = this.w;

    this.x = aw * bx + ax * bw + ay * bz - az * by;
    this.y = aw * by - ax * bz + ay * bw + az * bx;
    this.z = aw * bz + ax * by - ay * bx + az * bw;
    this.w = aw * bw - ax * bx - ay * by - az * bz;

    return this;
  }

  /**
   * Update quaternion from angular velocity.
   * 
   * From the document (Phase 4 — Semi-implicit Euler for rotation):
   * ω_quat = (ωx, ωy, ωz, 0)    — convert ω to quaternion
   * q̇ = 0.5 × ω_quat × q        — rate of change
   * q += q̇ × dt                  — integrate
   * q = normalize(q)             — mandatory re-normalization
   * 
   * @param {Vec3} omega - Angular velocity (rad/s)
   * @param {number} dt - Timestep
   * @returns {Quat} this
   */
  integrateAngularVelocity(omega, dt) {
    // q̇ = 0.5 × (ωx, ωy, ωz, 0) × q
    const ox = omega.x, oy = omega.y, oz = omega.z;
    const qx = this.x, qy = this.y, qz = this.z, qw = this.w;

    // Hamilton product of (ox, oy, oz, 0) × (qx, qy, qz, qw):
    const dqx =  oy * qz - oz * qy + ox * qw;
    const dqy =  oz * qx - ox * qz + oy * qw;
    const dqz =  ox * qy - oy * qx + oz * qw;
    const dqw = -ox * qx - oy * qy - oz * qz;

    // q += 0.5 * dq * dt
    const halfDt = 0.5 * dt;
    this.x += dqx * halfDt;
    this.y += dqy * halfDt;
    this.z += dqz * halfDt;
    this.w += dqw * halfDt;

    // Re-normalize to maintain unit quaternion constraint
    this.normalize();

    return this;
  }

  /**
   * Rotate a vector by this quaternion.
   * v' = q × v × q* (conjugate sandwich)
   * @param {Vec3} v
   * @returns {Vec3} Rotated vector (new)
   */
  rotateVector(v) {
    const qx = this.x, qy = this.y, qz = this.z, qw = this.w;
    const vx = v.x, vy = v.y, vz = v.z;

    // t = 2 × (q_vec × v)
    const tx = 2 * (qy * vz - qz * vy);
    const ty = 2 * (qz * vx - qx * vz);
    const tz = 2 * (qx * vy - qy * vx);

    // v' = v + w × t + q_vec × t
    return new Vec3(
      vx + qw * tx + (qy * tz - qz * ty),
      vy + qw * ty + (qz * tx - qx * tz),
      vz + qw * tz + (qx * ty - qy * tx)
    );
  }

  /**
   * Conjugate: q* = (-x, -y, -z, w)
   * @returns {Quat} this
   */
  conjugate() {
    this.x = -this.x;
    this.y = -this.y;
    this.z = -this.z;
    return this;
  }

  /**
   * Spherical Linear Interpolation (SLERP).
   * 
   * From the document: "استيفاء سلس SLERP — انتقال ناعم بين اتجاهين لأغراض الرسم"
   * 
   * @param {Quat} target
   * @param {number} t - Interpolation parameter [0, 1]
   * @returns {Quat} this
   */
  slerp(target, t) {
    if (t === 0) return this;
    if (t === 1) return this.copy(target);

    let cosHalfAngle = this.x * target.x + this.y * target.y +
                       this.z * target.z + this.w * target.w;

    // Ensure shortest path
    let tx = target.x, ty = target.y, tz = target.z, tw = target.w;
    if (cosHalfAngle < 0) {
      cosHalfAngle = -cosHalfAngle;
      tx = -tx;
      ty = -ty;
      tz = -tz;
      tw = -tw;
    }

    let ratioA, ratioB;

    if (1.0 - cosHalfAngle > 1e-6) {
      const halfAngle = Math.acos(cosHalfAngle);
      const sinHalfAngle = Math.sin(halfAngle);
      ratioA = Math.sin((1 - t) * halfAngle) / sinHalfAngle;
      ratioB = Math.sin(t * halfAngle) / sinHalfAngle;
    } else {
      // Near-identical orientations: use linear interpolation
      ratioA = 1 - t;
      ratioB = t;
    }

    this.x = ratioA * this.x + ratioB * tx;
    this.y = ratioA * this.y + ratioB * ty;
    this.z = ratioA * this.z + ratioB * tz;
    this.w = ratioA * this.w + ratioB * tw;

    return this;
  }

  /**
   * Convert to Euler angles (for display purposes only).
   * @returns {{ pitch: number, yaw: number, roll: number }}
   */
  toEuler() {
    const sinr_cosp = 2 * (this.w * this.x + this.y * this.z);
    const cosr_cosp = 1 - 2 * (this.x * this.x + this.y * this.y);
    const roll = Math.atan2(sinr_cosp, cosr_cosp);

    const sinp = 2 * (this.w * this.y - this.z * this.x);
    const pitch = Math.abs(sinp) >= 1
      ? Math.sign(sinp) * Math.PI / 2
      : Math.asin(sinp);

    const siny_cosp = 2 * (this.w * this.z + this.x * this.y);
    const cosy_cosp = 1 - 2 * (this.y * this.y + this.z * this.z);
    const yaw = Math.atan2(siny_cosp, cosy_cosp);

    return { pitch, yaw, roll };
  }
}

/**
 * @fileoverview Phase 1 — Rigid Body State Representation.
 * 
 * Stores the complete physical state of a rigid body:
 * - Linear: position, velocity, acceleration, mass
 * - Angular: quaternion (orientation), angular velocity, angular acceleration, inertia
 * - Collider: shape type and parameters
 * 
 * From the physics study:
 * "يُعدّ تمثيل حالة الجسم الصلب خطوة أساسية لفهم كيفية تحرك الأجسام"
 */

import { Vec3 } from '../utils/MathUtils.js';
import { Quat } from './Quaternion.js';

/** @enum {string} */
export const ColliderType = {
  SPHERE:  'sphere',
  CAPSULE: 'capsule',
  PLANE:   'plane',
};

/** @enum {string} */
export const BodyType = {
  DYNAMIC:  'dynamic',
  STATIC:   'static',
  KINEMATIC: 'kinematic',
};

/** @enum {string} */
export const MotionState = {
  SLIDING:    'sliding',
  TRANSITION: 'transition',
  ROLLING:    'rolling',
  RESTING:    'resting',
};

/**
 * Rigid body for physics simulation.
 * Each body tracks both linear and angular state, matching the
 * parallel structure described in the physics document.
 */
export class RigidBody {
  /**
   * @param {Object} config
   * @param {string} config.id - Unique identifier
   * @param {string} config.label - Display name (e.g., "Ball", "Pin #3")
   * @param {number} config.mass - Mass in kg (0 = static)
   * @param {number} config.inertia - Moment of inertia (kg·m²)
   * @param {string} config.colliderType - ColliderType enum value
   * @param {Object} config.colliderParams - Shape-specific parameters
   * @param {string} [config.bodyType] - BodyType enum value
   */
  constructor(config) {
    // ── Identity ──
    this.id = config.id;
    this.label = config.label || config.id;
    this.bodyType = config.bodyType || BodyType.DYNAMIC;

    // ── Linear State (Phase 1) ──
    /** @type {Vec3} Center of mass position */
    this.position = new Vec3();

    /** @type {Vec3} Linear velocity (m/s) */
    this.velocity = new Vec3();

    /** @type {Vec3} Linear acceleration (computed each frame from forces) */
    this.acceleration = new Vec3();

    /** @type {number} Mass in kg */
    this.mass = config.mass;

    /** @type {number} Precomputed inverse mass (0 for static bodies) */
    this.inverseMass = config.mass > 0 ? 1 / config.mass : 0;

    // ── Angular State (Phase 1 + 2) ──
    /** @type {Quat} Orientation quaternion (unit quaternion) */
    this.quaternion = new Quat();

    /** @type {Vec3} Angular velocity ω (rad/s) */
    this.angularVelocity = new Vec3();

    /** @type {Vec3} Angular acceleration α (rad/s²) */
    this.angularAcceleration = new Vec3();

    /** @type {number} Moment of inertia I (kg·m²) */
    this.inertia = config.inertia;

    /** @type {number} Precomputed inverse inertia */
    this.inverseInertia = config.inertia > 0 ? 1 / config.inertia : 0;

    // ── Collider ──
    /** @type {string} ColliderType */
    this.colliderType = config.colliderType;

    /** @type {Object} Shape-specific params */
    this.colliderParams = config.colliderParams || {};

    // ── Force Accumulators (reset each frame) ──
    /** @type {Vec3} Total force this frame */
    this.force = new Vec3();

    /** @type {Vec3} Total torque this frame */
    this.torque = new Vec3();

    // ── Motion State ──
    /** @type {string} Current motion state */
    this.motionState = MotionState.SLIDING;

    /** @type {boolean} Whether body is awake (not sleeping) */
    this.awake = true;

    /** @type {number} Frames since velocity was below rest threshold */
    this.sleepCounter = 0;

    // ── Tracking ──
    /** @type {boolean} Whether this body has been knocked over (pins) */
    this.knocked = false;

    /** @type {number} Total collision count */
    this.collisionCount = 0;
  }

  /**
   * Is this body dynamic (affected by forces)?
   * @returns {boolean}
   */
  get isDynamic() {
    return this.bodyType === BodyType.DYNAMIC && this.mass > 0;
  }

  /**
   * Has the pin fallen over? (Tilted more than 45 degrees or fallen in pit)
   * @returns {boolean}
   */
  get isFallen() {
    if (this.colliderType !== ColliderType.CAPSULE) return false;
    
    // The local UP vector is (0,1,0). Rotated by quaternion, its Y component is:
    // up.y = 1 - 2 * (q.x*q.x + q.z*q.z)
    const upY = 1 - 2 * (this.quaternion.x * this.quaternion.x + this.quaternion.z * this.quaternion.z);
    
    // If upY < 0.707 (cos 45 deg), it's tilted more than 45 degrees.
    // Or if its center is below 0 (fell into the pit).
    return upY < 0.707 || this.position.y <= 0;
  }

  /**
   * Get speed (magnitude of velocity).
   * @returns {number}
   */
  get speed() {
    return this.velocity.length();
  }

  /**
   * Get angular speed (magnitude of angular velocity).
   * @returns {number}
   */
  get angularSpeed() {
    return this.angularVelocity.length();
  }

  /**
   * Get linear kinetic energy: ½mv²
   * @returns {number}
   */
  get kineticEnergy() {
    return 0.5 * this.mass * this.velocity.lengthSq();
  }

  /**
   * Get rotational kinetic energy: ½Iω²
   * @returns {number}
   */
  get rotationalEnergy() {
    return 0.5 * this.inertia * this.angularVelocity.lengthSq();
  }

  /**
   * Get total kinetic energy.
   * @returns {number}
   */
  get totalEnergy() {
    return this.kineticEnergy + this.rotationalEnergy;
  }

  /**
   * Get linear momentum: p = mv
   * @returns {Vec3}
   */
  get momentum() {
    return this.velocity.clone().scale(this.mass);
  }

  /**
   * Apply force at center of mass.
   * @param {Vec3} f - Force vector
   */
  applyForce(f) {
    this.force.add(f);
  }

  /**
   * Apply force at a world-space point (generates torque).
   * τ = r × F where r = point - position
   * @param {Vec3} f - Force vector
   * @param {Vec3} point - World-space application point
   */
  applyForceAtPoint(f, point) {
    this.force.add(f);
    // r = point - position
    const rx = point.x - this.position.x;
    const ry = point.y - this.position.y;
    const rz = point.z - this.position.z;
    // τ = r × F
    this.torque.x += ry * f.z - rz * f.y;
    this.torque.y += rz * f.x - rx * f.z;
    this.torque.z += rx * f.y - ry * f.x;
  }

  /**
   * Apply torque directly.
   * @param {Vec3} t - Torque vector
   */
  applyTorque(t) {
    this.torque.add(t);
  }

  /**
   * Apply impulse at center of mass (instantaneous velocity change).
   * Δv = J / m
   * @param {Vec3} impulse
   */
  applyImpulse(impulse) {
    this.velocity.addScaled(impulse, this.inverseMass);
  }

  /**
   * Apply impulse at a point (changes both linear and angular velocity).
   * Δv = J / m
   * Δω = I⁻¹ × (r × J)
   * @param {Vec3} impulse
   * @param {Vec3} point - World-space contact point
   */
  applyImpulseAtPoint(impulse, point) {
    // Linear: Δv = J / m
    this.velocity.addScaled(impulse, this.inverseMass);

    // Angular: Δω = I⁻¹ × (r × J)
    const rx = point.x - this.position.x;
    const ry = point.y - this.position.y;
    const rz = point.z - this.position.z;
    // r × J
    const torqueX = ry * impulse.z - rz * impulse.y;
    const torqueY = rz * impulse.x - rx * impulse.z;
    const torqueZ = rx * impulse.y - ry * impulse.x;

    this.angularVelocity.x += torqueX * this.inverseInertia;
    this.angularVelocity.y += torqueY * this.inverseInertia;
    this.angularVelocity.z += torqueZ * this.inverseInertia;
  }

  /**
   * Clear force and torque accumulators.
   * Called at the start of each physics step.
   */
  clearForces() {
    this.force.set(0, 0, 0);
    this.torque.set(0, 0, 0);
  }

  /**
   * Set position.
   * @param {number} x
   * @param {number} y
   * @param {number} z
   * @returns {RigidBody} this (for chaining)
   */
  setPosition(x, y, z) {
    this.position.set(x, y, z);
    return this;
  }

  /**
   * Set velocity.
   * @param {number} x
   * @param {number} y
   * @param {number} z
   * @returns {RigidBody} this
   */
  setVelocity(x, y, z) {
    this.velocity.set(x, y, z);
    return this;
  }

  /**
   * Set angular velocity.
   * @param {number} x
   * @param {number} y
   * @param {number} z
   * @returns {RigidBody} this
   */
  setAngularVelocity(x, y, z) {
    this.angularVelocity.set(x, y, z);
    return this;
  }

  /**
   * Get capsule segment endpoints in world space.
   * Only valid for CAPSULE collider type.
   * @returns {{ a: Vec3, b: Vec3 }}
   */
  getCapsuleEndpoints() {
    const halfHeight = (this.colliderParams.height || 0.38) / 2;
    const r = this.colliderParams.radius || 0.03;
    const halfInner = halfHeight - r;

    // Local-space endpoints along Y axis, shifted by the Center of Mass offset
    // If CM is lower than the geometric center, cmOffset is negative, shifting the shape UP relative to CM.
    const cmOffset = this.colliderParams.cmOffset || 0;
    const localA = new Vec3(0, -halfInner - cmOffset, 0);
    const localB = new Vec3(0, halfInner - cmOffset, 0);

    // Rotate by quaternion
    const worldA = this.quaternion.rotateVector(localA).add(this.position);
    const worldB = this.quaternion.rotateVector(localB).add(this.position);

    return { a: worldA, b: worldB };
  }
}

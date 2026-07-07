/**
 * @fileoverview Phase 3 — Newton's Laws for Rigid Bodies.
 * 
 * Accumulates forces and computes accelerations:
 * - Linear:  a = ΣF / m
 * - Angular: α = Στ / I
 * 
 * Forces on the ball:
 * 1. Gravity: F_g = (0, -mg, 0)
 * 2. Normal:  F_N = (0, mg, 0) — cancels gravity on Y
 * 3. Friction (longitudinal): opposes velocity along lane
 * 4. Friction (lateral / Hook): perpendicular to velocity (from HookBallModel)
 * 5. Torque: τ = r × F_friction (contact point generates rotation)
 */

import { Vec3 } from '../utils/MathUtils.js';
import { GRAVITY } from '../config/PhysicsConstants.js';
import { MotionState } from './RigidBody.js';

/**
 * Computes forces and accelerations for all dynamic bodies.
 */
export class NewtonSolver {
  /**
   * @param {import('./FrictionModel.js').FrictionModel} frictionModel
   * @param {import('./HookBallModel.js').HookBallModel} hookModel
   */
  constructor(frictionModel, hookModel) {
    this.frictionModel = frictionModel;
    this.hookModel = hookModel;

    // Reusable vectors to avoid allocation in hot path
    this._gravityForce = new Vec3();
    this._frictionForce = new Vec3();
    this._hookForce = new Vec3();
    this._contactPoint = new Vec3();
    this._torque = new Vec3();
  }

  /**
   * Compute and apply all forces for a body on the lane.
   * Implements the full force analysis from Phase 3 of the document.
   * 
   * @param {import('./RigidBody.js').RigidBody} body
   * @param {number} mu_k - Kinetic friction coefficient at current position
   * @param {number} mu_r - Rolling friction coefficient at current position
   * @param {boolean} isBall - Whether this body is the bowling ball (vs a pin)
   */
  computeForces(body, mu_k, mu_r, isBall) {
    if (!body.isDynamic || !body.awake) return;

    body.clearForces();

    const mg = body.mass * GRAVITY;

    // ── Gravity + Normal Force ──
    // On Y axis: F_g + F_N = 0 (ball stays on surface)
    // Net vertical force is zero for objects on the lane

    // Always apply gravity. Floor constraints or pit will handle the rest.
    this._gravityForce.set(0, -mg, 0);
    body.applyForce(this._gravityForce);

    // ── Friction Forces (only when on the lane surface) ──
    if (!isBall || body.position.y > (body.colliderParams.radius || 0) + 0.01 || body.position.z > 19.2) {
      // Body is in the air or in the pit — no friction
      return;
    }

    const speed = Math.sqrt(body.velocity.x * body.velocity.x + body.velocity.z * body.velocity.z);
    const angularSpeed = body.angularVelocity.length();

    if (speed < 0.001 && angularSpeed < 0.01) {
      body.motionState = MotionState.RESTING;
      return;
    }

    // Get radius for contact calculations
    const radius = body.colliderParams.radius || 0.108;

    // ── Determine motion state ──
    const contactVelocity = this.frictionModel.computeContactVelocity(body, radius);
    const contactSpeed = contactVelocity.length();

    // Update motion state based on FORWARD contact velocity (Z axis)
    // A ball can be "rolling" forward while still slipping laterally (Hooking).
    const forwardSlip = Math.abs(contactVelocity.z);
    
    if (forwardSlip > 0.1) {
      body.motionState = MotionState.SLIDING;
    } else if (forwardSlip > 0.01) {
      body.motionState = MotionState.TRANSITION;
    } else {
      body.motionState = MotionState.ROLLING;
    }

    // ── Apply friction based on state ──
    if (body.motionState === MotionState.SLIDING || body.motionState === MotionState.TRANSITION) {
      // Kinetic friction — opposes motion
      this.frictionModel.computeSlidingFriction(body, mu_k, mg, radius, this._frictionForce, this._torque);
      body.applyForce(this._frictionForce);
      body.applyTorque(this._torque);
    } else {
      // Rolling friction — very low resistance
      this.frictionModel.computeRollingFriction(body, mu_r, mg, this._frictionForce);
      body.applyForce(this._frictionForce);
    }

    // ── Hook Force (lateral friction from tilted spin axis) ──
    if (isBall && (body.motionState === MotionState.ROLLING || body.motionState === MotionState.TRANSITION)) {
      this.hookModel.computeHookForce(body, mu_k, mg, this._hookForce);
      body.applyForce(this._hookForce);
      
      // Hook force is applied at the contact point, so it generates torque!
      // This torque reduces w.z, aligning the spin axis with velocity and terminating the hook.
      this._torque.set(
        -radius * this._hookForce.z,
        0,
        radius * this._hookForce.x
      );
      body.applyTorque(this._torque);
    }

    // ── Compute accelerations from accumulated forces ──
    // a = ΣF / m
    body.acceleration.set(
      body.force.x * body.inverseMass,
      body.force.y * body.inverseMass,
      body.force.z * body.inverseMass
    );

    // α = Στ / I
    body.angularAcceleration.set(
      body.torque.x * body.inverseInertia,
      body.torque.y * body.inverseInertia,
      body.torque.z * body.inverseInertia
    );
  }

  /**
   * Apply gravity and basic forces to a pin body.
   * Pins have simpler force computation (no Hook, no oil zones).
   * @param {import('./RigidBody.js').RigidBody} body
   */
  computePinForces(body) {
    if (!body.isDynamic || !body.awake) return;

    body.clearForces();

    const mg = body.mass * GRAVITY;

    // Gravity always
    this._gravityForce.set(0, -mg, 0);
    body.applyForce(this._gravityForce);

    // Simple floor friction if on the ground
    const speed = body.velocity.length();
    if (speed > 0.01 && body.position.y < 0.25) {
      const frictionMag = 0.5 * mg;
      this._frictionForce.set(
        -body.velocity.x / speed * frictionMag,
        0,
        -body.velocity.z / speed * frictionMag
      );
      body.applyForce(this._frictionForce);
    }

    // Compute accelerations
    body.acceleration.set(
      body.force.x * body.inverseMass,
      body.force.y * body.inverseMass,
      body.force.z * body.inverseMass
    );

    body.angularAcceleration.set(
      body.torque.x * body.inverseInertia,
      body.torque.y * body.inverseInertia,
      body.torque.z * body.inverseInertia
    );
  }
}

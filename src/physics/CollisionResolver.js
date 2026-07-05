/**
 * @fileoverview Phase 7b — Collision Response (Impulse Method).
 * 
 * From the document:
 * "التصادم يحدث في زمن قصير جداً — نظرياً لحظي"
 * "الـ Impulse هو التغيير المباشر في الزخم ويتجاوز مشكلة الزمن القصير كلياً"
 * 
 * Impulse derivation (document steps 1-4):
 * 
 * Step 1: v_rel = (vA + ωA×rA) - (vB + ωB×rB)
 * Step 2: v_n = dot(v_rel, n̂) — if > 0, bodies separating → skip
 * Step 3: j = -(1+e) × v_n / (1/mA + 1/mB + |rA×n̂|²/IA + |rB×n̂|²/IB)
 * Step 4: Apply: vA += j/mA × n̂, ωA += I⁻¹ × (rA × j·n̂)
 * 
 * Plus friction impulse (tangential Coulomb friction cone).
 */

import { Vec3, cross, dot, sub } from '../utils/MathUtils.js';
import {
  RESTITUTION_BALL_PIN, RESTITUTION_PIN_PIN,
  RESTITUTION_BALL_FLOOR, RESTITUTION_PIN_FLOOR,
  MU_COLLISION, PENETRATION_CORRECTION, PENETRATION_SLOP
} from '../config/PhysicsConstants.js';
import { ColliderType } from './RigidBody.js';

export class CollisionResolver {
  constructor(eventBus = null) {
    this.eventBus = eventBus;
    // Reusable temporary vectors
    this._rA = new Vec3();
    this._rB = new Vec3();
    this._vRelA = new Vec3();
    this._vRelB = new Vec3();
    this._vRel = new Vec3();
    this._impulse = new Vec3();
    this._tangent = new Vec3();
    this._correction = new Vec3();
  }

  /**
   * Resolve a collision using the impulse method.
   * 
   * @param {import('./CollisionDetector.js').CollisionInfo} contact
   * @param {import('./Integrator.js').Integrator} integrator - To wake up sleeping bodies
   */
  resolve(contact, integrator) {
    const { bodyA, bodyB, normal, contactPoint, depth } = contact;

    // Determine restitution coefficient
    const e = this._getRestitution(bodyA, bodyB);

    // ── Step 1: Relative velocity at contact point ──
    // rA = contactPoint - posA
    this._rA.set(
      contactPoint.x - bodyA.position.x,
      contactPoint.y - bodyA.position.y,
      contactPoint.z - bodyA.position.z
    );

    // Velocity at contact point for body A: vA + ωA × rA
    const wAxrA = cross(bodyA.angularVelocity, this._rA);
    this._vRelA.set(
      bodyA.velocity.x + wAxrA.x,
      bodyA.velocity.y + wAxrA.y,
      bodyA.velocity.z + wAxrA.z
    );

    if (bodyB) {
      // rB = contactPoint - posB
      this._rB.set(
        contactPoint.x - bodyB.position.x,
        contactPoint.y - bodyB.position.y,
        contactPoint.z - bodyB.position.z
      );

      const wBxrB = cross(bodyB.angularVelocity, this._rB);
      this._vRelB.set(
        bodyB.velocity.x + wBxrB.x,
        bodyB.velocity.y + wBxrB.y,
        bodyB.velocity.z + wBxrB.z
      );
    } else {
      this._rB.set(0, 0, 0);
      this._vRelB.set(0, 0, 0);
    }

    // v_rel = vA_contact - vB_contact
    this._vRel.set(
      this._vRelA.x - this._vRelB.x,
      this._vRelA.y - this._vRelB.y,
      this._vRelA.z - this._vRelB.z
    );

    // ── Step 2: Normal component ──
    const vn = dot(this._vRel, normal);

    // If separating, do nothing
    if (vn > 0) return;

    // ── Step 3: Compute impulse magnitude ──
    // Denominator terms (from document):
    // 1/mA + 1/mB + |rA×n̂|²/IA + |rB×n̂|²/IB
    const invMassA = bodyA.inverseMass;
    const invMassB = bodyB ? bodyB.inverseMass : 0;
    const invInertiaA = bodyA.inverseInertia;
    const invInertiaB = bodyB ? bodyB.inverseInertia : 0;

    const rAxN = cross(this._rA, normal);
    const rAxN_sq = rAxN.lengthSq();

    let rBxN_sq = 0;
    if (bodyB) {
      const rBxN = cross(this._rB, normal);
      rBxN_sq = rBxN.lengthSq();
    }

    const denominator = invMassA + invMassB +
                        rAxN_sq * invInertiaA +
                        rBxN_sq * invInertiaB;

    if (denominator < 1e-10) return;

    // j = -(1 + e) × v_n / denominator
    const j = -(1 + e) * vn / denominator;

    // ── Step 4: Apply impulse ──
    this._impulse.set(
      normal.x * j,
      normal.y * j,
      normal.z * j
    );

    // Body A: positive impulse
    bodyA.applyImpulseAtPoint(this._impulse, contactPoint);

    // Body B: negative impulse (Newton's 3rd law)
    if (bodyB && bodyB.isDynamic) {
      const negImpulse = new Vec3(-this._impulse.x, -this._impulse.y, -this._impulse.z);
      bodyB.applyImpulseAtPoint(negImpulse, contactPoint);
    }

    // ── Friction Impulse (tangential) ──
    this._applyFrictionImpulse(bodyA, bodyB, normal, contactPoint, j);

    // ── Position Correction (prevent sinking) ──
    this._correctPenetration(bodyA, bodyB, normal, depth);

    // ── Wake up sleeping bodies ──
    if (integrator) {
      integrator.wakeUp(bodyA);
      if (bodyB) integrator.wakeUp(bodyB);
    }

    // Track collisions
    bodyA.collisionCount++;
    if (bodyB) bodyB.collisionCount++;

    // Emit collision event for Audio/VFX
    if (this.eventBus && j > 0) {
      const isPinPin = (bodyA.colliderType === 1 && bodyB?.colliderType === 1); // 1 = CAPSULE
      this.eventBus.emit('physics:impact', {
        contactPoint: contactPoint.clone(),
        impulseMagnitude: j,
        isPinPin,
        bodyA,
        bodyB
      });
    }
  }

  /**
   * Apply friction impulse (tangential component).
   * 
   * From the document:
   * "المركّب المماسي: t̂ = normalize(v_rel - v_n × n̂)"
   * "القيد: لا يتجاوز الحد الفيزيائي الأقصى (Coulomb friction cone)"
   * 
   * @private
   */
  _applyFrictionImpulse(bodyA, bodyB, normal, contactPoint, jNormal) {
    // Tangent velocity: v_tangent = v_rel - (v_rel · n̂) × n̂
    const vnComponent = dot(this._vRel, normal);
    this._tangent.set(
      this._vRel.x - vnComponent * normal.x,
      this._vRel.y - vnComponent * normal.y,
      this._vRel.z - vnComponent * normal.z
    );

    const tangentSpeed = this._tangent.length();
    if (tangentSpeed < 0.001) return;

    // t̂ = normalize(tangent)
    this._tangent.scale(1 / tangentSpeed);

    // Friction impulse magnitude
    const invMassA = bodyA.inverseMass;
    const invMassB = bodyB ? bodyB.inverseMass : 0;
    const invInertiaA = bodyA.inverseInertia;
    const invInertiaB = bodyB ? bodyB.inverseInertia : 0;

    const rAxT = cross(this._rA, this._tangent);
    let rBxT_sq = 0;
    if (bodyB) {
      const rBxT = cross(this._rB, this._tangent);
      rBxT_sq = rBxT.lengthSq();
    }

    const denomT = invMassA + invMassB +
                   rAxT.lengthSq() * invInertiaA +
                   rBxT_sq * invInertiaB;

    if (denomT < 1e-10) return;

    let jt = -dot(this._vRel, this._tangent) / denomT;

    // Coulomb friction cone: |j_t| ≤ μ × |j_n|
    const maxFriction = MU_COLLISION * Math.abs(jNormal);
    jt = Math.max(-maxFriction, Math.min(maxFriction, jt));

    // Apply friction impulse
    const frictionImpulse = new Vec3(
      this._tangent.x * jt,
      this._tangent.y * jt,
      this._tangent.z * jt
    );

    bodyA.applyImpulseAtPoint(frictionImpulse, contactPoint);

    if (bodyB && bodyB.isDynamic) {
      const negFI = new Vec3(-frictionImpulse.x, -frictionImpulse.y, -frictionImpulse.z);
      bodyB.applyImpulseAtPoint(negFI, contactPoint);
    }
  }

  /**
   * Position correction to prevent bodies from sinking into each other.
   * Uses Baumgarte stabilization.
   * @private
   */
  _correctPenetration(bodyA, bodyB, normal, depth) {
    const correctionDepth = Math.max(depth - PENETRATION_SLOP, 0);
    if (correctionDepth <= 0) return;

    const invMassA = bodyA.inverseMass;
    const invMassB = bodyB ? bodyB.inverseMass : 0;
    const totalInvMass = invMassA + invMassB;

    if (totalInvMass < 1e-10) return;

    const correctionMag = correctionDepth * PENETRATION_CORRECTION / totalInvMass;

    bodyA.position.addScaled(normal, correctionMag * invMassA);

    if (bodyB && bodyB.isDynamic) {
      bodyB.position.addScaled(normal, -correctionMag * invMassB);
    }
  }

  /**
   * Get restitution coefficient based on body types.
   * @private
   */
  _getRestitution(bodyA, bodyB) {
    if (!bodyB) {
      // Floor collision
      if (bodyA.colliderType === 'sphere') return RESTITUTION_BALL_FLOOR;
      return RESTITUTION_PIN_FLOOR;
    }

    const isABall = bodyA.colliderType === 'sphere';
    const isBBall = bodyB.colliderType === 'sphere';

    if (isABall || isBBall) return RESTITUTION_BALL_PIN;
    return RESTITUTION_PIN_PIN;
  }

  /**
   * Handle floor collision response (simplified: floor is infinite mass static).
   * @param {import('./CollisionDetector.js').CollisionInfo} contact
   * @param {import('./Integrator.js').Integrator} integrator
   */
  resolveFloor(contact, integrator) {
    const { bodyA, normal, depth, contactPoint } = contact;

    // Simple floor bounce
    const vn = dot(bodyA.velocity, normal);

    if (vn < 0) {
      const e = bodyA.colliderType === 'sphere' ? RESTITUTION_BALL_FLOOR : RESTITUTION_PIN_FLOOR;
      const jn = -(1 + e) * vn;

      bodyA.velocity.addScaled(normal, jn);
    }

    // Position correction: push body out of floor
    if (depth > 0) {
      bodyA.position.addScaled(normal, depth);
    }
  }

  /**
   * Handle wall collision response.
   * @param {import('./CollisionDetector.js').CollisionInfo} contact
   */
  resolveWall(contact) {
    const { bodyA, normal, depth } = contact;

    const vn = dot(bodyA.velocity, normal);

    if (vn < 0) {
      const e = 0.2;
      bodyA.velocity.addScaled(normal, -(1 + e) * vn);
    }

    if (depth > 0) {
      bodyA.position.addScaled(normal, depth);
    }
  }
}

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
    
    // Vector from center of mass to contact point
    const rA = sub(contactPoint, bodyA.position);
    
    // Contact velocity: v_contact = v + ω x r
    const vA_contact = new Vec3(
      bodyA.velocity.x + (bodyA.angularVelocity.y * rA.z - bodyA.angularVelocity.z * rA.y),
      bodyA.velocity.y + (bodyA.angularVelocity.z * rA.x - bodyA.angularVelocity.x * rA.z),
      bodyA.velocity.z + (bodyA.angularVelocity.x * rA.y - bodyA.angularVelocity.y * rA.x)
    );

    const vn = dot(vA_contact, normal);

    // If approaching the floor, apply bounce and friction impulse
    if (vn < 0) {
      const e = bodyA.colliderType === 'sphere' ? RESTITUTION_BALL_FLOOR : RESTITUTION_PIN_FLOOR;
      
      // Calculate angular factor for impulse denominator
      // rxn = rA x normal
      const rxn = new Vec3(
        rA.y * normal.z - rA.z * normal.y,
        rA.z * normal.x - rA.x * normal.z,
        rA.x * normal.y - rA.y * normal.x
      );
      
      const invI = bodyA.inverseInertia;
      const rxn_I = new Vec3(rxn.x * invI, rxn.y * invI, rxn.z * invI);
      
      // torqueCrossR = rxn_I x rA
      const torqueCrossR = new Vec3(
        rxn_I.y * rA.z - rxn_I.z * rA.y,
        rxn_I.z * rA.x - rxn_I.x * rA.z,
        rxn_I.x * rA.y - rxn_I.y * rA.x
      );
      
      const angularFactor = dot(torqueCrossR, normal);
      const denominator = bodyA.inverseMass + angularFactor;
      
      const j = -(1 + e) * vn / denominator;
      
      // Apply normal impulse
      const impulse = new Vec3(normal.x * j, normal.y * j, normal.z * j);
      bodyA.applyImpulseAtPoint(impulse, contactPoint);
      
      // Apply floor friction impulse
      // v_tangent = vA_contact - vn * normal
      const vTangent = new Vec3(
        vA_contact.x - vn * normal.x,
        vA_contact.y - vn * normal.y,
        vA_contact.z - vn * normal.z
      );
      
      const vtLen = vTangent.length();
      if (vtLen > 0.01) {
        const t = new Vec3(vTangent.x / vtLen, vTangent.y / vtLen, vTangent.z / vtLen);
        
        // rxn for tangent
        const rxt = new Vec3(
          rA.y * t.z - rA.z * t.y,
          rA.z * t.x - rA.x * t.z,
          rA.x * t.y - rA.y * t.x
        );
        const rxt_I = new Vec3(rxt.x * invI, rxt.y * invI, rxt.z * invI);
        const tCrossR = new Vec3(
          rxt_I.y * rA.z - rxt_I.z * rA.y,
          rxt_I.z * rA.x - rxt_I.x * rA.z,
          rxt_I.x * rA.y - rxt_I.y * rA.x
        );
        
        const denomT = bodyA.inverseMass + dot(tCrossR, t);
        const jt = -vtLen / denomT;
        
        // Coulomb friction limit
        const mu = bodyA.colliderType === 'sphere' ? 0.1 : 0.3; // Pins slide with mu=0.3
        const maxFriction = j * mu;
        const clampedJt = Math.max(jt, -maxFriction);
        
        const frictionImpulse = new Vec3(t.x * clampedJt, t.y * clampedJt, t.z * clampedJt);
        bodyA.applyImpulseAtPoint(frictionImpulse, contactPoint);
      }
    }

    // Position correction: push body out of floor
    if (depth > 0) {
      // For capsules, we only want to correct the endpoint, but we push the whole body.
      // A small slop prevents jitter
      const correction = Math.max(depth - PENETRATION_SLOP, 0) * PENETRATION_CORRECTION;
      if (correction > 0) {
        bodyA.position.addScaled(normal, correction);
        
        // --- FIX FOR TILTED PINS FREEZING ---
        // Basic position correction translates the CM without generating torque.
        // For a capsule with a rounded base, resting at a tilt should generate a massive tipping torque
        // because the contact point is offset from the center of mass.
        // We simulate the resting normal force torque here to ensure tilted pins fall over.
        if (bodyA.colliderType === 'capsule' && !bodyA.isFallen) {
          // Approximate resting normal force (mg)
          const mg = bodyA.mass * 9.81;
          
          // Torque = rA x Normal
          const tippingTorque = new Vec3(
            rA.y * normal.z - rA.z * normal.y,
            rA.z * normal.x - rA.x * normal.z,
            rA.x * normal.y - rA.y * normal.x
          );
          
          // Scale torque by mg
          tippingTorque.scale(mg); 
          bodyA.applyTorque(tippingTorque);
          
          // Wake up the body so it can fall!
          integrator.wakeUp(bodyA);
        }
      }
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

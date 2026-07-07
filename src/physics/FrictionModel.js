/**
 * @fileoverview Phase 5 — Friction Physics in Bowling.
 * 
 * Core concept: Contact Point Velocity
 * v_contact = v - ω × r
 * 
 * Three states:
 * - Sliding (v_contact > 0): Full kinetic friction μk decelerates v, accelerates ω
 * - Transition (v_contact → 0): Approaching pure rolling
 * - Rolling (v_contact = 0, v = ω·r): Only rolling friction μr
 * 
 * Oil Pattern: μ varies with Z position on the lane
 * - Oiled zone (0–12m): μk ≈ 0.03, μr ≈ 0.005
 * - Dry zone (12–18.3m): μk ≈ 0.12, μr ≈ 0.01
 * 
 * From the document:
 * "الفارق الجوهري: α مستقل عن كتلة الكرة — يعتمد فقط على μk و r"
 * "نفس قوة الاحتكاك تغير الحالتين الخطية والدورانية في اتجاهين معاكسين"
 */

import { Vec3, cross, sub } from '../utils/MathUtils.js';
import {
  OIL_ZONE_END, DRY_ZONE_START,
  MU_KINETIC_OIL, MU_KINETIC_DRY,
  MU_ROLLING_OIL, MU_ROLLING_DRY,
  BALL_RADIUS
} from '../config/PhysicsConstants.js';

/**
 * Friction model implementing Sliding → Rolling transition with oil pattern.
 */
export class FrictionModel {
  constructor() {
    // Reusable vectors
    this._contactVel = new Vec3();
    this._rVec = new Vec3(0, -BALL_RADIUS, 0); // Contact point: directly below center
    this._omegaCrossR = new Vec3();
  }

  /**
   * Get friction coefficients based on ball's Z position (oil pattern).
   * 
   * From the document:
   * "المسار ليس بمعامل احتكاك موحد — نمط الزيت يُنشئ منطقتين"
   * 
   * @param {number} z - Ball Z position on lane
   * @returns {{ mu_k: number, mu_r: number }}
   */
  getFrictionCoefficients(z) {
    if (z < OIL_ZONE_END) {
      // Oiled zone: very low friction
      // Smooth transition at boundary
      const blend = Math.max(0, (z - OIL_ZONE_END + 1.5) / 1.5);
      return {
        mu_k: MU_KINETIC_OIL + (MU_KINETIC_DRY - MU_KINETIC_OIL) * blend,
        mu_r: MU_ROLLING_OIL + (MU_ROLLING_DRY - MU_ROLLING_OIL) * blend,
      };
    } else {
      // Dry wood zone: high friction
      return {
        mu_k: MU_KINETIC_DRY,
        mu_r: MU_ROLLING_DRY,
      };
    }
  }

  /**
   * Compute contact point velocity.
   * v_contact = v - ω × r
   * 
   * From the document:
   * "v = السرعة الخطية للمركز (تدفع نقطة التماس للأمام)"
   * "ω·r = السرعة الدورانية عند التماس (تدفعها للخلف)"
   * 
   * @param {import('./RigidBody.js').RigidBody} body
   * @param {number} radius
   * @returns {Vec3} Contact velocity (only X,Z components matter for lane)
   */
  computeContactVelocity(body, radius) {
    // r = vector from center to contact point = (0, -radius, 0)
    this._rVec.set(0, -radius, 0);

    // ω × r
    this._omegaCrossR.set(
      body.angularVelocity.y * this._rVec.z - body.angularVelocity.z * this._rVec.y,
      body.angularVelocity.z * this._rVec.x - body.angularVelocity.x * this._rVec.z,
      body.angularVelocity.x * this._rVec.y - body.angularVelocity.y * this._rVec.x
    );

    // v_contact = v + ω × r
    this._contactVel.set(
      body.velocity.x + this._omegaCrossR.x,
      0, // Y component irrelevant for lane surface
      body.velocity.z + this._omegaCrossR.z
    );

    return this._contactVel;
  }

  /**
   * Compute sliding (kinetic) friction force and torque.
   * 
   * From the document:
   * "a_linear = -μk × g"              (deceleration)
   * "α = (5/2) × μk × g / r"         (angular acceleration — mass cancels!)
   * "τ = r × F_friction"              (torque from friction at contact)
   * 
   * Key insight: "نفس قوة الاحتكاك تغير الحالتين الخطية والدورانية في اتجاهين معاكسين"
   * The SAME friction force simultaneously:
   * - Decelerates linear velocity (opposes motion)
   * - Accelerates angular velocity (builds spin via torque)
   * 
   * @param {import('./RigidBody.js').RigidBody} body
   * @param {number} mu_k - Kinetic friction coefficient
   * @param {number} normalForce - mg
   * @param {number} radius - Ball radius
   * @param {Vec3} outForce - Output friction force
   * @param {Vec3} outTorque - Output torque
   */
  computeSlidingFriction(body, mu_k, normalForce, radius, outForce, outTorque) {
    // Contact velocity determines friction direction
    const cv = this.computeContactVelocity(body, radius);
    const cvSpeed = cv.length();

    if (cvSpeed < 0.001) {
      outForce.set(0, 0, 0);
      outTorque.set(0, 0, 0);
      return;
    }

    // Friction force magnitude: F = μk × N
    const frictionMag = mu_k * normalForce;

    // Anisotropic friction: lateral sliding friction is significantly reduced
    // so the ball doesn't hook prematurely while sliding in the oil zone.
    const LATERAL_FRICTION_FACTOR = 0.1; // 10% lateral grip during sliding

    let dirX = -cv.x * LATERAL_FRICTION_FACTOR;
    let dirZ = -cv.z;

    const biasedSpeed = Math.sqrt(dirX * dirX + dirZ * dirZ);
    if (biasedSpeed > 0.001) {
      dirX /= biasedSpeed;
      dirZ /= biasedSpeed;
    } else {
      dirX = 0;
      dirZ = 0;
    }

    // F_friction (opposes sliding at contact point)
    outForce.set(
      dirX * frictionMag,
      0,
      dirZ * frictionMag
    );

    // τ = r × F_friction
    // r = (0, -radius, 0), F = (Fx, 0, Fz)
    // Cross product: ((-radius)×Fz - 0, 0 - 0, 0 - (-radius)×Fx)
    //              = (-radius×Fz, 0, radius×Fx)
    outTorque.set(
      -radius * outForce.z,
      0,
      radius * outForce.x
    );
  }

  /**
   * Compute rolling friction (very low resistance).
   * Applied once v_contact ≈ 0 (pure rolling achieved).
   * 
   * @param {import('./RigidBody.js').RigidBody} body
   * @param {number} mu_r - Rolling friction coefficient
   * @param {number} normalForce - mg
   * @param {Vec3} outForce - Output friction force
   */
  computeRollingFriction(body, mu_r, normalForce, outForce) {
    const speed = Math.sqrt(body.velocity.x * body.velocity.x + body.velocity.z * body.velocity.z);

    if (speed < 0.001) {
      outForce.set(0, 0, 0);
      return;
    }

    const frictionMag = mu_r * normalForce;

    outForce.set(
      (-body.velocity.x / speed) * frictionMag,
      0,
      (-body.velocity.z / speed) * frictionMag
    );
  }
}

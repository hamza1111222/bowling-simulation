/**
 * @fileoverview Phase 6 — Hook Ball: Lateral Force from Tilted Spin Axis.
 * 
 * The Hook effect is NOT from Magnus (air pressure) — it's from FRICTION.
 * 
 * Core mechanism:
 * When spin axis ω̂ is NOT parallel to velocity v̂, the angle θ between them
 * creates a lateral component of contact velocity, which generates lateral
 * friction, which curves the ball's path.
 * 
 * sin(θ) = |ω̂ × v̂|
 * F_lateral = μ × m × g × sin(θ)
 * direction = normalize(ω̂ × v̂)
 * 
 * From the document:
 * "الـ Hook لا يحدث لأي كرة — يحدث فقط عندما يكون محور الدوران غير موازٍ لاتجاه الحركة"
 * "في البولينغ: الكرة على الأرض — لا هواء مؤثر. الـ Hook ناتج عن الاحتكاك الجانبي فقط"
 * 
 * Why Hook is delayed:
 * 1. Oil zone: μ ≈ 0.03 → F_lateral negligible
 * 2. Ball still sliding → linear KE dominates
 * 3. Dry zone: μ jumps + Rolling → Hook strikes
 * 
 * Why Hook self-terminates:
 * As ball curves, v̂ aligns with ω̂ → θ → 0 → F_lateral → 0
 */

import { Vec3 } from '../utils/MathUtils.js';

/**
 * Computes the Hook Ball lateral force.
 */
export class HookBallModel {
  constructor() {
    this._spinAxis = new Vec3();
    this._velDir = new Vec3();
    this._crossProduct = new Vec3();

    /** @type {number} Current sin(θ) — exposed for UI display */
    this.currentSinTheta = 0;

    /** @type {number} Current Hook force magnitude (N) */
    this.currentHookForce = 0;

    /** @type {Vec3} Current Hook force direction */
    this.hookDirection = new Vec3();
  }

  /**
   * Compute lateral (Hook) force on the ball.
   * 
   * Complete equations from document (Rolling phase on dry surface):
   * 
   * F_lateral = μ × m × g × sin(θ)
   * 
   * where:
   *   θ = angle between spin axis ω̂ and velocity direction v̂
   *   sin(θ) = |ω̂ × v̂|  (cross product magnitude)
   *   direction = normalize(ω̂ × v̂)  (perpendicular to both)
   * 
   * Three control factors (from document table):
   * 1. θ (spin axis angle) — larger → stronger Hook
   * 2. ω (angular velocity) — larger → stronger effect
   * 3. μ (friction coefficient) — higher → sharper Hook
   * 
   * @param {import('./RigidBody.js').RigidBody} body
   * @param {number} mu - Friction coefficient at current position
   * @param {number} normalForce - m × g
   * @param {Vec3} outForce - Output lateral force vector
   */
  computeHookForce(body, mu, normalForce, outForce) {
    const angSpeed = body.angularVelocity.length();
    const speed = Math.sqrt(body.velocity.x * body.velocity.x + body.velocity.z * body.velocity.z);

    // Need both rotation and translation for Hook
    if (angSpeed < 0.1 || speed < 0.1) {
      outForce.set(0, 0, 0);
      this.currentSinTheta = 0;
      this.currentHookForce = 0;
      return;
    }

    // ω̂ = normalized spin axis
    this._spinAxis.set(
      body.angularVelocity.x / angSpeed,
      body.angularVelocity.y / angSpeed,
      body.angularVelocity.z / angSpeed
    );

    // v̂ = normalized velocity direction (XZ plane)
    this._velDir.set(
      body.velocity.x / speed,
      0,
      body.velocity.z / speed
    );

    // Cross product: ω̂ × v̂
    this._crossProduct.set(
      this._spinAxis.y * this._velDir.z - this._spinAxis.z * this._velDir.y,
      this._spinAxis.z * this._velDir.x - this._spinAxis.x * this._velDir.z,
      this._spinAxis.x * this._velDir.y - this._spinAxis.y * this._velDir.x
    );

    // sin(θ) = |ω̂ × v̂|
    const sinTheta = this._crossProduct.length();
    this.currentSinTheta = sinTheta;

    if (sinTheta < 0.001) {
      // ω̂ parallel to v̂ → no lateral force → Hook terminates
      outForce.set(0, 0, 0);
      this.currentHookForce = 0;
      return;
    }

    // Lateral force magnitude: F = μ × N × sin(θ)
    const forceMag = mu * normalForce * sinTheta;
    this.currentHookForce = forceMag;

    // Direction: normalize(ω̂ × v̂) — perpendicular to velocity
    // Only use X and Z components (lateral force on the lane surface)
    const dirLen = Math.sqrt(this._crossProduct.x * this._crossProduct.x +
                             this._crossProduct.z * this._crossProduct.z);

    if (dirLen < 0.001) {
      outForce.set(0, 0, 0);
      return;
    }

    this.hookDirection.set(
      this._crossProduct.x / dirLen,
      0,
      this._crossProduct.z / dirLen
    );

    outForce.set(
      this.hookDirection.x * forceMag,
      0,
      this.hookDirection.z * forceMag
    );
  }
}

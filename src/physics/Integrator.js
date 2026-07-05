/**
 * @fileoverview Phase 4 — Numerical Integration (Semi-Implicit Euler).
 * 
 * The CRITICAL distinction from Explicit Euler:
 * - Explicit: x += v*dt, then v += a*dt  → UNSTABLE (adds phantom energy)
 * - Semi-implicit: v += a*dt, THEN x += v*dt → STABLE (uses new velocity)
 * 
 * From the document:
 * "Semi-implicit Euler ✓ — الفرق: يستخدم v الجديدة"
 * "16ms هو توازن أمثل: مستقر، دقيق، مناسب للألعاب"
 */

import { REST_VELOCITY_THRESHOLD, REST_ANGULAR_THRESHOLD } from '../config/PhysicsConstants.js';

/**
 * Semi-implicit Euler integrator with angular velocity → quaternion update.
 */
export class Integrator {
  /**
   * Integrate a single rigid body forward by dt.
   * 
   * Linear (from document):
   *   v += a × dt       — FIRST: update velocity
   *   x += v × dt       — SECOND: update position with NEW velocity
   * 
   * Angular (from document):
   *   ω += α × dt       — FIRST: update angular velocity
   *   q += 0.5 × ω_quat × q × dt  — update quaternion from ω
   *   q = normalize(q)  — mandatory re-normalization
   * 
   * @param {import('./RigidBody.js').RigidBody} body
   * @param {number} dt - Fixed timestep (seconds)
   */
  integrate(body, dt) {
    if (!body.isDynamic || !body.awake) return;

    // ═══ LINEAR SIDE ═══

    // Step 1: v += a × dt (update velocity FIRST)
    body.velocity.addScaled(body.acceleration, dt);

    // Step 2: x += v × dt (use the NEW velocity)
    body.position.addScaled(body.velocity, dt);

    // ═══ ANGULAR SIDE ═══

    // Step 1: ω += α × dt
    body.angularVelocity.addScaled(body.angularAcceleration, dt);

    // Step 2: Update quaternion from angular velocity
    // This implements: q̇ = 0.5 × (ωx, ωy, ωz, 0) × q
    //                  q += q̇ × dt
    //                  q = normalize(q)
    body.quaternion.integrateAngularVelocity(body.angularVelocity, dt);

    // ═══ DAMPING (numerical stability & fallen pins) ═══
    let linearDamping = 0.999;
    let angularDamping = 0.998;

    // Aggressive damping for fallen pins to stop them from "dancing" on the floor
    if (body.knocked) {
      linearDamping = 0.95;
      angularDamping = 0.85; // Heavy angular damping to kill rocking motion
    }

    body.velocity.scale(linearDamping);
    body.angularVelocity.scale(angularDamping);

    // ═══ SLEEP CHECK ═══
    const speed = body.velocity.length();
    const angSpeed = body.angularVelocity.length();

    if (speed < REST_VELOCITY_THRESHOLD && angSpeed < REST_ANGULAR_THRESHOLD) {
      body.sleepCounter++;
      if (body.sleepCounter > 120) { // ~2 seconds at 60fps
        body.awake = false;
        body.velocity.set(0, 0, 0);
        body.angularVelocity.set(0, 0, 0);
      }
    } else {
      body.sleepCounter = 0;
    }
  }

  /**
   * Wake up a sleeping body (e.g., after being hit).
   * @param {import('./RigidBody.js').RigidBody} body
   */
  wakeUp(body) {
    body.awake = true;
    body.sleepCounter = 0;
  }
}

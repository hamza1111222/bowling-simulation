/**
 * @fileoverview Phase 7a — Collision Detection.
 * 
 * Three collision pair types from the document:
 * 1. Sphere ↔ Capsule (ball vs pin)
 * 2. Capsule ↔ Capsule (pin vs pin)
 * 3. Sphere ↔ Plane (ball/pin vs floor/walls)
 * 
 * Each detection returns: { exists, depth, contactPoint, normal, bodyA, bodyB }
 */

import { Vec3, sub, dot, closestPointOnSegment, closestPointsBetweenSegments } from '../utils/MathUtils.js';
import { ColliderType } from './RigidBody.js';
import { LANE_WIDTH } from '../config/PhysicsConstants.js';

/**
 * @typedef {Object} CollisionInfo
 * @property {boolean} exists - Whether collision was detected
 * @property {number} depth - Penetration depth (d)
 * @property {Vec3} contactPoint - World-space contact point
 * @property {Vec3} normal - Collision normal (from B toward A)
 * @property {import('./RigidBody.js').RigidBody} bodyA
 * @property {import('./RigidBody.js').RigidBody} bodyB
 */

export class CollisionDetector {
  constructor() {
    /** @type {CollisionInfo[]} Collision results buffer */
    this.contacts = [];
  }

  /**
   * Detect all collisions between bodies.
   * @param {import('./RigidBody.js').RigidBody[]} bodies
   * @returns {CollisionInfo[]}
   */
  detectAll(bodies) {
    this.contacts.length = 0;

    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i];
      if (!a.awake && !a.isDynamic) continue;

      for (let j = i + 1; j < bodies.length; j++) {
        const b = bodies[j];
        if (!a.isDynamic && !b.isDynamic) continue;
        if (!a.awake && !b.awake) continue;

        const contact = this.detectPair(a, b);
        if (contact && contact.exists) {
          this.contacts.push(contact);
        }
      }
    }

    return this.contacts;
  }

  /**
   * Detect collision between a pair of bodies.
   * Dispatches to the correct shape-pair method.
   * @param {import('./RigidBody.js').RigidBody} a
   * @param {import('./RigidBody.js').RigidBody} b
   * @returns {CollisionInfo|null}
   */
  detectPair(a, b) {
    const tA = a.colliderType;
    const tB = b.colliderType;

    if (tA === ColliderType.SPHERE && tB === ColliderType.CAPSULE) {
      return this.sphereVsCapsule(a, b);
    }
    if (tA === ColliderType.CAPSULE && tB === ColliderType.SPHERE) {
      const result = this.sphereVsCapsule(b, a);
      if (result && result.exists) {
        // Swap bodies and flip normal
        const tmp = result.bodyA;
        result.bodyA = result.bodyB;
        result.bodyB = tmp;
        result.normal.negate();
      }
      return result;
    }
    if (tA === ColliderType.CAPSULE && tB === ColliderType.CAPSULE) {
      return this.capsuleVsCapsule(a, b);
    }
    if (tA === ColliderType.SPHERE && tB === ColliderType.SPHERE) {
      return this.sphereVsSphere(a, b);
    }

    return null;
  }

  /**
   * Sphere vs Capsule collision (ball vs pin).
   * 
   * From the document:
   * "نجد أقرب نقطة على محور الدبوس من مركز الكرة"
   * 1. Project ball center onto segment AB (pin axis)
   * 2. Clamp t ∈ [0,1]
   * 3. q = closest point on axis
   * 4. d = |c - q| - r_ball - r_capsule
   * 5. If d ≤ 0: collision!
   * 6. n̂ = normalize(c - q)
   * 
   * @param {import('./RigidBody.js').RigidBody} sphere
   * @param {import('./RigidBody.js').RigidBody} capsule
   * @returns {CollisionInfo}
   */
  sphereVsCapsule(sphere, capsule) {
    const sphereRadius = sphere.colliderParams.radius;
    const capsuleRadius = capsule.colliderParams.radius;

    // Get capsule endpoints in world space
    const { a, b } = capsule.getCapsuleEndpoints();

    // Find closest point on capsule axis to sphere center
    const { point: closest } = closestPointOnSegment(a, b, sphere.position);

    // Vector from closest point to sphere center
    const diff = sub(sphere.position, closest);
    const dist = diff.length();

    // Combined radii
    const sumRadii = sphereRadius + capsuleRadius;

    // Penetration depth
    const depth = sumRadii - dist;

    if (depth <= 0) {
      return { exists: false };
    }

    // Normal: from capsule toward sphere
    const normal = dist > 1e-10
      ? new Vec3(diff.x / dist, diff.y / dist, diff.z / dist)
      : new Vec3(0, 1, 0);

    // Contact point: midpoint of overlap region
    const contactPoint = new Vec3(
      closest.x + normal.x * capsuleRadius,
      closest.y + normal.y * capsuleRadius,
      closest.z + normal.z * capsuleRadius
    );

    return {
      exists: true,
      depth,
      contactPoint,
      normal,
      bodyA: sphere,
      bodyB: capsule,
    };
  }

  /**
   * Capsule vs Capsule collision (pin vs pin).
   * 
   * From the document:
   * "تصادم دبوس بدبوس — نحتاج أقرب نقطتين بين مقطعين"
   * 
   * @param {import('./RigidBody.js').RigidBody} capA
   * @param {import('./RigidBody.js').RigidBody} capB
   * @returns {CollisionInfo}
   */
  capsuleVsCapsule(capA, capB) {
    const rA = capA.colliderParams.radius;
    const rB = capB.colliderParams.radius;

    const endpointsA = capA.getCapsuleEndpoints();
    const endpointsB = capB.getCapsuleEndpoints();

    const { point1, point2 } = closestPointsBetweenSegments(
      endpointsA.a, endpointsA.b,
      endpointsB.a, endpointsB.b
    );

    const diff = sub(point1, point2);
    const dist = diff.length();
    const sumRadii = rA + rB;
    const depth = sumRadii - dist;

    if (depth <= 0) {
      return { exists: false };
    }

    const normal = dist > 1e-10
      ? new Vec3(diff.x / dist, diff.y / dist, diff.z / dist)
      : new Vec3(0, 1, 0);

    const contactPoint = new Vec3(
      point2.x + normal.x * rB,
      point2.y + normal.y * rB,
      point2.z + normal.z * rB
    );

    return {
      exists: true,
      depth,
      contactPoint,
      normal,
      bodyA: capA,
      bodyB: capB,
    };
  }

  /**
   * Sphere vs Sphere collision.
   * @param {import('./RigidBody.js').RigidBody} a
   * @param {import('./RigidBody.js').RigidBody} b
   * @returns {CollisionInfo}
   */
  sphereVsSphere(a, b) {
    const diff = sub(a.position, b.position);
    const dist = diff.length();
    const sumRadii = a.colliderParams.radius + b.colliderParams.radius;
    const depth = sumRadii - dist;

    if (depth <= 0) {
      return { exists: false };
    }

    const normal = dist > 1e-10
      ? new Vec3(diff.x / dist, diff.y / dist, diff.z / dist)
      : new Vec3(0, 1, 0);

    const contactPoint = new Vec3(
      b.position.x + normal.x * b.colliderParams.radius,
      b.position.y + normal.y * b.colliderParams.radius,
      b.position.z + normal.z * b.colliderParams.radius
    );

    return { exists: true, depth, contactPoint, normal, bodyA: a, bodyB: b };
  }

  /**
   * Detect floor collision for a body.
   * 
   * From the document:
   * "Sphere ↔ Plane: d = dot(center - point, normal) - radius"
   * 
   * @param {import('./RigidBody.js').RigidBody} body
   * @param {number} floorY - Floor Y position (default 0)
   * @returns {CollisionInfo|null}
   */
  detectFloor(body, floorY = 0) {
    if (body.colliderType === ColliderType.SPHERE) {
      const r = body.colliderParams.radius;
      const depth = r - (body.position.y - floorY);

      if (depth > 0) {
        return {
          exists: true,
          depth,
          contactPoint: new Vec3(body.position.x, floorY, body.position.z),
          normal: new Vec3(0, 1, 0),
          bodyA: body,
          bodyB: null, // floor is static
        };
      }
    } else if (body.colliderType === ColliderType.CAPSULE) {
      const { a, b } = body.getCapsuleEndpoints();
      const r = body.colliderParams.radius;
      const lowestY = Math.min(a.y, b.y) - r;
      const depth = floorY - lowestY;

      if (depth > 0) {
        const lowestPoint = a.y < b.y ? a : b;
        return {
          exists: true,
          depth,
          contactPoint: new Vec3(lowestPoint.x, floorY, lowestPoint.z),
          normal: new Vec3(0, 1, 0),
          bodyA: body,
          bodyB: null,
        };
      }
    }

    return null;
  }

  /**
   * Detect wall collisions (lane gutters).
   * @param {import('./RigidBody.js').RigidBody} body
   * @returns {CollisionInfo|null}
   */
  detectWalls(body) {
    const halfWidth = LANE_WIDTH / 2;
    const r = body.colliderParams.radius || 0.03;
    const x = body.position.x;

    // Left wall
    if (x - r < -halfWidth) {
      const depth = halfWidth + r - (-x);
      return {
        exists: true,
        depth: Math.abs(depth),
        contactPoint: new Vec3(-halfWidth, body.position.y, body.position.z),
        normal: new Vec3(1, 0, 0),
        bodyA: body,
        bodyB: null,
      };
    }

    // Right wall
    if (x + r > halfWidth) {
      const depth = x + r - halfWidth;
      return {
        exists: true,
        depth,
        contactPoint: new Vec3(halfWidth, body.position.y, body.position.z),
        normal: new Vec3(-1, 0, 0),
        bodyA: body,
        bodyB: null,
      };
    }

    return null;
  }
}

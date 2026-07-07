/**
 * @fileoverview PhysicsWorld — Complete Simulation Flow Orchestrator.
 * 
 * Implements the "Flow الكامل للمحاكاة" from the document:
 * 
 * ① Initial state
 * ② Read μ from oil map based on ball position
 * ③ Check motion state: v_contact > 0 → Sliding | = 0 → Rolling
 * ④ Sum forces: F_friction, F_hook
 * ⑤ Numerical integration: Semi-implicit Euler
 * ⑥ Update position and orientation
 * ⑦ Collision detection: Sphere↔Capsule, Capsule↔Capsule
 * ⑧ Collision response: Impulse / denominator → update v and ω
 * ⑨ Render: mesh.position ← body.position, mesh.quaternion ← body.quaternion
 * ⑩ Return to step ② for next frame
 */

import { Vec3 } from '../utils/MathUtils.js';
import { RigidBody, ColliderType, BodyType, MotionState } from './RigidBody.js';
import { Quat } from './Quaternion.js';
import { FrictionModel } from './FrictionModel.js';
import { HookBallModel } from './HookBallModel.js';
import { NewtonSolver } from './NewtonSolver.js';
import { Integrator } from './Integrator.js';
import { CollisionDetector } from './CollisionDetector.js';
import { CollisionResolver } from './CollisionResolver.js';
import {
  BALL_MASS, BALL_RADIUS, BALL_INERTIA,
  PIN_MASS, PIN_HEIGHT, PIN_COLLISION_RADIUS, PIN_INERTIA,
  PIN_POSITIONS, PIN_DECK_DISTANCE,
  FIXED_TIMESTEP, MAX_ACCUMULATOR, LANE_LENGTH,
  DEFAULT_INITIAL_VELOCITY, DEFAULT_SPIN_AXIS_ANGLE,
  DEFAULT_ANGULAR_VELOCITY, DEFAULT_LANE_OFFSET,
  BALL_INERTIA_COEFFICIENT
} from '../config/PhysicsConstants.js';

/**
 * Complete physics simulation world.
 */
export class PhysicsWorld {
  /**
   * @param {import('../core/EventBus.js').EventBus} eventBus
   */
  constructor(eventBus) {
    this.eventBus = eventBus;

    // Sub-systems (Phases 3-7)
    this.frictionModel = new FrictionModel();
    this.hookModel = new HookBallModel();
    this.newtonSolver = new NewtonSolver(this.frictionModel, this.hookModel);
    this.integrator = new Integrator();
    this.collisionDetector = new CollisionDetector();
    this.collisionResolver = new CollisionResolver(this.eventBus);

    /** @type {RigidBody[]} All physics bodies */
    this.bodies = [];

    /** @type {RigidBody|null} The bowling ball */
    this.ball = null;

    /** @type {RigidBody[]} The 10 pins */
    this.pins = [];

    /** @type {number} Fixed timestep accumulator */
    this.accumulator = 0;

    /** @type {number} Simulation time elapsed */
    this.simTime = 0;

    /** @type {number} Physics step count */
    this.stepCount = 0;

    /** @type {boolean} Whether simulation is running */
    this.running = false;

    /** @type {number} Playback speed multiplier */
    this.speed = 1.0;

    /** @type {number} Physics computation time (ms) */
    this.physicsTime = 0;

    /** @type {number} Total collision count this simulation */
    this.totalCollisions = 0;

    // ── Launch Parameters ──
    this.launchParams = {
      velocity: DEFAULT_INITIAL_VELOCITY,
      spinAxisAngle: DEFAULT_SPIN_AXIS_ANGLE,
      angularVelocity: DEFAULT_ANGULAR_VELOCITY,
      laneOffset: DEFAULT_LANE_OFFSET,
      releaseHeight: 0.0, // Default to rolling directly on the lane
    };

    // ── Trajectory History ──
    /** @type {Vec3[]} Ball position history for trail rendering */
    this.trajectoryHistory = [];
    this.maxTrajectoryPoints = 2000;

    this._initBodies();
  }

  /**
   * Initialize all physics bodies: 1 ball + 10 pins.
   * @private
   */
  _initBodies() {
    // ── Ball ──
    this.ball = new RigidBody({
      id: 'ball',
      label: 'Bowling Ball',
      mass: BALL_MASS,
      inertia: BALL_INERTIA,
      colliderType: ColliderType.SPHERE,
      colliderParams: { radius: BALL_RADIUS },
    });
    this.bodies.push(this.ball);

    // ── Pins ──
    for (let i = 0; i < 10; i++) {
      const pinPos = PIN_POSITIONS[i];
      const pinCMHeight = 0.145; // Real pin center of mass is ~14.5cm from base (bottom-heavy)
      const cmOffset = pinCMHeight - (PIN_HEIGHT / 2); // -0.045m shift

      const pin = new RigidBody({
        id: `pin_${i}`,
        label: `Pin ${i + 1}`,
        mass: PIN_MASS,
        inertia: PIN_INERTIA,
        colliderType: ColliderType.CAPSULE,
        colliderParams: { radius: PIN_COLLISION_RADIUS, height: PIN_HEIGHT, cmOffset: cmOffset },
      });

      pin.setPosition(
        pinPos.x,
        pinCMHeight, // Spawn at CM height so base touches the floor
        PIN_DECK_DISTANCE + pinPos.z
      );
      this.pins.push(pin);
      this.bodies.push(pin);
    }

    this.resetSimulation();
  }

  /**
   * Reset all bodies to initial positions and apply launch parameters.
   */
  resetSimulation() {
    // Reset ball
    // Spawn it above the floor to simulate the "release drop"
    this.ball.setPosition(this.launchParams.laneOffset, BALL_RADIUS + this.launchParams.releaseHeight, 0);
    this.ball.setVelocity(0, 0, this.launchParams.velocity);

    // Set angular velocity based on spin axis angle θ
    // ω axis is tilted by θ from the direction of motion
    const theta = this.launchParams.spinAxisAngle;
    const omegaMag = this.launchParams.angularVelocity;

    // Spin axis: rotated θ from X toward Z in the XZ plane
    // When θ = 0: spin axis = (1, 0, 0) → forward roll (straight ball)
    // When θ = π/6: spin axis tilted → Hook ball
    // When θ = π/2: spin axis = (0, 0, 1) → rifle spin (no forward roll, pure lateral slip)
    this.ball.setAngularVelocity(
      omegaMag * Math.cos(theta),    // X component (forward roll)
      omegaMag * 0.1,                // Small Y spin for realism
      omegaMag * Math.sin(theta)     // Z component (hook inducing spin)
    );

    this.ball.quaternion.identity();
    this.ball.motionState = MotionState.SLIDING;
    this.ball.awake = true;
    this.ball.sleepCounter = 0;
    this.ball.collisionCount = 0;
    this.ball.knocked = false;
    this.ball.clearForces();

    // Reset pins to standard 10-pin formation
    for (let i = 0; i < 10; i++) {
      const pinPos = PIN_POSITIONS[i];
      const pin = this.pins[i];

      pin.setPosition(
        pinPos.x,
        0.145, // CM Height
        PIN_DECK_DISTANCE + pinPos.z
      );
      pin.setVelocity(0, 0, 0);
      pin.setAngularVelocity(0, 0, 0);
      pin.quaternion.identity();
      pin.motionState = MotionState.RESTING;
      pin.awake = true;
      pin.sleepCounter = 0;
      pin.collisionCount = 0;
      pin.knocked = false;
      pin.clearForces();
    }

    // Reset counters
    this.accumulator = 0;
    this.simTime = 0;
    this.stepCount = 0;
    this.totalCollisions = 0;
    this.trajectoryHistory = [];
    this.running = false;
  }

  /**
   * Update physics simulation.
   * Uses fixed timestep accumulator pattern from the document.
   * 
   * @param {number} dt - Real elapsed time since last frame (seconds)
   */
  update(dt) {
    if (!this.running) return;

    const startTime = performance.now();

    // Scale by playback speed
    dt *= this.speed;

    // Clamp accumulated time to prevent spiral of death
    this.accumulator += Math.min(dt, MAX_ACCUMULATOR);

    // Fixed timestep loop
    while (this.accumulator >= FIXED_TIMESTEP) {
      this._physicsStep(FIXED_TIMESTEP);
      this.accumulator -= FIXED_TIMESTEP;
      this.simTime += FIXED_TIMESTEP;
      this.stepCount++;
    }

    this.physicsTime = performance.now() - startTime;

    // Record trajectory
    if (this.ball.awake) {
      this.trajectoryHistory.push(this.ball.position.clone());
      if (this.trajectoryHistory.length > this.maxTrajectoryPoints) {
        this.trajectoryHistory.shift();
      }
    }

    // Emit rolling event for Audio
    this.eventBus.emit('physics:rolling', {
      speed: this.ball.awake ? this.ball.speed : 0,
      isKnocked: this.ball.position.y <= 0 // If it fell in the pit
    });
  }

  /**
   * Single physics step — the complete flow from the document.
   * @private
   * @param {number} dt - Fixed timestep
   */
  _physicsStep(dt) {
    // ② Read μ from oil map based on ball position
    const { mu_k, mu_r } = this.frictionModel.getFrictionCoefficients(this.ball.position.z);

    // ③④ Compute forces for ball (Phases 3, 5, 6)
    this.newtonSolver.computeForces(this.ball, mu_k, mu_r, true);

    // ④ Compute forces for each pin
    for (const pin of this.pins) {
      if (pin.awake) {
        this.newtonSolver.computePinForces(pin);
      }
    }

    // ⑤⑥ Integrate all bodies (Phase 4)
    for (const body of this.bodies) {
      this.integrator.integrate(body, dt);
    }

    // Floor constraints (only applies on the lane, stops at the pit)
    this._enforceFloorConstraints();

    // ⑦ Collision detection (Phase 7a)
    const contacts = this.collisionDetector.detectAll(this.bodies);

    // ⑧ Collision response (Phase 7b)
    // Run multiple iterations to prevent heavy object pile-ups from acting like a solid wall
    for (let iter = 0; iter < 4; iter++) {
      for (const contact of contacts) {
        this.collisionResolver.resolve(contact, this.integrator);
      }
    }
    
    // Track stats only once per step, not per iteration
    for (const contact of contacts) {
      this.totalCollisions++;

      // Emit collision event only on strong contacts to avoid spam
      if (contact.depth > 0.001) {
        this.eventBus.emit('physics:collision', {
          bodyA: contact.bodyA.id,
          bodyB: contact.bodyB?.id,
          point: contact.contactPoint,
          normal: contact.normal,
          depth: contact.depth,
        });
      }
    }

    // Floor/wall collisions for all bodies
    for (const body of this.bodies) {
      if (!body.awake) continue;

      // Only check floor collision if on the lane (before the pit)
      if (body.position.z <= 19.2) {
        const floorContact = this.collisionDetector.detectFloor(body);
        if (floorContact && floorContact.exists) {
          this.collisionResolver.resolveFloor(floorContact, this.integrator);
        }
      } else {
        // In the pit: Apply heavy damping to horizontal movement so it doesn't bounce back onto the lane
        body.velocity.x *= 0.95;
        body.velocity.z *= 0.95;
        
        // Pit cushion (Back wall of the pit to absorb everything completely)
        if (body.position.z > 19.8) {
          body.position.z = 19.8;
          body.velocity.z = 0;
          body.velocity.x = 0;
        }
      }

      const wallContact = this.collisionDetector.detectWalls(body);
      if (wallContact && wallContact.exists) {
        this.collisionResolver.resolveWall(wallContact);
      }
    }
    
    // Deactivate bodies that fall into the pit below the lane level
    for (const body of this.bodies) {
      if (body.position.y <= 0.0) {
        body.awake = false;
        body.velocity.set(0, 0, 0);
        body.angularVelocity.set(0, 0, 0);
      }
    }

    // Check if all bodies settled
    const allSettled = this.bodies.every(b => !b.awake || b.speed < 0.01);
    if (allSettled && this.stepCount > 60) {
      this.eventBus.emit('physics:allSettled', this._getResults());
      this.pause(); // Automatically stop the simulation timer and calculations
    }
  }

  /**
   * Enforce floor constraints (keep objects above y=0).
   * @private
   */
  _enforceFloorConstraints() {
    for (const body of this.bodies) {
      // If the body is past the pin deck (in the pit), remove floor constraint so it falls
      if (body.position.z > 19.2) {
        continue;
      }

      if (body.colliderType === ColliderType.SPHERE) {
        const r = body.colliderParams.radius;
        if (body.position.y < r) {
          body.position.y = r;
          if (body.velocity.y < 0) {
            body.velocity.y = 0;
          }
        }
      } else if (body.colliderType === ColliderType.CAPSULE) {
        const r = body.colliderParams.radius;
        if (body.position.y < r) {
          body.position.y = r;
          if (body.velocity.y < 0) {
            body.velocity.y *= -0.2;
          }
        }
      }
    }
  }

  /**
   * Get simulation results.
   * @returns {Object}
   */
  _getResults() {
    return {
      pinsKnocked: this.pins.filter(p => p.isFallen).length,
      totalCollisions: this.totalCollisions,
      simTime: this.simTime,
      ballFinalPosition: this.ball.position.clone(),
    };
  }

  /**
   * Get current physics data snapshot for UI/visualization.
   * @returns {Object}
   */
  getSnapshot() {
    const { mu_k, mu_r } = this.frictionModel.getFrictionCoefficients(this.ball.position.z);

    return {
      ball: {
        position: this.ball.position,
        velocity: this.ball.velocity,
        angularVelocity: this.ball.angularVelocity,
        speed: this.ball.speed,
        angularSpeed: this.ball.angularSpeed,
        kineticEnergy: this.ball.kineticEnergy,
        rotationalEnergy: this.ball.rotationalEnergy,
        totalEnergy: this.ball.totalEnergy,
        momentum: this.ball.momentum,
        motionState: this.ball.motionState,
        quaternion: this.ball.quaternion,
      },
      friction: {
        mu_k,
        mu_r,
        zone: this.ball.position.z < 12 ? 'oil' : 'dry',
      },
      hook: {
        sinTheta: this.hookModel.currentSinTheta,
        force: this.hookModel.currentHookForce,
        direction: this.hookModel.hookDirection,
      },
      pins: this.pins.map(p => ({
        id: p.id,
        position: p.position,
        quaternion: p.quaternion,
        isFallen: p.isFallen,
        awake: p.awake,
      })),
      simTime: this.simTime,
      totalCollisions: this.totalCollisions,
      pinsKnocked: this.pins.filter(p => p.isFallen).length,
      physicsTime: this.physicsTime,
      trajectory: this.trajectoryHistory,
    };
  }

  /**
   * Update launch parameters.
   * @param {Object} params
   */
  setLaunchParams(params) {
    Object.assign(this.launchParams, params);
  }

  /**
   * Start simulation.
   */
  start() {
    this.running = true;
    this.eventBus.emit('sim:start');
  }

  /**
   * Pause simulation.
   */
  pause() {
    this.running = false;
    this.eventBus.emit('sim:pause');
  }

  /**
   * Toggle play/pause.
   */
  toggle() {
    if (this.running) this.pause();
    else this.start();
  }

  /**
   * Step one frame.
   */
  stepOnce() {
    this.running = false;
    this._physicsStep(FIXED_TIMESTEP);
    this.simTime += FIXED_TIMESTEP;
    this.stepCount++;
  }

  /**
   * Reset and reconfigure.
   */
  reset() {
    this.resetSimulation();
    this.eventBus.emit('sim:reset');
  }
}

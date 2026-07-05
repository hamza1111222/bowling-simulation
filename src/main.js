/**
 * @fileoverview Main Application Entry Point.
 * 
 * Bootstraps the complete bowling physics simulation:
 * 1. EventBus (communication backbone)
 * 2. PhysicsWorld (7-phase custom engine)
 * 3. SceneManager (Three.js rendering)
 * 4. MaterialLibrary (PBR materials)
 * 5. 3D Objects (ball, pins, lane)
 * 6. VisualizationManager (scientific overlays)
 * 7. UIManager (professional workspace)
 * 8. Main animation loop (fixed timestep physics + render)
 */

import * as THREE from 'three';
import { EventBus, Events } from './core/EventBus.js';
import { PhysicsWorld } from './physics/PhysicsWorld.js';
import { SceneManager } from './rendering/SceneManager.js';
import { MaterialLibrary } from './rendering/MaterialLibrary.js';
import { createBowlingBall, createBowlingPin, createBowlingLane } from './objects/BowlingObjects.js';
import { VisualizationManager } from './visualization/VisualizationManager.js';
import { UIManager } from './ui/UIManager.js';
import { AudioManager } from './audio/AudioManager.js';
import { BALL_RADIUS, PIN_HEIGHT } from './config/PhysicsConstants.js';

class BowlingSimulationApp {
  constructor() {
    // ── Core Systems ──
    this.eventBus = new EventBus();
    this.physics = new PhysicsWorld(this.eventBus);

    // ── UI (builds DOM first, creates viewport container) ──
    this.ui = new UIManager(this.eventBus, this.physics);

    // ── Rendering (attaches to viewport container) ──
    const viewport = document.getElementById('viewport');
    this.sceneManager = new SceneManager(viewport, this.eventBus);
    this.materials = new MaterialLibrary();

    // ── Create 3D Objects ──
    this._createScene();

    // ── Visualization Overlays ──
    this.visualization = new VisualizationManager(this.sceneManager.scene, this.eventBus);

    // ── Spatial Audio Subsystem ──
    this.audioManager = new AudioManager(this.sceneManager.camera, this.eventBus, this.ballMesh, this.sceneManager.scene);

    // ── Event Wiring ──
    this._setupEvents();

    // ── Performance Tracking ──
    this.fps = 60;
    this.frameCount = 0;
    this.fpsTime = 0;
    this.lastTime = performance.now();

    // ── Start Render Loop ──
    this._animate = this._animate.bind(this);
    requestAnimationFrame(this._animate);

    console.log('%c⚛ Bowling Physics Simulation — Ready', 'color:#4A9EFF;font-weight:bold;font-size:14px');
    console.log('%cCustom 7-phase physics engine | Three.js rendering | Professional UI', 'color:#9090A8;font-size:11px');
  }

  /**
   * Create all 3D objects and add to scene.
   * @private
   */
  _createScene() {
    const scene = this.sceneManager.scene;

    // ── Lane ──
    this.laneMesh = createBowlingLane(this.materials);
    scene.add(this.laneMesh);

    // ── Ball ──
    this.ballMesh = createBowlingBall(this.materials.get('ball'));
    this.ballMesh.position.set(0, BALL_RADIUS, 0);
    this.ballMesh.castShadow = true;
    scene.add(this.ballMesh);

    // ── Pins ──
    this.pinMeshes = [];
    for (let i = 0; i < 10; i++) {
      const pinMesh = createBowlingPin(
        this.materials.get('pinBody'),
        this.materials.get('pinStripe')
      );
      pinMesh.castShadow = true;
      scene.add(pinMesh);
      this.pinMeshes.push(pinMesh);
    }

    // Set initial positions (will be synced from physics)
    this._syncMeshes();
  }

  /**
   * Wire up event listeners.
   * @private
   */
  _setupEvents() {
    // Camera presets
    this.currentCameraPreset = 'default';
    this.eventBus.on(Events.CAMERA_PRESET, (preset) => {
      this.currentCameraPreset = preset;
      this.sceneManager.setCameraPreset(preset);
    });

    // Visualization toggles
    this.eventBus.on(Events.VIZ_TOGGLE, ({ name, active }) => {
      this.visualization.toggle(name, active);
    });

    // Reset
    this.eventBus.on(Events.SIM_RESET, () => {
      this.visualization.clearCollisions();
    });

    // Collision event
    this.eventBus.on(Events.COLLISION_DETECTED, (data) => {
      // Could trigger sound, particles, etc.
    });
  }

  /**
   * Main animation loop.
   * @private
   */
  _animate(now) {
    requestAnimationFrame(this._animate);

    // ── Delta Time ──
    const dt = Math.min((now - this.lastTime) / 1000, 0.1);
    this.lastTime = now;

    // ── FPS Calculation ──
    this.frameCount++;
    this.fpsTime += dt;
    if (this.fpsTime >= 0.5) {
      this.fps = this.frameCount / this.fpsTime;
      this.frameCount = 0;
      this.fpsTime = 0;
    }

    // ── Physics Update ──
    this.physics.update(dt);

    // ── Sync Meshes with Physics (Step ⑨ from document) ──
    // "mesh.position ← body.position | mesh.quaternion ← body.quaternion"
    this._syncMeshes();

    // ── Update Visualization Overlays ──
    const snapshot = this.physics.getSnapshot();
    this.visualization.update(snapshot);

    // ── Update UI ──
    this.ui.update(snapshot, this.fps);

    // ── Camera Follow (if in follow mode) ──
    if (this.physics.running) {
      const ballX = this.physics.ball.position.x;
      const ballZ = this.physics.ball.position.z;
      const target = this.sceneManager.controls.target;
      const camera = this.sceneManager.camera;

      if (this.currentCameraPreset === 'followBall' && ballZ > 2) {
        // Auto-follow ball along the lane from behind
        target.z += (ballZ * 0.8 - target.z) * 0.02;
      } else if (this.currentCameraPreset === 'overheadFollow') {
        // Stay exactly above the ball
        target.set(ballX, 0, ballZ);
        camera.position.set(ballX, 5, ballZ); // 5 meters high
        this.sceneManager.controls.update();
      }
    }

    // ── Render ──
    this.sceneManager.render();
  }

  /**
   * Synchronize Three.js meshes with physics body states.
   * This is Step ⑨ from the simulation flow:
   * "mesh.position ← body.position | mesh.quaternion ← body.quaternion"
   * @private
   */
  _syncMeshes() {
    // Ball
    const ball = this.physics.ball;
    this.ballMesh.position.set(ball.position.x, ball.position.y, ball.position.z);
    this.ballMesh.quaternion.set(
      ball.quaternion.x,
      ball.quaternion.y,
      ball.quaternion.z,
      ball.quaternion.w
    );

    // Pins
    for (let i = 0; i < 10; i++) {
      const pin = this.physics.pins[i];
      const mesh = this.pinMeshes[i];
      mesh.position.set(pin.position.x, pin.position.y, pin.position.z);
      mesh.quaternion.set(
        pin.quaternion.x,
        pin.quaternion.y,
        pin.quaternion.z,
        pin.quaternion.w
      );
    }
  }
}

// ════════════════════════════════════════════
//  BOOTSTRAP
// ════════════════════════════════════════════

window.addEventListener('DOMContentLoaded', () => {
  window.app = new BowlingSimulationApp();
});

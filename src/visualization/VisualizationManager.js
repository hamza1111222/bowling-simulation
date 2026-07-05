/**
 * @fileoverview Scientific Visualization Overlays — Toggleable physics overlays.
 * 
 * 13+ independently toggleable overlays for:
 * - Vector arrows (velocity, acceleration, momentum, friction, Hook, torque)
 * - Trajectory trail + predicted path
 * - Contact points and collision normals
 * - Angular velocity axis
 * - Energy indicators
 * - Oil zone overlay
 * - Coordinate grid with axes
 */

import * as THREE from 'three';
import { LANE_LENGTH, LANE_WIDTH, OIL_ZONE_END, BALL_RADIUS } from '../config/PhysicsConstants.js';

/**
 * Manages all visualization overlays in the 3D scene.
 */
export class VisualizationManager {
  /**
   * @param {THREE.Scene} scene
   * @param {import('../core/EventBus.js').EventBus} eventBus
   */
  constructor(scene, eventBus) {
    this.scene = scene;
    this.eventBus = eventBus;

    /** @type {Map<string, boolean>} Toggle state for each overlay */
    this.toggles = new Map([
      ['velocity',     true],
      ['acceleration', false],
      ['angularVel',   true],
      ['momentum',     false],
      ['friction',     false],
      ['torque',       false],
      ['hookForce',    true],
      ['trajectory',   true],
      ['predicted',    false],
      ['collision',    true],
      ['contact',      true],
      ['energy',       false],
      ['oilZone',      true],
      ['grid',         true],
      ['axes',         true],
    ]);

    // ── Create overlay groups ──
    this.overlayGroup = new THREE.Group();
    this.overlayGroup.name = 'Visualizations';
    this.scene.add(this.overlayGroup);

    // ── Vector Arrows ──
    this.arrows = {};
    this._createArrow('velocity',     0x4A9EFF, 'Velocity');
    this._createArrow('acceleration', 0xF87171, 'Acceleration');
    this._createArrow('angularVel',   0xA78BFA, 'Angular Velocity');
    this._createArrow('momentum',     0x34D399, 'Momentum');
    this._createArrow('friction',     0xFBBF24, 'Friction');
    this._createArrow('torque',       0xF472B6, 'Torque');
    this._createArrow('hookForce',    0xFB923C, 'Hook Force');

    // ── Trajectory Trail ──
    this.trailMaxPoints = 2000;
    const trailGeo = new THREE.BufferGeometry();
    const trailPositions = new Float32Array(this.trailMaxPoints * 3);
    const trailColors = new Float32Array(this.trailMaxPoints * 3);
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
    trailGeo.setAttribute('color', new THREE.BufferAttribute(trailColors, 3));
    trailGeo.setDrawRange(0, 0);

    this.trailMaterial = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.8,
      linewidth: 2,
    });
    this.trailLine = new THREE.Line(trailGeo, this.trailMaterial);
    this.trailLine.name = 'TrajectoryTrail';
    this.trailLine.frustumCulled = false;
    this.overlayGroup.add(this.trailLine);

    // ── Collision Points ──
    this.collisionPoints = [];
    this.collisionGroup = new THREE.Group();
    this.collisionGroup.name = 'CollisionPoints';
    this.overlayGroup.add(this.collisionGroup);

    // ── Oil Zone Overlay ──
    this._createOilZoneOverlay();

    // ── Grid + Axes ──
    this._createGrid();
    this._createAxes();

    // ── Contact Velocity Indicator ──
    this._createContactIndicator();

    // Listen for collision events
    eventBus.on('physics:collision', (data) => this._onCollision(data));
  }

  /**
   * Create a vector arrow helper.
   * @private
   */
  _createArrow(name, color, label) {
    const arrow = new THREE.ArrowHelper(
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(0, 0, 0),
      1,
      color,
      0.06,
      0.03
    );
    arrow.name = `Arrow_${name}`;
    arrow.visible = this.toggles.get(name);
    this.overlayGroup.add(arrow);
    this.arrows[name] = arrow;
  }

  /**
   * Create oil zone overlay on lane surface.
   * @private
   */
  _createOilZoneOverlay() {
    // Oil zone (blue tint)
    const oilGeo = new THREE.PlaneGeometry(LANE_WIDTH, OIL_ZONE_END);
    const oilMat = new THREE.MeshBasicMaterial({
      color: 0x3B82F6,
      transparent: true,
      opacity: 0.08,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.oilOverlay = new THREE.Mesh(oilGeo, oilMat);
    this.oilOverlay.rotation.x = -Math.PI / 2;
    this.oilOverlay.position.set(0, 0.003, OIL_ZONE_END / 2);
    this.oilOverlay.name = 'OilZoneOverlay';
    this.overlayGroup.add(this.oilOverlay);

    // Dry zone (warm tint)
    const dryLen = LANE_LENGTH - OIL_ZONE_END;
    const dryGeo = new THREE.PlaneGeometry(LANE_WIDTH, dryLen);
    const dryMat = new THREE.MeshBasicMaterial({
      color: 0xFBBF24,
      transparent: true,
      opacity: 0.04,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.dryOverlay = new THREE.Mesh(dryGeo, dryMat);
    this.dryOverlay.rotation.x = -Math.PI / 2;
    this.dryOverlay.position.set(0, 0.003, OIL_ZONE_END + dryLen / 2);
    this.dryOverlay.name = 'DryZoneOverlay';
    this.overlayGroup.add(this.dryOverlay);

    // Transition line
    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-LANE_WIDTH / 2, 0.005, OIL_ZONE_END),
      new THREE.Vector3(LANE_WIDTH / 2, 0.005, OIL_ZONE_END),
    ]);
    const lineMat = new THREE.LineBasicMaterial({ color: 0xFBBF24, transparent: true, opacity: 0.6 });
    this.transitionLine = new THREE.Line(lineGeo, lineMat);
    this.overlayGroup.add(this.transitionLine);
  }

  /**
   * Create coordinate grid.
   * @private
   */
  _createGrid() {
    this.gridHelper = new THREE.GridHelper(20, 40, 0x2A2A3A, 0x1E1E2E);
    this.gridHelper.position.set(0, 0.001, 10);
    this.gridHelper.name = 'Grid';
    this.overlayGroup.add(this.gridHelper);
  }

  /**
   * Create coordinate axes.
   * @private
   */
  _createAxes() {
    this.axesHelper = new THREE.AxesHelper(1);
    this.axesHelper.position.set(-LANE_WIDTH / 2 - 0.3, 0, 0);
    this.axesHelper.name = 'Axes';
    this.overlayGroup.add(this.axesHelper);
  }

  /**
   * Create contact point indicator (glowing dot at ball contact).
   * @private
   */
  _createContactIndicator() {
    const geo = new THREE.SphereGeometry(0.012, 12, 12);
    const mat = new THREE.MeshBasicMaterial({ color: 0xFFFFFF });
    this.contactDot = new THREE.Mesh(geo, mat);
    this.contactDot.name = 'ContactPoint';
    this.overlayGroup.add(this.contactDot);
  }

  /**
   * Update all visualizations based on current physics state.
   * @param {Object} snapshot - Physics world snapshot
   */
  update(snapshot) {
    const ball = snapshot.ball;
    const pos = ball.position;

    // ── Update Vector Arrows ──
    this._updateArrow('velocity', pos, ball.velocity, 0.15, 0x4A9EFF);
    this._updateArrow('acceleration',pos, { x: ball.velocity.x * -0.5, y: 0, z: ball.velocity.z * -0.5 }, 0.1, 0xF87171);
    this._updateArrow('angularVel', pos, ball.angularVelocity, 0.03, 0xA78BFA);
    this._updateArrow('momentum', pos, { x: ball.momentum.x, y: ball.momentum.y, z: ball.momentum.z }, 0.02, 0x34D399);

    // Hook force arrow
    if (snapshot.hook.force > 0.01) {
      this._updateArrow('hookForce', pos, snapshot.hook.direction, snapshot.hook.force * 0.3, 0xFB923C);
      this.arrows.hookForce.visible = this.toggles.get('hookForce');
    } else {
      this.arrows.hookForce.visible = false;
    }

    // ── Contact Point ──
    this.contactDot.position.set(pos.x, BALL_RADIUS * 0.05, pos.z);
    this.contactDot.visible = this.toggles.get('contact');

    // ── Trajectory Trail ──
    this._updateTrail(snapshot.trajectory);

    // ── Visibility ──
    this.oilOverlay.visible = this.toggles.get('oilZone');
    this.dryOverlay.visible = this.toggles.get('oilZone');
    this.transitionLine.visible = this.toggles.get('oilZone');
    this.gridHelper.visible = this.toggles.get('grid');
    this.axesHelper.visible = this.toggles.get('axes');
    this.trailLine.visible = this.toggles.get('trajectory');
    this.collisionGroup.visible = this.toggles.get('collision');
  }

  /**
   * Update an arrow helper.
   * @private
   */
  _updateArrow(name, origin, direction, scaleFactor, color) {
    const arrow = this.arrows[name];
    if (!arrow || !this.toggles.get(name)) {
      if (arrow) arrow.visible = false;
      return;
    }

    const dx = direction.x || 0;
    const dy = direction.y || 0;
    const dz = direction.z || 0;
    const len = Math.sqrt(dx * dx + dy * dy + dz * dz);

    if (len < 0.001) {
      arrow.visible = false;
      return;
    }

    const dir = new THREE.Vector3(dx / len, dy / len, dz / len);
    const displayLen = Math.min(len * scaleFactor, 3);

    arrow.position.set(origin.x, origin.y || BALL_RADIUS, origin.z);
    arrow.setDirection(dir);
    arrow.setLength(displayLen, displayLen * 0.15, displayLen * 0.08);
    arrow.visible = true;
  }

  /**
   * Update trajectory trail line.
   * @private
   */
  _updateTrail(trajectory) {
    if (!trajectory || trajectory.length < 2) return;

    const geo = this.trailLine.geometry;
    const positions = geo.attributes.position.array;
    const colors = geo.attributes.color.array;
    const count = Math.min(trajectory.length, this.trailMaxPoints);

    for (let i = 0; i < count; i++) {
      const p = trajectory[trajectory.length - count + i];
      positions[i * 3] = p.x;
      positions[i * 3 + 1] = BALL_RADIUS * 0.5;
      positions[i * 3 + 2] = p.z;

      // Gradient: old = dim, new = bright
      const t = i / count;
      colors[i * 3] = 0.29 * t;     // R
      colors[i * 3 + 1] = 0.62 * t; // G
      colors[i * 3 + 2] = 1.0 * t;  // B
    }

    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
    geo.setDrawRange(0, count);
  }

  /**
   * Handle collision event — add visual marker.
   * @private
   */
  _onCollision(data) {
    if (this.collisionPoints.length > 50) {
      const oldest = this.collisionPoints.shift();
      this.collisionGroup.remove(oldest);
      oldest.geometry.dispose();
    }

    const geo = new THREE.SphereGeometry(0.015, 8, 8);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xF87171,
      transparent: true,
      opacity: 0.8,
    });
    const marker = new THREE.Mesh(geo, mat);
    marker.position.set(data.point.x, data.point.y, data.point.z);
    this.collisionGroup.add(marker);
    this.collisionPoints.push(marker);

    // Fade out over time
    const fadeStart = performance.now();
    const fadeAnim = () => {
      const elapsed = performance.now() - fadeStart;
      const alpha = 1 - elapsed / 3000;
      if (alpha <= 0) {
        this.collisionGroup.remove(marker);
        marker.geometry.dispose();
        marker.material.dispose();
        return;
      }
      mat.opacity = alpha * 0.8;
      requestAnimationFrame(fadeAnim);
    };
    fadeAnim();
  }

  /**
   * Toggle a visualization overlay.
   * @param {string} name
   * @param {boolean} [state]
   */
  toggle(name, state) {
    const current = this.toggles.get(name);
    const newState = state !== undefined ? state : !current;
    this.toggles.set(name, newState);

    if (this.arrows[name]) {
      this.arrows[name].visible = newState;
    }
  }

  /**
   * Clear collision markers.
   */
  clearCollisions() {
    for (const marker of this.collisionPoints) {
      this.collisionGroup.remove(marker);
      marker.geometry.dispose();
      marker.material.dispose();
    }
    this.collisionPoints = [];
  }

  /**
   * Get all toggle states for UI.
   * @returns {Map<string, boolean>}
   */
  getToggles() {
    return new Map(this.toggles);
  }
}

/**
 * @fileoverview 3D Bowling Objects — Ball, Pin, Lane, Pin Formation.
 * 
 * All geometry is procedural with exact dimensions from the physics document:
 * - Ball: radius = 0.108m, SphereGeometry
 * - Pin: height = 0.38m, LatheGeometry (realistic profile)
 * - Lane: 18.3m × 1.05m with oil/dry zone visualization
 */

import * as THREE from 'three';
import {
  BALL_RADIUS, PIN_HEIGHT, PIN_BASE_RADIUS,
  LANE_LENGTH, LANE_WIDTH, OIL_ZONE_END,
  PIN_POSITIONS, PIN_DECK_DISTANCE
} from '../config/PhysicsConstants.js';

// ═══════════════════════════════════════════════════════
//  BOWLING BALL
// ═══════════════════════════════════════════════════════

/**
 * Create bowling ball mesh with finger holes and premium PBR material.
 * @param {THREE.Material} material
 * @returns {THREE.Group}
 */
export function createBowlingBall(material) {
  const group = new THREE.Group();
  group.name = 'BowlingBall';

  // Main sphere
  const geometry = new THREE.SphereGeometry(BALL_RADIUS, 64, 48);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);

  // Finger holes (3 small cylinders subtracted visually)
  const holeGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.025, 16);
  const holeMat = new THREE.MeshStandardMaterial({
    color: 0x0A0A10,
    roughness: 0.9,
    metalness: 0.0,
  });

  const holePositions = [
    { x: 0, z: 0.04, rot: 0.15 },
    { x: -0.022, z: 0.055, rot: 0.2 },
    { x: 0.022, z: 0.055, rot: 0.2 },
  ];

  for (const hp of holePositions) {
    const hole = new THREE.Mesh(holeGeo, holeMat);
    hole.position.set(hp.x, BALL_RADIUS - 0.008, hp.z);
    hole.rotation.x = hp.rot;
    group.add(hole);
  }

  return group;
}

// ═══════════════════════════════════════════════════════
//  BOWLING PIN
// ═══════════════════════════════════════════════════════

/**
 * Create bowling pin mesh using LatheGeometry for realistic profile.
 * @param {THREE.Material} bodyMaterial
 * @param {THREE.Material} stripeMaterial
 * @returns {THREE.Group}
 */
export function createBowlingPin(bodyMaterial, stripeMaterial) {
  const group = new THREE.Group();
  group.name = 'BowlingPin';

  // Pin profile curve (cross-section silhouette)
  // Realistic bowling pin shape: wide base, narrow neck, rounded head
  const points = [];
  const h = PIN_HEIGHT;
  const segments = 32;

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const y = t * h;
    let r;

    if (t < 0.08) {
      // Base flat region
      r = PIN_BASE_RADIUS * 1.2;
    } else if (t < 0.25) {
      // Widening body (belly)
      const bt = (t - 0.08) / 0.17;
      r = PIN_BASE_RADIUS * 1.2 + (0.055 - PIN_BASE_RADIUS * 1.2) * Math.sin(bt * Math.PI / 2);
    } else if (t < 0.45) {
      // Wide belly
      const bt = (t - 0.25) / 0.20;
      r = 0.055 + 0.008 * Math.sin(bt * Math.PI);
    } else if (t < 0.65) {
      // Narrowing neck
      const bt = (t - 0.45) / 0.20;
      r = 0.055 - (0.055 - 0.025) * bt;
    } else if (t < 0.80) {
      // Neck
      const bt = (t - 0.65) / 0.15;
      r = 0.025 + 0.005 * Math.sin(bt * Math.PI);
    } else {
      // Head (rounded top)
      const bt = (t - 0.80) / 0.20;
      r = 0.028 * Math.cos(bt * Math.PI / 2);
    }

    points.push(new THREE.Vector2(Math.max(r, 0.001), y - h / 2));
  }

  const latheGeo = new THREE.LatheGeometry(points, 24);
  const pinMesh = new THREE.Mesh(latheGeo, bodyMaterial);
  pinMesh.castShadow = true;
  pinMesh.receiveShadow = true;
  group.add(pinMesh);

  // Red neck stripes (two thin rings)
  const stripeGeo = new THREE.TorusGeometry(0.027, 0.003, 8, 24);
  const stripe1 = new THREE.Mesh(stripeGeo, stripeMaterial);
  stripe1.position.y = h * 0.20 - h / 2;
  stripe1.rotation.x = Math.PI / 2;
  group.add(stripe1);

  const stripe2 = new THREE.Mesh(stripeGeo, stripeMaterial);
  stripe2.position.y = h * 0.23 - h / 2;
  stripe2.rotation.x = Math.PI / 2;
  group.add(stripe2);

  return group;
}

// ═══════════════════════════════════════════════════════
//  BOWLING LANE
// ═══════════════════════════════════════════════════════

/**
 * Create the complete bowling lane with gutters, oil zone, and approach.
 * @param {import('../rendering/MaterialLibrary.js').MaterialLibrary} materials
 * @returns {THREE.Group}
 */
export function createBowlingLane(materials) {
  const group = new THREE.Group();
  group.name = 'BowlingLane';

  // ── Oil Zone (first section of lane) ──
  const oilGeo = new THREE.BoxGeometry(LANE_WIDTH, 0.02, OIL_ZONE_END);
  const oilMesh = new THREE.Mesh(oilGeo, materials.get('laneOil'));
  oilMesh.position.set(0, -0.01, OIL_ZONE_END / 2);
  oilMesh.receiveShadow = true;
  group.add(oilMesh);

  // ── Dry Zone (latter section of lane) ──
  const dryLength = LANE_LENGTH - OIL_ZONE_END;
  const dryGeo = new THREE.BoxGeometry(LANE_WIDTH, 0.02, dryLength);
  const dryMesh = new THREE.Mesh(dryGeo, materials.get('laneDry'));
  dryMesh.position.set(0, -0.01, OIL_ZONE_END + dryLength / 2);
  dryMesh.receiveShadow = true;
  group.add(dryMesh);

  // ── Pin Deck (behind pins) ──
  // The physical floor ends at Z = 19.2. Lane ends at 18.3. So deck length should be 0.9.
  const deckLength = 0.9;
  const deckGeo = new THREE.BoxGeometry(LANE_WIDTH + 0.3, 0.02, deckLength);
  const deckMesh = new THREE.Mesh(deckGeo, materials.get('pinDeck'));
  deckMesh.position.set(0, -0.01, LANE_LENGTH + deckLength / 2); // Center is 18.3 + 0.45 = 18.75
  deckMesh.receiveShadow = true;
  group.add(deckMesh);

  // ── The Pit (where ball and pins fall) ──
  // Starts at Z = 19.2, ends at Z = 20.2
  const pitLength = 1.0;
  const pitDepth = 0.2;
  const pitGeo = new THREE.BoxGeometry(LANE_WIDTH + 0.6, pitDepth, pitLength);
  const pitMat = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.9 });
  const pitMesh = new THREE.Mesh(pitGeo, pitMat);
  // Position it so its top surface is below the floor level
  pitMesh.position.set(0, -pitDepth / 2 - 0.02, 19.2 + pitLength / 2);
  pitMesh.receiveShadow = true;
  group.add(pitMesh);

  // Pit Back Cushion (Wall to absorb impact visually)
  const cushionGeo = new THREE.BoxGeometry(LANE_WIDTH + 0.6, 0.4, 0.2);
  const cushionMat = new THREE.MeshStandardMaterial({ color: 0x111115, roughness: 0.7 });
  const cushionMesh = new THREE.Mesh(cushionGeo, cushionMat);
  cushionMesh.position.set(0, 0.1, 19.2 + pitLength + 0.1);
  cushionMesh.receiveShadow = true;
  group.add(cushionMesh);

  // ── Approach Area (behind foul line) ──
  const approachGeo = new THREE.BoxGeometry(LANE_WIDTH + 0.6, 0.02, 3);
  const approachMesh = new THREE.Mesh(approachGeo, materials.get('lane'));
  approachMesh.position.set(0, -0.01, -1.5);
  approachMesh.receiveShadow = true;
  group.add(approachMesh);

  // ── Gutters (both sides) ──
  const gutterWidth = 0.15;
  const gutterGeo = new THREE.BoxGeometry(gutterWidth, 0.06, LANE_LENGTH + 3);
  
  const leftGutter = new THREE.Mesh(gutterGeo, materials.get('gutter'));
  leftGutter.position.set(-LANE_WIDTH / 2 - gutterWidth / 2, -0.03, LANE_LENGTH / 2);
  leftGutter.receiveShadow = true;
  group.add(leftGutter);

  const rightGutter = new THREE.Mesh(gutterGeo, materials.get('gutter'));
  rightGutter.position.set(LANE_WIDTH / 2 + gutterWidth / 2, -0.03, LANE_LENGTH / 2);
  rightGutter.receiveShadow = true;
  group.add(rightGutter);

  // ── Lane Boards (subtle wood grain lines) ──
  const boardCount = 39; // Standard bowling lane has 39 boards
  const boardWidth = LANE_WIDTH / boardCount;
  const lineGeo = new THREE.BufferGeometry();
  const linePositions = [];

  for (let i = 1; i < boardCount; i++) {
    const x = -LANE_WIDTH / 2 + i * boardWidth;
    linePositions.push(x, 0.001, 0, x, 0.001, LANE_LENGTH);
  }

  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
  const lineMat = new THREE.LineBasicMaterial({
    color: 0x8B6914,
    transparent: true,
    opacity: 0.15,
  });
  const boardLines = new THREE.LineSegments(lineGeo, lineMat);
  group.add(boardLines);

  // ── Foul Line ──
  const foulLineGeo = new THREE.BoxGeometry(LANE_WIDTH + 0.02, 0.005, 0.02);
  const foulLineMat = new THREE.MeshBasicMaterial({ color: 0x333340 });
  const foulLine = new THREE.Mesh(foulLineGeo, foulLineMat);
  foulLine.position.set(0, 0.005, 0);
  group.add(foulLine);

  // ── Arrow Markers (guidance arrows on lane) ──
  const arrowPositions = [-0.3, -0.15, 0, 0.15, 0.3];
  for (const x of arrowPositions) {
    const arrowGeo = new THREE.BufferGeometry();
    const z = 4.5; // ~15 feet from foul line
    arrowGeo.setAttribute('position', new THREE.Float32BufferAttribute([
      x, 0.002, z - 0.15,
      x - 0.02, 0.002, z,
      x + 0.02, 0.002, z,
    ], 3));
    const arrowMat = new THREE.MeshBasicMaterial({
      color: 0x8B6914,
      transparent: true,
      opacity: 0.3,
      side: THREE.DoubleSide,
    });
    const arrow = new THREE.Mesh(arrowGeo, arrowMat);
    group.add(arrow);
  }

  // ── Ground Plane (large dark floor around the lane) ──
  const floorGeo = new THREE.PlaneGeometry(40, 40);
  const floorMesh = new THREE.Mesh(floorGeo, materials.get('floor'));
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.set(0, -0.02, 10);
  floorMesh.receiveShadow = true;
  group.add(floorMesh);

  return group;
}

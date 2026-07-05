/**
 * @fileoverview PBR Material Library — Premium materials for bowling objects.
 */

import * as THREE from 'three';

export class MaterialLibrary {
  constructor() {
    this.materials = {};
    this._createMaterials();
  }

  _createMaterials() {
    // ── Bowling Ball ──
    // High-gloss polyurethane with clearcoat
    this.materials.ball = new THREE.MeshPhysicalMaterial({
      color: 0x1A1A8A,
      metalness: 0.05,
      roughness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 0.9,
      envMapIntensity: 1.5,
      sheen: 0.3,
      sheenRoughness: 0.2,
      sheenColor: new THREE.Color(0x4040FF),
    });

    // Ball variants
    this.materials.ballRed = this.materials.ball.clone();
    this.materials.ballRed.color.set(0x8A1A1A);
    this.materials.ballRed.sheenColor.set(0xFF4040);

    this.materials.ballGreen = this.materials.ball.clone();
    this.materials.ballGreen.color.set(0x1A6A2A);
    this.materials.ballGreen.sheenColor.set(0x40FF60);

    this.materials.ballBlack = this.materials.ball.clone();
    this.materials.ballBlack.color.set(0x151520);
    this.materials.ballBlack.sheenColor.set(0x303050);

    // ── Bowling Pin ──
    // White lacquered wood with red stripe
    this.materials.pinBody = new THREE.MeshPhysicalMaterial({
      color: 0xF5F0E8,
      metalness: 0.0,
      roughness: 0.25,
      clearcoat: 0.6,
      clearcoatRoughness: 0.15,
      envMapIntensity: 0.8,
    });

    this.materials.pinStripe = new THREE.MeshPhysicalMaterial({
      color: 0xCC2020,
      metalness: 0.0,
      roughness: 0.3,
      clearcoat: 0.4,
      clearcoatRoughness: 0.2,
    });

    this.materials.pinBase = new THREE.MeshStandardMaterial({
      color: 0xE8DDD0,
      metalness: 0.0,
      roughness: 0.5,
    });

    // ── Lane Surface ──
    // Polished hardwood
    this.materials.lane = new THREE.MeshStandardMaterial({
      color: 0xC4956A,
      metalness: 0.0,
      roughness: 0.35,
      envMapIntensity: 0.6,
    });

    // Oil zone overlay (slightly different sheen)
    this.materials.laneOil = new THREE.MeshStandardMaterial({
      color: 0xC8986E,
      metalness: 0.02,
      roughness: 0.15, // Much smoother where oiled
      envMapIntensity: 0.9,
    });

    // Dry zone
    this.materials.laneDry = new THREE.MeshStandardMaterial({
      color: 0xBA8A60,
      metalness: 0.0,
      roughness: 0.45,
      envMapIntensity: 0.5,
    });

    // ── Lane Gutters ──
    this.materials.gutter = new THREE.MeshStandardMaterial({
      color: 0x303038,
      metalness: 0.3,
      roughness: 0.6,
    });

    // ── Floor ──
    this.materials.floor = new THREE.MeshStandardMaterial({
      color: 0x18181E,
      metalness: 0.1,
      roughness: 0.8,
    });

    // ── Pin Deck ──
    this.materials.pinDeck = new THREE.MeshStandardMaterial({
      color: 0xB88A58,
      metalness: 0.0,
      roughness: 0.4,
    });

    // ── Visualization Materials ──
    this.materials.gridLine = new THREE.LineBasicMaterial({
      color: 0x2A2A3A,
      transparent: true,
      opacity: 0.5,
    });

    this.materials.oilOverlay = new THREE.MeshBasicMaterial({
      color: 0x3B82F6,
      transparent: true,
      opacity: 0.08,
      side: THREE.DoubleSide,
    });

    this.materials.dryOverlay = new THREE.MeshBasicMaterial({
      color: 0xFBBF24,
      transparent: true,
      opacity: 0.04,
      side: THREE.DoubleSide,
    });
  }

  /**
   * Get a material by name.
   * @param {string} name
   * @returns {THREE.Material}
   */
  get(name) {
    return this.materials[name];
  }

  /** Dispose all materials. */
  dispose() {
    for (const mat of Object.values(this.materials)) {
      mat.dispose();
    }
  }
}

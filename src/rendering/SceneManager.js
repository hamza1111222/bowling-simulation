/**
 * @fileoverview Three.js Scene Manager — Premium rendering setup.
 * 
 * Sets up: Scene, Camera, HDRI Environment, Physically Correct Lighting,
 * and manages the overall 3D scene graph.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export class SceneManager {
  /**
   * @param {HTMLElement} container - DOM element to attach renderer to
   * @param {import('../core/EventBus.js').EventBus} eventBus
   */
  constructor(container, eventBus) {
    this.container = container;
    this.eventBus = eventBus;

    // ── Scene ──
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x08080F);
    this.scene.fog = new THREE.FogExp2(0x08080F, 0.015);

    // ── Camera ──
    const aspect = container.clientWidth / container.clientHeight;
    this.camera = new THREE.PerspectiveCamera(45, aspect, 0.1, 100);
    this.camera.position.set(-2, 3, -4);
    this.camera.lookAt(0, 0, 9);

    // ── Renderer ──
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    // ── Orbit Controls ──
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 1;
    this.controls.maxDistance = 30;
    this.controls.maxPolarAngle = Math.PI * 0.48;
    this.controls.target.set(0, 0.2, 9);
    this.controls.update();

    // ── Lighting ──
    this._setupLighting();

    // ── Environment ──
    this._setupEnvironment();

    // ── Resize Observer ──
    this._resizeObserver = new ResizeObserver(() => this.handleResize());
    this._resizeObserver.observe(container);

    // Camera presets
    this.cameraPresets = {
      default:    { pos: [-2, 3, -4],   target: [0, 0.2, 9] },
      followBall: { pos: [-2, 2.5, -2], target: [0, 0.1, 2] },
      topDown:    { pos: [0, 12, 9],    target: [0, 0, 9] },
      overheadFollow: { pos: [0, 5, -1], target: [0, 0, -1] },
      sideView:   { pos: [5, 1.5, 9],   target: [0, 0.2, 9] },
      pinZone:    { pos: [-1.5, 2, 16], target: [0, 0.2, 17.5] },
      cinematic:  { pos: [-3, 1.2, -1], target: [0, 0.1, 5] },
    };
  }

  /**
   * Setup physically correct lighting.
   * @private
   */
  _setupLighting() {
    // Key light — warm directional
    this.keyLight = new THREE.DirectionalLight(0xFFF5E6, 3);
    this.keyLight.position.set(5, 8, -3);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 0.5;
    this.keyLight.shadow.camera.far = 30;
    this.keyLight.shadow.camera.left = -10;
    this.keyLight.shadow.camera.right = 10;
    this.keyLight.shadow.camera.top = 10;
    this.keyLight.shadow.camera.bottom = -10;
    this.keyLight.shadow.bias = -0.001;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    // Fill light — cool
    this.fillLight = new THREE.DirectionalLight(0xB0C4DE, 1.2);
    this.fillLight.position.set(-4, 5, 5);
    this.scene.add(this.fillLight);

    // Rim light — accent
    this.rimLight = new THREE.DirectionalLight(0x4A9EFF, 0.8);
    this.rimLight.position.set(0, 3, 20);
    this.scene.add(this.rimLight);

    // Ambient — very subtle base
    this.ambientLight = new THREE.AmbientLight(0x1A1A2E, 0.5);
    this.scene.add(this.ambientLight);

    // Hemisphere — ground bounce
    this.hemiLight = new THREE.HemisphereLight(0x606080, 0x1A1A2E, 0.4);
    this.scene.add(this.hemiLight);
  }

  /**
   * Setup procedural environment for reflections.
   * Uses PMREMGenerator for physically accurate IBL.
   * @private
   */
  _setupEnvironment() {
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    pmremGenerator.compileEquirectangularShader();

    // Create a simple studio-like environment
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x111122);

    // Large area lights for soft reflections
    const envLight1 = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 10),
      new THREE.MeshBasicMaterial({ color: 0xFFFFFF, side: THREE.DoubleSide })
    );
    envLight1.position.set(0, 8, 0);
    envLight1.rotation.x = Math.PI / 2;
    envScene.add(envLight1);

    const envLight2 = new THREE.Mesh(
      new THREE.PlaneGeometry(6, 6),
      new THREE.MeshBasicMaterial({ color: 0xC0D0FF, side: THREE.DoubleSide })
    );
    envLight2.position.set(-5, 4, 0);
    envLight2.rotation.y = Math.PI / 2;
    envScene.add(envLight2);

    const envTexture = pmremGenerator.fromScene(envScene, 0.04).texture;
    this.scene.environment = envTexture;
    envScene.traverse(child => {
      if (child.geometry) child.geometry.dispose();
      if (child.material) child.material.dispose();
    });
    pmremGenerator.dispose();
  }

  /**
   * Handle container resize.
   */
  handleResize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;

    if (w === 0 || h === 0) return;

    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  /**
   * Animate camera to a preset position.
   * @param {string} presetName
   */
  setCameraPreset(presetName) {
    const preset = this.cameraPresets[presetName];
    if (!preset) return;

    const startPos = this.camera.position.clone();
    const endPos = new THREE.Vector3(...preset.pos);
    const startTarget = this.controls.target.clone();
    const endTarget = new THREE.Vector3(...preset.target);

    const duration = 800;
    const startTime = performance.now();

    const animate = () => {
      const elapsed = performance.now() - startTime;
      const t = Math.min(elapsed / duration, 1);
      const eased = t < 0.5
        ? 4 * t * t * t
        : 1 - Math.pow(-2 * t + 2, 3) / 2;

      this.camera.position.lerpVectors(startPos, endPos, eased);
      this.controls.target.lerpVectors(startTarget, endTarget, eased);
      this.controls.update();

      if (t < 1) requestAnimationFrame(animate);
    };
    animate();
  }

  /**
   * Render the scene.
   */
  render() {
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  /**
   * Get renderer info for performance display.
   * @returns {Object}
   */
  getRendererInfo() {
    const info = this.renderer.info;
    return {
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      textures: info.memory.textures,
      geometries: info.memory.geometries,
    };
  }

  /** Cleanup. */
  dispose() {
    this._resizeObserver.disconnect();
    this.controls.dispose();
    this.renderer.dispose();
  }
}

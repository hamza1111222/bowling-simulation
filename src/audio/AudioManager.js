import * as THREE from 'three';

export class AudioManager {
  /**
   * @param {THREE.Camera} camera
   * @param {import('../core/EventBus.js').EventBus} eventBus
   * @param {import('three').Group} ballMesh
   * @param {import('three').Scene} scene
   */
  constructor(camera, eventBus, ballMesh, scene) {
    this.eventBus = eventBus;
    this.scene = scene;
    
    // Create AudioListener and attach it to the camera
    this.listener = new THREE.AudioListener();
    camera.add(this.listener);

    this.audioContext = this.listener.context;

    // A positional audio object for the rolling ball
    this.rollingAudio = new THREE.PositionalAudio(this.listener);
    this.rollingAudio.setRefDistance(2);
    this.rollingAudio.setRolloffFactor(1);
    this.rollingAudio.setLoop(true);
    // Attach to ball
    if (ballMesh) {
      ballMesh.add(this.rollingAudio);
    }

    // Audio Buffers
    this.rollingBuffer = null;
    this.strikeBuffer = null;

    // Load actual sound files
    this._loadSounds();

    // Bind events
    this.eventBus.on('physics:rolling', this.onRolling.bind(this));
    this.eventBus.on('physics:impact', this.onCollision.bind(this));
    
    // We need to wait for a user interaction to start audio (browser policy)
    this.hasInteracted = false;

    // Audio Object Pool for zero-latency playback
    this.audioPoolSize = 20;
    this.audioPool = [];
    this.poolIndex = 0;
    this._initAudioPool(camera);
  }

  _initAudioPool(camera) {
    for (let i = 0; i < this.audioPoolSize; i++) {
      const audio = new THREE.PositionalAudio(this.listener);
      // We don't add them to the scene immediately, we add them at collision
      this.audioPool.push(audio);
    }
  }

  _loadSounds() {
    const audioLoader = new THREE.AudioLoader();

    // Load Rolling sound (used for both the drop thud and the continuous roll)
    audioLoader.load('assets/sounds/rolling.ogg', (buffer) => {
      this.rollingBuffer = buffer;
      this.rollingAudio.setBuffer(buffer);
      this.rollingAudio.setVolume(0);
    }, undefined, (err) => console.warn('Could not load rolling sound', err));

    // Load Strike sound
    audioLoader.load('assets/sounds/strike.ogg', (buffer) => {
      this.strikeBuffer = buffer;
    }, undefined, (err) => console.warn('Could not load strike sound', err));
  }

  _checkAudioContext() {
    if (!this.hasInteracted && this.audioContext.state === 'suspended') {
      this.audioContext.resume().then(() => {
        this.hasInteracted = true;
        if (!this.rollingAudio.isPlaying && this.rollingBuffer) {
          this.rollingAudio.play();
        }
      });
    } else if (this.hasInteracted && !this.rollingAudio.isPlaying && this.rollingBuffer) {
      this.rollingAudio.play();
    }
  }

  onRolling(data) {
    this._checkAudioContext();
    
    // data.speed is in m/s (usually 0 to 9)
    const speed = data.speed;
    const isKnocked = data.isKnocked || false;

    if (speed < 0.1 || isKnocked) {
      this.rollingAudio.setVolume(0);
      return;
    }

    // Map speed to volume and pitch
    // The downloaded rolling sound might be loud, so scale down volume
    const targetVolume = Math.min(speed / 10, 0.4);
    this.rollingAudio.setVolume(targetVolume);

    // Pitch: shift slightly based on speed
    const targetPlaybackRate = 0.8 + (speed / 20);
    this.rollingAudio.setPlaybackRate(targetPlaybackRate);
  }

  onCollision(data) {
    this._checkAudioContext();
    if (!this.strikeBuffer) return;

    const { impulseMagnitude, contactPoint, isPinPin, bodyA, bodyB } = data;
    
    // Very tiny impulses don't need sound
    if (impulseMagnitude < 0.5) return;

    // Detect if this is the "Drop" impact (Ball hitting the floor initially)
    const isFloorHit = (bodyA.colliderType === 0 && !bodyB) || (bodyB && bodyB.colliderType === 0 && !bodyA);
    
    // Get a pre-allocated audio node from the pool (Zero latency)
    const impactAudio = this.audioPool[this.poolIndex];
    this.poolIndex = (this.poolIndex + 1) % this.audioPoolSize;

    // If it's currently playing a previous sound, stop it
    if (impactAudio.isPlaying) impactAudio.stop();

    impactAudio.position.copy(contactPoint);
    impactAudio.setRefDistance(3);
    impactAudio.setRolloffFactor(1.5);
    
    // Set buffer and adjust pitch/volume based on hit type
    if (isFloorHit && this.rollingBuffer) {
        impactAudio.setBuffer(this.rollingBuffer);
        impactAudio.setVolume(Math.min(impulseMagnitude * 0.1, 0.5));
        impactAudio.setPlaybackRate(0.5); // Deep thud
        // Play only a short burst of the rolling clip for the drop
        impactAudio.setLoop(false);
    } else {
        impactAudio.setBuffer(this.strikeBuffer);
        // Volume scales with impulse
        impactAudio.setVolume(Math.min(impulseMagnitude * 0.1, 1.0));
        // Higher pitch for pin-pin clacks
        impactAudio.setPlaybackRate(isPinPin ? 1.5 : 1.0);
    }

    // Add to scene to ensure Three.js updates its matrix world for spatialization
    if (this.scene && !impactAudio.parent) {
      this.scene.add(impactAudio);
    }
    impactAudio.updateMatrixWorld();
    
    // Play instantly
    impactAudio.play();
  }
}

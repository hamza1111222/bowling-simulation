import { EventBus } from './src/core/EventBus.js';
import { PhysicsWorld } from './src/physics/PhysicsWorld.js';

const eventBus = new EventBus();
const physics = new PhysicsWorld(eventBus);

let pinPinCollisions = 0;
let ballPinCollisions = 0;

const uniqueHits = new Set();
const hitLog = [];

eventBus.on('physics:collision', (data) => {
  const pairId = [data.bodyA, data.bodyB].sort().join('-');
  if (uniqueHits.has(pairId)) return;
  uniqueHits.add(pairId);

  if (data.bodyA.startsWith('pin_') && data.bodyB && data.bodyB.startsWith('pin_')) {
    pinPinCollisions++;
    hitLog.push(`[Pin ↔ Pin] ${data.bodyA} collided with ${data.bodyB}`);
  } else if ((data.bodyA === 'ball' || data.bodyB === 'ball') && 
             (data.bodyA.startsWith('pin_') || (data.bodyB && data.bodyB.startsWith('pin_')))) {
    ballPinCollisions++;
    const pin = data.bodyA.startsWith('pin_') ? data.bodyA : data.bodyB;
    hitLog.push(`[Ball ↔ Pin] Ball hit ${pin}`);
  }
});

console.log("🔥 Launching a Pocket Shot...");
physics.setLaunchParams({
  velocity: 9.0,                 // Very fast!
  spinAxisAngle: -45 * Math.PI / 180, // Sharp hook angle to the left
  angularVelocity: 45.0,         // High spin rate for aggressive hook
  laneOffset: 0.15               // Pocket hit
});
physics.resetSimulation();
physics.start();

const dt = 1 / 60;
let frame = 0;

// Run simulation for up to 8 seconds
while (physics.running && frame < 480) {
  physics.update(dt);
  frame++;
}

console.log(`\n--- Collision Log ---`);
hitLog.forEach(log => console.log(log));

console.log(`\n--- Final Results ---`);
console.log(`Total Ball-to-Pin Collisions: ${ballPinCollisions}`);
console.log(`Total Pin-to-Pin Collisions: ${pinPinCollisions}`);
const pinsDown = physics.pins.filter(p => p.knocked).length;
console.log(`Total Pins Knocked Down: ${pinsDown} / 10 ${pinsDown === 10 ? '🎳 STRIKE! 🎳' : ''}`);

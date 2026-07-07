import { PhysicsWorld } from './src/physics/PhysicsWorld.js';

class MockEventBus {
  on() {}
  emit() {}
}
const eventBus = new MockEventBus();
const physics = new PhysicsWorld(eventBus);

console.log("🔥 Launching a Strong Hook Shot...");
physics.setLaunchParams({
  velocity: 7.5,                 // 7.5 m/s forward
  spinAxisAngle: 45 * Math.PI / 180,  // Positive angle hooks LEFT
  angularVelocity: 45.0,         // High spin
  laneOffset: 0.3                // Start from right side
});

physics.resetSimulation();
physics.start();

const dt = 1 / 60;
let frame = 0;
let lastZ = 0;

console.log(`Z (m)\t|\tX (m)\t|\tState`);
console.log(`----------------------------------------`);

// Run simulation until the ball reaches the pins
while (physics.running && physics.ball.position.z < 18.3 && frame < 600) {
  physics.update(dt);
  
  // Log trajectory every ~1 meter
  if (physics.ball.position.z - lastZ >= 1.0) {
    lastZ = physics.ball.position.z;
    const zStr = lastZ.toFixed(1);
    const xStr = physics.ball.position.x.toFixed(3);
    const state = physics.ball.motionState;
    console.log(`${zStr}\t|\t${xStr}\t|\t${state}`);
  }
  
  frame++;
}

console.log(`----------------------------------------`);
console.log(`Final Position at Pins: X = ${physics.ball.position.x.toFixed(3)} m`);

import { PhysicsWorld } from './src/physics/PhysicsWorld.js';

class MockEventBus {
  on() {}
  emit() {}
}
const eventBus = new MockEventBus();
const physics = new PhysicsWorld(eventBus);

function testShot(velocity, spinAxisAngleDeg, angularVelocity, laneOffset) {
  physics.resetSimulation();
  physics.setLaunchParams({
    velocity: velocity,
    spinAxisAngle: spinAxisAngleDeg * Math.PI / 180,
    angularVelocity: angularVelocity,
    laneOffset: laneOffset
  });
  
  physics.start();
  
  const dt = 1 / 60;
  for (let i = 0; i < 300; i++) { // 5 seconds
    physics.update(dt);
  }
  
  const score = physics.pins.filter(p => p.isFallen).length;
  return score;
}

// Grid search for a strike
console.log("Searching for Right-Handed Strikes...");

const velocities = [7, 7.5, 8, 8.5, 9];
const spins = [10, 15, 20, 25, 30];
const offsets = [0.05, 0.1, 0.15, 0.2, 0.25];
const angles = [15, 30, 45];

let strikes = [];

for (const v of velocities) {
  for (const spin of spins) {
    for (const offset of offsets) {
      for (const angle of angles) {
        let score = testShot(v, angle, spin, offset);
        if (score === 10) {
          strikes.push({v, angle, spin, offset});
          if (strikes.length >= 3) {
            console.log("Found some strikes:", strikes);
            process.exit(0);
          }
        }
      }
    }
  }
}

if (strikes.length === 0) {
  console.log("No righty strikes found with these params.");
} else {
  console.log("Found strikes:", strikes);
}

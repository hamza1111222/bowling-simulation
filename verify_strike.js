import { PhysicsWorld } from './src/physics/PhysicsWorld.js';

class MockEventBus {
  on() {}
  emit() {}
}
const eventBus = new MockEventBus();
const physics = new PhysicsWorld(eventBus);

physics.setLaunchParams({
  velocity: 9.0,
  spinAxisAngle: -30 * Math.PI / 180,
  angularVelocity: 20.0,
  laneOffset: -0.1
});

physics.start();

const dt = 1 / 60;
for (let i = 0; i < 300; i++) {
  physics.update(dt);
}

const score = physics.pins.filter(p => p.isFallen).length;
console.log("Pins fallen:", score);
for (const pin of physics.pins) {
  console.log(`${pin.id}: fallen=${pin.isFallen}, pos=${pin.position.x.toFixed(2)}, ${pin.position.y.toFixed(2)}, ${pin.position.z.toFixed(2)}`);
}

import { EventBus } from './src/core/EventBus.js';
import { PhysicsWorld } from './src/physics/PhysicsWorld.js';

const dt = 1 / 60;

function runTest() {
  const eventBus = new EventBus();
  const physics = new PhysicsWorld(eventBus);
  
  // Straight shot
  physics.setLaunchParams({ velocity: 8.5, spinAxisAngle: 0, angularVelocity: 0, laneOffset: 0.0 });
  physics.resetSimulation();
  physics.start();

  let firstPinHitTime = null;
  let impactSpeed = null;

  while (physics.running && physics.simTime < 5.0) {
    physics.update(dt);
    if (!firstPinHitTime && physics.ball.position.z >= 17.44) { // Head pin is at 18.3 - ~0.86 (deck layout)
       firstPinHitTime = physics.simTime;
       impactSpeed = physics.ball.velocity.length();
    }
  }

  console.log(`Straight Shot: Hit headpin at ${firstPinHitTime?.toFixed(2)}s with speed ${impactSpeed?.toFixed(2)} m/s`);

  // Hook shot
  physics.setLaunchParams({ velocity: 8.0, spinAxisAngle: -45 * Math.PI / 180, angularVelocity: 35.0, laneOffset: 0.3 });
  physics.resetSimulation();
  physics.start();

  let hookMaxX = 0;
  let impactX = null;

  while (physics.running && physics.simTime < 5.0) {
    if (physics.ball.position.x > hookMaxX) hookMaxX = physics.ball.position.x;
    
    physics.update(dt);
    
    if (impactX === null && physics.ball.position.z >= 17.44) {
       impactX = physics.ball.position.x;
    }
  }

  console.log(`Hook Shot: Max X = ${hookMaxX.toFixed(2)}m, Impact X = ${impactX?.toFixed(2)}m (Total Hook = ${(hookMaxX - impactX).toFixed(2)}m)`);
}

runTest();

import { EventBus } from './src/core/EventBus.js';
import { PhysicsWorld } from './src/physics/PhysicsWorld.js';

const dt = 1 / 60;

function runSimulation(name, launchParams) {
  console.log(`\n======================================================`);
  console.log(`▶ TEST CASE: ${name}`);
  console.log(`  Params: V=${launchParams.velocity} m/s, Spin=${(launchParams.spinAxisAngle * 180 / Math.PI).toFixed(0)}°, Offset=${launchParams.laneOffset}m`);
  console.log(`======================================================`);

  const eventBus = new EventBus();
  const physics = new PhysicsWorld(eventBus);
  
  physics.setLaunchParams(launchParams);
  physics.resetSimulation(); // MUST call this to apply the new params!
  physics.start();

  let maxFrames = 600; // 10 seconds max
  let frame = 0;
  
  while (physics.running && frame < maxFrames) {
    physics.update(dt);
    frame++;
    
    // Stop early if ball is resting or deactivated (in pit/gutter)
    if (!physics.ball.awake || physics.ball.motionState === 'resting') {
      break;
    }
  }

  console.log(`[Result] Simulation ended after ${frame} frames (${(frame * dt).toFixed(2)}s)`);
  console.log(`[Result] Final Ball Z: ${physics.ball.position.z.toFixed(2)}m`);
  console.log(`[Result] Final Ball X: ${physics.ball.position.x.toFixed(2)}m (Gutter is at X=±0.525m)`);
  
  const pinsDown = physics.pins.filter(p => p.knocked).length;
  console.log(`[Result] Pins Knocked Down: ${pinsDown} / 10`);
  
  if (physics.ball.position.y <= 0) {
    if (physics.ball.position.z > 19) {
      console.log(`[Status] Ball successfully fell into the back PIT.`);
    } else {
      console.log(`[Status] Ball fell into the side GUTTER.`);
    }
  } else {
    console.log(`[Status] Ball stopped on the lane (Speed: ${physics.ball.velocity.length().toFixed(2)} m/s).`);
  }
}

// ── Test 1: Straight Shot (No curve) ──
runSimulation("Straight Shot (Center)", {
  velocity: 8.0,
  spinAxisAngle: 0, 
  angularVelocity: 0,
  laneOffset: 0.0
});

// ── Test 2: Hook Shot (Pro Curve) ──
// Starting from the right side, spinning left to hit the "pocket"
runSimulation("Hook Shot (Pro Curve)", {
  velocity: 7.5,
  spinAxisAngle: -45 * Math.PI / 180, // Negative 45 degrees curves left
  angularVelocity: 40.0,
  laneOffset: 0.25 // Started from the right
});

// ── Test 3: Gutter Ball ──
// Starting too far left, goes straight into left gutter
runSimulation("Gutter Ball", {
  velocity: 6.0,
  spinAxisAngle: 0,
  angularVelocity: 0,
  laneOffset: -0.6 // Gutter is beyond -0.525
});

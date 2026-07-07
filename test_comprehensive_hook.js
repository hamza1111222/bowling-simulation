import { PhysicsWorld } from './src/physics/PhysicsWorld.js';

class MockEventBus {
  on() {}
  emit() {}
}
const eventBus = new MockEventBus();
const physics = new PhysicsWorld(eventBus);

function runTest(name, params) {
  console.log(`\n========================================================================================`);
  console.log(`🔥 TEST: ${name}`);
  console.log(`Params: Vel=${params.velocity}m/s, SpinAxis=${params.spinAxisAngle * 180 / Math.PI}°, SpinRate=${params.angularVelocity}rad/s, Offset=${params.laneOffset}m`);
  console.log(`========================================================================================`);
  console.log(`Z (m)\t| X (m)\t| State\t| Zone\t| Hook Force (N)\t| sin(θ)\t| vc.x\t| vc.z`);
  console.log(`----------------------------------------------------------------------------------------`);
  
  physics.setLaunchParams(params);
  physics.resetSimulation();
  physics.start();

  const dt = 1 / 240; // High precision
  let lastZ = -1;

  while (physics.running && physics.ball.position.z < 17.4 && physics.simTime < 5) {
    physics.update(dt);
    
    // Log every 0.5 meters
    if (physics.ball.position.z - lastZ >= 0.5) {
      lastZ = physics.ball.position.z;
      
      const zStr = lastZ.toFixed(1).padEnd(5);
      const xStr = physics.ball.position.x.toFixed(3).padStart(5);
      const state = physics.ball.motionState.padEnd(8);
      const hookForce = physics.newtonSolver.hookModel.currentHookForce.toFixed(2).padStart(5);
      const sinTheta = physics.newtonSolver.hookModel.currentSinTheta.toFixed(3);
      
      const v_contact = physics.frictionModel.computeContactVelocity(physics.ball, physics.ball.colliderParams.radius || 0.108);
      const vcxStr = v_contact.x.toFixed(3).padStart(6);
      const vczStr = v_contact.z.toFixed(3).padStart(6);

      let zone = "Dry";
      if (lastZ < 12) zone = "Heavy Oil";
      else if (lastZ < 15) zone = "Transition";
      zone = zone.padEnd(10);
      
      console.log(`${zStr}\t| ${xStr}\t| ${state}\t| ${zone}\t| ${hookForce} N\t\t| ${sinTheta}\t| ${vcxStr}\t| ${vczStr}`);
    }
  }
  console.log(`----------------------------------------------------------------------------------------`);
  console.log(`🏁 FINAL IMPACT X POSITION: ${physics.ball.position.x.toFixed(3)} m`);
  console.log(`========================================================================================\n`);
}

runTest("PRO HOOK SHOT (θ = 30°)", {
  velocity: 6.0,
  spinAxisAngle: 30 * Math.PI / 180,
  angularVelocity: 30.0,
  laneOffset: 0.1
});

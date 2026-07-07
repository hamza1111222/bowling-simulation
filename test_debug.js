import { PhysicsWorld } from './src/physics/PhysicsWorld.js';

class MockEventBus {
  constructor() {
    this.listeners = {};
  }
  on(event, cb) {
    if (!this.listeners[event]) this.listeners[event] = [];
    this.listeners[event].push(cb);
  }
  emit(event, data) {
    if (this.listeners[event]) {
      for (const cb of this.listeners[event]) cb(data);
    }
  }
}
const eventBus = new MockEventBus();
eventBus.on('physics:collision', (data) => {
  console.log(`COLLISION AT ${physics.ball.position.z.toFixed(2)}m: ${data.bodyA} vs ${data.bodyB}, normal: ${data.normal.x.toFixed(2)}, ${data.normal.y.toFixed(2)}, ${data.normal.z.toFixed(2)}`);
});
const physics = new PhysicsWorld(eventBus);

function runTest() {
  console.log(`\n🔥 TEST: DEBUG`);
  console.log(`Z (m)\t| State\t| vc.z\t| vc.x\t| Fx\t| Fz\t| Tx\t| v.z\t| w.x`);
  
  physics.setLaunchParams({
    velocity: 9.0,
    spinAxisAngle: 30 * Math.PI / 180,
    angularVelocity: 30.0,
    laneOffset: 0.1
  });
  physics.resetSimulation();
  physics.start();

  const dt = 1 / 240; // High precision
  let lastZ = -1;

  while (physics.running && physics.ball.position.z < 18.5 && physics.simTime < 5) {
    physics.update(dt);
    
    if (physics.ball.position.z > 16.5 && physics.ball.position.z - lastZ >= 0.1) {
      lastZ = physics.ball.position.z;
      
      const state = physics.ball.motionState;
      const v_contact = physics.frictionModel.computeContactVelocity(physics.ball, physics.ball.colliderParams.radius || 0.108);
      
      // Recompute forces to log them
      const mg = physics.ball.mass * 9.81;
      const { mu_k } = physics.frictionModel.getFrictionCoefficients(physics.ball.position.z);
      const force = new physics.newtonSolver._frictionForce.constructor();
      const torque = new physics.newtonSolver._torque.constructor();
      physics.frictionModel.computeSlidingFriction(physics.ball, mu_k, mg, 0.108, force, torque);

      console.log(`${lastZ.toFixed(2)}\t| ${state}\t| ${v_contact.z.toFixed(3)}\t| ${v_contact.x.toFixed(3)}\t| ${physics.ball.force.x.toFixed(2)}\t| ${physics.ball.force.z.toFixed(2)}\t| ${physics.ball.torque.x.toFixed(2)}\t| ${physics.ball.velocity.z.toFixed(3)}\t| ${physics.ball.angularVelocity.x.toFixed(3)}`);
    }
  }
}

runTest();

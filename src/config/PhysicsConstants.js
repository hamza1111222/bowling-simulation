/**
 * @fileoverview Physics constants from the bowling physics study document.
 * All values are derived from the Damascus University research paper.
 * Units: SI (meters, kilograms, seconds, radians)
 */

/** Gravitational acceleration (m/s²) */
export const GRAVITY = 9.81;

// ═══════════════════════════════════════════════════════
//  BOWLING BALL
// ═══════════════════════════════════════════════════════

/** Ball mass in kg (typical range: 6–7 kg) */
export const BALL_MASS = 6.35;

/** Ball radius in meters (diameter 21.6 cm) */
export const BALL_RADIUS = 0.108;

/**
 * Moment of inertia coefficient β for the ball.
 * I = β × m × r²
 * Real bowling ball: β ≈ 0.38–0.42 (non-homogeneous core)
 * We use β = 0.4 (solid sphere approximation, <5% error)
 */
export const BALL_INERTIA_COEFFICIENT = 0.4;

/** Ball moment of inertia (kg·m²) */
export const BALL_INERTIA = BALL_INERTIA_COEFFICIENT * BALL_MASS * BALL_RADIUS * BALL_RADIUS;

// ═══════════════════════════════════════════════════════
//  BOWLING PIN
// ═══════════════════════════════════════════════════════

/** Pin mass in kg */
export const PIN_MASS = 1.5;

/** Pin height in meters */
export const PIN_HEIGHT = 0.38;

/** Pin base radius in meters (diameter 5.4 cm) */
export const PIN_BASE_RADIUS = 0.027;

/** Pin capsule collision radius (matched to pin belly for proper chain reactions) */
export const PIN_COLLISION_RADIUS = 0.06;

/** Pin moment of inertia (approximated as cylinder) */
export const PIN_INERTIA = (1 / 12) * PIN_MASS * (3 * PIN_BASE_RADIUS * PIN_BASE_RADIUS + PIN_HEIGHT * PIN_HEIGHT);

// ═══════════════════════════════════════════════════════
//  BOWLING LANE
// ═══════════════════════════════════════════════════════

/** Lane total length in meters */
export const LANE_LENGTH = 18.3;

/** Lane width in meters */
export const LANE_WIDTH = 1.05;

/** Oil zone end position (measured from foul line, Z-axis) */
export const OIL_ZONE_END = 12.0;

/** Dry zone starts where oil ends */
export const DRY_ZONE_START = OIL_ZONE_END;

// ═══════════════════════════════════════════════════════
//  FRICTION COEFFICIENTS
// ═══════════════════════════════════════════════════════

/** Kinetic friction coefficient on oiled surface */
export const MU_KINETIC_OIL = 0.03;

/** Kinetic friction coefficient on dry wood surface */
export const MU_KINETIC_DRY = 0.12;

/** Rolling friction coefficient on oiled surface */
export const MU_ROLLING_OIL = 0.005;

/** Rolling friction coefficient on dry wood surface */
export const MU_ROLLING_DRY = 0.01;

/** Collision friction coefficient (ball-pin, pin-pin contacts) */
export const MU_COLLISION = 0.2; // Reduced slightly for realism

// ═══════════════════════════════════════════════════════
//  RESTITUTION COEFFICIENTS (e)
// ═══════════════════════════════════════════════════════

/** Ball ↔ Pin restitution. Lowered from 0.5 to 0.25 to prevent ball bouncing backwards (realism). */
export const RESTITUTION_BALL_PIN = 0.25;

/** Pin ↔ Pin restitution */
export const RESTITUTION_PIN_PIN = 0.4; // Reduced to prevent pins from being too bouncy

/** Ball ↔ Floor restitution */
export const RESTITUTION_BALL_FLOOR = 0.1;

/** Pin ↔ Floor restitution */
export const RESTITUTION_PIN_FLOOR = 0.2;

/** Pin ↔ Wall restitution */
export const RESTITUTION_PIN_WALL = 0.2;

/** Pit Cushion restitution (absorbs all energy) */
export const RESTITUTION_PIT = 0.0;

// ═══════════════════════════════════════════════════════
//  SIMULATION PARAMETERS
// ═══════════════════════════════════════════════════════

/** Fixed physics timestep in seconds (240Hz for high-fidelity collisions and no tunneling) */
export const FIXED_TIMESTEP = 1 / 240;

/** Maximum accumulated time before physics steps are capped */
export const MAX_ACCUMULATOR = 0.1;

/** Velocity threshold below which object is considered at rest (m/s) */
export const REST_VELOCITY_THRESHOLD = 0.01;

/** Angular velocity threshold for rest (rad/s) */
export const REST_ANGULAR_THRESHOLD = 0.05;

/** Contact velocity threshold for Rolling detection (m/s) */
export const ROLLING_THRESHOLD = 0.05;

/** Penetration correction factor (position correction) */
export const PENETRATION_SLOP = 0.001;

/** Penetration correction percentage per frame */
export const PENETRATION_CORRECTION = 0.2; // Reduced to stop explosive jitter

// ═══════════════════════════════════════════════════════
//  DEFAULT LAUNCH PARAMETERS
// ═══════════════════════════════════════════════════════

/** Default initial ball velocity (m/s) */
export const DEFAULT_INITIAL_VELOCITY = 8.0;

/** Default spin axis angle θ in radians (Hook ball: ~30°) */
export const DEFAULT_SPIN_AXIS_ANGLE = Math.PI / 6;

/** Default angular velocity magnitude (rad/s) */
export const DEFAULT_ANGULAR_VELOCITY = 30.0;

/** Default lateral lane offset (meters from center, negative = left) */
export const DEFAULT_LANE_OFFSET = -0.15;

// ═══════════════════════════════════════════════════════
//  PIN FORMATION (standard 10-pin triangle)
// ═══════════════════════════════════════════════════════

/**
 * Pin positions relative to the head pin.
 * Standard 10-pin bowling formation.
 * Spacing: ~30.48 cm (12 inches) between pin centers.
 */
export const PIN_SPACING = 0.3048;

/** Distance from foul line to head pin */
export const PIN_DECK_DISTANCE = 18.3 - 0.86;

/**
 * Standard 10-pin positions (X, Z offsets from head pin).
 * Row 1: 1 pin, Row 2: 2 pins, Row 3: 3 pins, Row 4: 4 pins
 */
export const PIN_POSITIONS = [
  // Row 1 (head pin)
  { x: 0, z: 0 },
  // Row 2
  { x: -PIN_SPACING / 2, z: PIN_SPACING * Math.sqrt(3) / 2 },
  { x:  PIN_SPACING / 2, z: PIN_SPACING * Math.sqrt(3) / 2 },
  // Row 3
  { x: -PIN_SPACING,     z: PIN_SPACING * Math.sqrt(3) },
  { x:  0,               z: PIN_SPACING * Math.sqrt(3) },
  { x:  PIN_SPACING,     z: PIN_SPACING * Math.sqrt(3) },
  // Row 4
  { x: -PIN_SPACING * 1.5, z: PIN_SPACING * Math.sqrt(3) * 1.5 },
  { x: -PIN_SPACING * 0.5, z: PIN_SPACING * Math.sqrt(3) * 1.5 },
  { x:  PIN_SPACING * 0.5, z: PIN_SPACING * Math.sqrt(3) * 1.5 },
  { x:  PIN_SPACING * 1.5, z: PIN_SPACING * Math.sqrt(3) * 1.5 },
];

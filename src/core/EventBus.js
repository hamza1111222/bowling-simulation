/**
 * @fileoverview Publish/Subscribe event system.
 * Decouples physics, rendering, and UI communication.
 */

export class EventBus {
  constructor() {
    /** @type {Map<string, Set<Function>>} */
    this._listeners = new Map();
  }

  /**
   * Subscribe to an event.
   * @param {string} event
   * @param {Function} callback
   * @returns {Function} Unsubscribe function
   */
  on(event, callback) {
    if (!this._listeners.has(event)) {
      this._listeners.set(event, new Set());
    }
    this._listeners.get(event).add(callback);

    return () => this.off(event, callback);
  }

  /**
   * Subscribe once.
   * @param {string} event
   * @param {Function} callback
   */
  once(event, callback) {
    const wrapper = (...args) => {
      callback(...args);
      this.off(event, wrapper);
    };
    this.on(event, wrapper);
  }

  /**
   * Unsubscribe from an event.
   * @param {string} event
   * @param {Function} callback
   */
  off(event, callback) {
    const listeners = this._listeners.get(event);
    if (listeners) {
      listeners.delete(callback);
      if (listeners.size === 0) {
        this._listeners.delete(event);
      }
    }
  }

  /**
   * Emit an event with data.
   * @param {string} event
   * @param {*} data
   */
  emit(event, data) {
    const listeners = this._listeners.get(event);
    if (listeners) {
      for (const callback of listeners) {
        callback(data);
      }
    }
  }

  /** Remove all listeners. */
  clear() {
    this._listeners.clear();
  }
}

// ═══════════════════════════════════════════════════════
//  EVENT NAMES — Type-safe event constants
// ═══════════════════════════════════════════════════════

export const Events = {
  // Simulation lifecycle
  SIM_START:        'sim:start',
  SIM_PAUSE:        'sim:pause',
  SIM_RESET:        'sim:reset',
  SIM_STEP:         'sim:step',
  SIM_SPEED_CHANGE: 'sim:speedChange',

  // Physics events
  PHYSICS_UPDATE:       'physics:update',
  PHYSICS_STATE_CHANGE: 'physics:stateChange',
  COLLISION_DETECTED:   'physics:collision',
  ROLLING_ACHIEVED:     'physics:rolling',
  HOOK_STARTED:         'physics:hookStarted',
  BALL_STOPPED:         'physics:ballStopped',
  ALL_SETTLED:          'physics:allSettled',

  // Object events
  OBJECT_SELECTED: 'object:selected',
  OBJECT_UPDATED:  'object:updated',

  // Camera events
  CAMERA_PRESET:  'camera:preset',
  CAMERA_CHANGED: 'camera:changed',

  // UI events
  PANEL_RESIZE:      'ui:panelResize',
  VIZ_TOGGLE:        'ui:vizToggle',
  COMMAND_PALETTE:    'ui:commandPalette',
  PARAM_CHANGE:      'ui:paramChange',
  TOAST:             'ui:toast',

  // Performance
  PERF_UPDATE: 'perf:update',
};

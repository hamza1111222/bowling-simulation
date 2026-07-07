/**
 * @fileoverview UI Builder — Premium dark-theme workspace interface.
 * 
 * Creates the complete UI layout:
 * - Top toolbar (simulation controls, camera, settings)
 * - Left dock (scene tree, visualization toggles, launch parameters)
 * - Right inspector (real-time physics data)
 * - Bottom panel (analytics charts, performance)
 */

import { Events } from '../core/EventBus.js';
import { MotionState } from '../physics/RigidBody.js';
import { radToDeg } from '../utils/MathUtils.js';

/**
 * Builds and manages the entire UI.
 */
export class UIManager {
  /**
   * @param {import('../core/EventBus.js').EventBus} eventBus
   * @param {import('../physics/PhysicsWorld.js').PhysicsWorld} physics
   */
  constructor(eventBus, physics) {
    this.eventBus = eventBus;
    this.physics = physics;

    /** @type {Object} References to dynamic UI elements */
    this.elements = {};

    /** @type {CanvasRenderingContext2D[]} Chart contexts */
    this.charts = {};

    /** @type {number[][]} Chart data buffers */
    this.chartData = {
      velocity: [],
      angularVel: [],
      energy: [],
      hookForce: [],
    };
    this.maxChartPoints = 300;

    this._buildUI();
    this._setupEventListeners();
  }

  /**
   * Build the complete UI DOM structure.
   * @private
   */
  _buildUI() {
    const app = document.getElementById('app');
    app.innerHTML = '';

    // ══════════════════════════════════════════
    //  TOOLBAR
    // ══════════════════════════════════════════
    const toolbar = this._el('div', 'toolbar');

    // Logo
    toolbar.appendChild(this._el('div', '', `
      <span style="font-weight:700;color:var(--accent-primary);font-size:14px;">⚛</span>
      <span style="font-weight:600;font-size:12px;color:var(--text-secondary);margin-left:6px;">BOWLING PHYSICS</span>
    `));

    toolbar.appendChild(this._divider());

    // Simulation controls
    this.elements.playBtn = this._toolbarBtn('▶', 'Play', () => this.physics.start());
    this.elements.pauseBtn = this._toolbarBtn('⏸', 'Pause', () => this.physics.pause());
    this.elements.stepBtn = this._toolbarBtn('⏭', 'Step', () => this.physics.stepOnce());
    this.elements.resetBtn = this._toolbarBtn('↺', 'Reset', () => {
      this.physics.reset();
      this._clearCharts();
    });
    toolbar.append(this.elements.playBtn, this.elements.pauseBtn, this.elements.stepBtn, this.elements.resetBtn);

    toolbar.appendChild(this._divider());

    // Speed control
    const speedGroup = this._el('div', '', '', { display: 'flex', alignItems: 'center', gap: '4px' });
    speedGroup.appendChild(this._el('span', '', '⏱', { fontSize: '12px', color: 'var(--text-tertiary)' }));
    this.elements.speedSelect = document.createElement('select');
    this.elements.speedSelect.className = 'input';
    this.elements.speedSelect.style.cssText = 'width:60px;height:24px;padding:0 4px;font-size:11px;';
    [0.1, 0.25, 0.5, 1, 2, 5].forEach(s => {
      const opt = document.createElement('option');
      opt.value = s;
      opt.textContent = `${s}×`;
      if (s === 1) opt.selected = true;
      this.elements.speedSelect.appendChild(opt);
    });
    this.elements.speedSelect.addEventListener('change', (e) => {
      this.physics.speed = parseFloat(e.target.value);
    });
    speedGroup.append(this.elements.speedSelect);
    toolbar.appendChild(speedGroup);

    toolbar.appendChild(this._divider());

    // Sim time display
    this.elements.simTime = this._el('span', 'perf-stat', `
      <span class="label">T</span>
      <span class="value">0.000s</span>
    `);
    toolbar.appendChild(this.elements.simTime);

    toolbar.appendChild(this._divider());

    // Camera presets
    const cameras = [
      ['🎯', 'Default', 'default'],
      ['🏐', 'Follow', 'followBall'],
      ['⬇', 'Top', 'topDown'],
      ['🚁', 'Overhead', 'overheadFollow'],
      ['➡', 'Side', 'sideView'],
      ['🎳', 'Pins', 'pinZone'],
    ];
    for (const [icon, label, preset] of cameras) {
      toolbar.appendChild(this._toolbarBtn(icon, label, () => {
        this.eventBus.emit(Events.CAMERA_PRESET, preset);
      }));
    }

    // Spacer
    toolbar.appendChild(this._el('div', '', '', { flex: '1' }));

    // Performance stats
    this.elements.fpsDisplay = this._el('span', 'perf-stat', `
      <span class="label">FPS</span>
      <span class="value">60</span>
    `);
    this.elements.physicsTimeDisplay = this._el('span', 'perf-stat', `
      <span class="label">PHY</span>
      <span class="value">0.0ms</span>
    `);
    toolbar.append(this.elements.fpsDisplay, this.elements.physicsTimeDisplay);

    app.appendChild(toolbar);

    // ══════════════════════════════════════════
    //  LEFT DOCK
    // ══════════════════════════════════════════
    const leftDock = this._el('div', 'left-dock');

    // Shot Presets section
    leftDock.appendChild(this._buildSection('Shot Presets', this._buildShotPresets()));

    // Launch Parameters section
    leftDock.appendChild(this._buildSection('Launch Parameters', this._buildLaunchPanel()));

    // Visualization Toggles section
    leftDock.appendChild(this._buildSection('Visualization', this._buildVizToggles()));

    // Scene Objects section
    leftDock.appendChild(this._buildSection('Scene Objects', this._buildSceneTree()));

    app.appendChild(leftDock);

    // ══════════════════════════════════════════
    //  VIEWPORT
    // ══════════════════════════════════════════
    const viewport = this._el('div', 'viewport-container');
    viewport.id = 'viewport';

    // Viewport overlay
    const overlay = this._el('div', 'viewport-overlay');
    overlay.innerHTML = `
      <div class="watermark">BOWLING PHYSICS SIMULATION · SCIENTIFIC COMPUTING PROJECT</div>
    `;

    // Motion state badge
    this.elements.stateBadge = this._el('div', '', '', {
      position: 'absolute', top: '12px', right: '12px',
      display: 'flex', gap: '8px', alignItems: 'center',
    });
    this.elements.stateBadge.innerHTML = `
      <span class="state-indicator idle"></span>
      <span class="badge badge-rolling" id="motionBadge">IDLE</span>
    `;
    overlay.appendChild(this.elements.stateBadge);

    // Pins knocked counter
    this.elements.pinsCounter = this._el('div', '', '', {
      position: 'absolute', top: '12px', left: '12px',
      fontFamily: 'var(--font-mono)', fontSize: '28px',
      fontWeight: '700', color: 'var(--accent-primary)',
      opacity: '0.8',
    });
    this.elements.pinsCounter.textContent = '0';
    overlay.appendChild(this.elements.pinsCounter);
    this.elements.pinsLabel = this._el('div', '', 'PINS', {
      position: 'absolute', top: '48px', left: '12px',
      fontSize: '10px', letterSpacing: '0.1em',
      color: 'var(--text-tertiary)', fontWeight: '600',
    });
    overlay.appendChild(this.elements.pinsLabel);

    viewport.appendChild(overlay);
    app.appendChild(viewport);

    // ══════════════════════════════════════════
    //  RIGHT INSPECTOR
    // ══════════════════════════════════════════
    const rightInspector = this._el('div', 'right-inspector');
    rightInspector.appendChild(this._buildSection('Ball Physics', this._buildBallInspector(), false));
    rightInspector.appendChild(this._buildSection('Friction & Hook', this._buildFrictionInspector(), false));
    rightInspector.appendChild(this._buildSection('Collision Data', this._buildCollisionInspector(), false));
    app.appendChild(rightInspector);

    // ══════════════════════════════════════════
    //  BOTTOM PANEL
    // ══════════════════════════════════════════
    const bottomPanel = this._el('div', 'bottom-panel');

    // Tab bar
    const tabBar = this._el('div', 'tab-bar');
    const tabs = ['Velocity', 'Angular ω', 'Energy', 'Hook Force'];
    tabs.forEach((name, i) => {
      const tab = this._el('button', `tab${i === 0 ? ' active' : ''}`, name);
      tab.dataset.chart = ['velocity', 'angularVel', 'energy', 'hookForce'][i];
      tab.addEventListener('click', () => {
        tabBar.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        this._switchChart(tab.dataset.chart);
      });
      tabBar.appendChild(tab);
    });
    bottomPanel.appendChild(tabBar);

    // Chart canvas
    const chartArea = this._el('div', 'chart-container');
    this.elements.chartCanvas = document.createElement('canvas');
    this.elements.chartCanvas.id = 'analyticsChart';
    chartArea.appendChild(this.elements.chartCanvas);

    this.elements.chartTitle = this._el('div', 'chart-title', 'VELOCITY (m/s)');
    chartArea.appendChild(this.elements.chartTitle);

    this.elements.chartValue = this._el('div', 'chart-value', '0.000', { color: 'var(--viz-velocity)' });
    chartArea.appendChild(this.elements.chartValue);

    bottomPanel.appendChild(chartArea);
    app.appendChild(bottomPanel);

    // Active chart
    this.activeChart = 'velocity';

    // Initialize chart context
    this._initChart();
  }

  // ════════════════════════════════════════════
  //  SECTION BUILDERS
  // ════════════════════════════════════════════

  // ════════════════════════════════════════════
  
  _buildShotPresets() {
    const container = this._el('div', '', '', { display: 'flex', flexDirection: 'column', gap: '8px' });
    
    const presets = [
      { name: '🎯 Straight Shot', params: { velocity: 8.0, spinAxisAngle: 0, angularVelocity: 0, laneOffset: 0.0, releaseHeight: 0.0 } },
      { name: '🌪️ Pro Hook (Left)', params: { velocity: 6.0, spinAxisAngle: 30 * Math.PI / 180, angularVelocity: 35.0, laneOffset: 0.15, releaseHeight: 0.0 } },
      { name: '🚫 Gutter Ball', params: { velocity: 6.0, spinAxisAngle: 0, angularVelocity: 0, laneOffset: -0.6, releaseHeight: 0.0 } }
    ];

    for (const preset of presets) {
      const btn = this._el('button', 'btn btn-ghost', preset.name, { width: '100%', justifyContent: 'flex-start', border: '1px solid var(--border-default)' });
      btn.addEventListener('click', () => {
        // Update physics
        this.physics.setLaunchParams(preset.params);
        this.physics.reset();
        this._clearCharts();

        // Update UI
        const updateSlider = (id, val, unit) => {
          const input = document.getElementById(id);
          if (input) {
            input.value = val;
            input.nextElementSibling.textContent = `${Number(val).toFixed(1)}${unit}`;
          }
        };
        
        updateSlider('slider-vel', preset.params.velocity, 'm/s');
        updateSlider('slider-angle', preset.params.spinAxisAngle * 180 / Math.PI, '°');
        updateSlider('slider-spin', preset.params.angularVelocity, 'rad/s');
        updateSlider('slider-offset', preset.params.laneOffset, 'm');
        updateSlider('slider-height', preset.params.releaseHeight, 'm');
      });
      container.appendChild(btn);
    }
    return container;
  }

  _buildLaunchPanel() {
    const container = this._el('div');
    const params = this.physics.launchParams;

    container.appendChild(this._slider('Velocity', 'v₀', 'm/s', 2, 12, params.velocity, 0.5, (v) => {
      this.physics.setLaunchParams({ velocity: v });
    }, 'slider-vel'));

    // Fix spin angle calculation for initial render since it's stored in radians
    const spinAngleDeg = params.spinAxisAngle * 180 / Math.PI;
    container.appendChild(this._slider('Spin Angle (+R/-L)', 'θ', '°', -90, 90, spinAngleDeg, 5, (v) => {
      this.physics.setLaunchParams({ spinAxisAngle: v * Math.PI / 180 });
    }, 'slider-angle'));

    container.appendChild(this._slider('Spin Speed', 'ω', 'rad/s', 0, 60, params.angularVelocity, 2, (v) => {
      this.physics.setLaunchParams({ angularVelocity: v });
    }, 'slider-spin'));

    container.appendChild(this._slider('Lane Offset', 'x₀', 'm', -0.6, 0.6, params.laneOffset, 0.05, (v) => {
      this.physics.setLaunchParams({ laneOffset: v });
    }, 'slider-offset'));

    container.appendChild(this._slider('Release Height', 'y₀', 'm', 0.00, 1.00, params.releaseHeight, 0.01, (v) => {
      this.physics.setLaunchParams({ releaseHeight: v });
    }, 'slider-height'));

    return container;
  }

  _buildVizToggles() {
    const container = this._el('div');
    const vizItems = [
      ['velocity',     '● Velocity',       '--viz-velocity'],
      ['angularVel',   '● Angular ω',      '--viz-angular'],
      ['hookForce',    '● Hook Force',      '--viz-hook'],
      ['trajectory',   '━ Trajectory',      '--viz-trajectory'],
      ['collision',    '◆ Collisions',      '--viz-collision'],
      ['contact',      '○ Contact Point',   '--viz-contact'],
      ['oilZone',      '▬ Oil Zones',       '--viz-oil-zone'],
      ['grid',         '# Grid',            '--border-default'],
      ['axes',         '⊕ Axes',           '--accent-primary'],
      ['momentum',     '● Momentum',        '--viz-momentum'],
      ['friction',     '● Friction',        '--viz-friction'],
      ['torque',       '● Torque',          '--viz-torque'],
      ['acceleration', '● Acceleration',    '--viz-acceleration'],
    ];

    for (const [key, label, colorVar] of vizItems) {
      const toggle = this._el('div', 'toggle active', `
        <div class="toggle-track"><div class="toggle-thumb"></div></div>
        <span class="toggle-label" style="color:var(${colorVar})">${label}</span>
      `);
      toggle.dataset.viz = key;
      toggle.addEventListener('click', () => {
        toggle.classList.toggle('active');
        this.eventBus.emit(Events.VIZ_TOGGLE, { name: key, active: toggle.classList.contains('active') });
      });

      // Set initial state based on defaults
      const defaults = ['velocity', 'angularVel', 'hookForce', 'trajectory', 'collision', 'contact', 'oilZone', 'grid', 'axes'];
      if (!defaults.includes(key)) {
        toggle.classList.remove('active');
      }

      container.appendChild(toggle);
    }

    return container;
  }

  _buildSceneTree() {
    const container = this._el('div');
    const items = ['🏐 Bowling Ball', ...Array.from({ length: 10 }, (_, i) => `🎳 Pin #${i + 1}`), '🛤️ Lane', '💡 Lights'];
    for (const item of items) {
      const row = this._el('div', '', item, {
        padding: '3px 0', fontSize: '12px', color: 'var(--text-secondary)',
        cursor: 'pointer',
      });
      row.addEventListener('mouseenter', () => row.style.color = 'var(--text-primary)');
      row.addEventListener('mouseleave', () => row.style.color = 'var(--text-secondary)');
      container.appendChild(row);
    }
    return container;
  }

  _buildBallInspector() {
    const container = this._el('div');
    const props = [
      ['Position', 'inspPos'],
      ['Velocity', 'inspVel'],
      ['Speed', 'inspSpeed'],
      ['Angular ω', 'inspAngVel'],
      ['|ω|', 'inspAngSpeed'],
      ['KE (linear)', 'inspKE'],
      ['KE (rotational)', 'inspRE'],
      ['Total Energy', 'inspTE'],
      ['Momentum', 'inspMom'],
    ];

    for (const [label, id] of props) {
      const row = this._el('div', 'prop-row');
      row.innerHTML = `
        <span class="prop-label">${label}</span>
        <span class="prop-value" id="${id}">—</span>
      `;
      container.appendChild(row);
      this.elements[id] = row.querySelector(`#${id}`);
    }

    return container;
  }

  _buildFrictionInspector() {
    const container = this._el('div');
    const props = [
      ['Zone', 'inspZone'],
      ['μk', 'inspMuK'],
      ['μr', 'inspMuR'],
      ['Motion State', 'inspMotion'],
      ['sin(θ)', 'inspSinTheta'],
      ['Hook Force', 'inspHookF'],
    ];

    for (const [label, id] of props) {
      const row = this._el('div', 'prop-row');
      row.innerHTML = `
        <span class="prop-label">${label}</span>
        <span class="prop-value" id="${id}">—</span>
      `;
      container.appendChild(row);
      this.elements[id] = row.querySelector(`#${id}`);
    }

    return container;
  }

  _buildCollisionInspector() {
    const container = this._el('div');
    const props = [
      ['Total Collisions', 'inspCollCount'],
      ['Pins Knocked', 'inspPinsDown'],
      ['Ball Collisions', 'inspBallColl'],
    ];

    for (const [label, id] of props) {
      const row = this._el('div', 'prop-row');
      row.innerHTML = `
        <span class="prop-label">${label}</span>
        <span class="prop-value" id="${id}">0</span>
      `;
      container.appendChild(row);
      this.elements[id] = row.querySelector(`#${id}`);
    }

    return container;
  }

  // ════════════════════════════════════════════
  //  CHART SYSTEM
  // ════════════════════════════════════════════

  _initChart() {
    const canvas = this.elements.chartCanvas;
    const container = canvas.parentElement;
    canvas.width = container.clientWidth * window.devicePixelRatio;
    canvas.height = container.clientHeight * window.devicePixelRatio;
    canvas.style.width = container.clientWidth + 'px';
    canvas.style.height = container.clientHeight + 'px';
    this.chartCtx = canvas.getContext('2d');
    this.chartCtx.scale(window.devicePixelRatio, window.devicePixelRatio);
  }

  _switchChart(name) {
    this.activeChart = name;
    const titles = {
      velocity: 'VELOCITY (m/s)',
      angularVel: 'ANGULAR VELOCITY (rad/s)',
      energy: 'ENERGY (J)',
      hookForce: 'HOOK FORCE (N)',
    };
    const colors = {
      velocity: 'var(--viz-velocity)',
      angularVel: 'var(--viz-angular)',
      energy: 'var(--viz-energy-ke)',
      hookForce: 'var(--viz-hook)',
    };
    this.elements.chartTitle.textContent = titles[name] || name;
    this.elements.chartValue.style.color = colors[name];
  }

  _drawChart() {
    const ctx = this.chartCtx;
    if (!ctx) return;

    const canvas = this.elements.chartCanvas;
    const w = canvas.width / window.devicePixelRatio;
    const h = canvas.height / window.devicePixelRatio;

    // Clear
    ctx.clearRect(0, 0, w, h);

    // Background
    ctx.fillStyle = '#0E0E16';
    ctx.fillRect(0, 0, w, h);

    const data = this.chartData[this.activeChart];
    if (!data || data.length < 2) return;

    // Find range
    let max = 0.1;
    for (const v of data) {
      if (v > max) max = v;
    }
    max *= 1.2; // padding

    // Grid lines
    ctx.strokeStyle = '#1A1A28';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = h * 0.1 + (h * 0.8) * (i / 4);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Data line
    const colors = {
      velocity: '#4A9EFF',
      angularVel: '#A78BFA',
      energy: '#34D399',
      hookForce: '#FB923C',
    };
    const color = colors[this.activeChart] || '#4A9EFF';

    // Gradient fill
    const gradient = ctx.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, color + '30');
    gradient.addColorStop(1, color + '05');

    ctx.beginPath();
    ctx.moveTo(0, h);

    const count = data.length;
    const step = w / (this.maxChartPoints - 1);

    for (let i = 0; i < count; i++) {
      const x = (this.maxChartPoints - count + i) * step;
      const y = h * 0.9 - (data[i] / max) * h * 0.8;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }

    // Fill
    const lastX = (this.maxChartPoints - 1) * step;
    ctx.lineTo(lastX, h);
    ctx.lineTo((this.maxChartPoints - count) * step, h);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();

    // Stroke
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const x = (this.maxChartPoints - count + i) * step;
      const y = h * 0.9 - (data[i] / max) * h * 0.8;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Current value dot
    if (count > 0) {
      const lastVal = data[count - 1];
      const lastY = h * 0.9 - (lastVal / max) * h * 0.8;
      ctx.beginPath();
      ctx.arc(lastX, lastY, 4, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(lastX, lastY, 6, 0, Math.PI * 2);
      ctx.strokeStyle = color + '60';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  _clearCharts() {
    for (const key of Object.keys(this.chartData)) {
      this.chartData[key] = [];
    }
  }

  // ════════════════════════════════════════════
  //  UPDATE
  // ════════════════════════════════════════════

  /**
   * Update UI with physics snapshot.
   * @param {Object} snapshot
   * @param {number} fps
   */
  update(snapshot, fps) {
    const ball = snapshot.ball;

    // ── Toolbar ──
    const simTimeEl = this.elements.simTime.querySelector('.value');
    if (simTimeEl) simTimeEl.textContent = `${snapshot.simTime.toFixed(3)}s`;

    const fpsEl = this.elements.fpsDisplay.querySelector('.value');
    if (fpsEl) {
      fpsEl.textContent = Math.round(fps);
      fpsEl.className = `value ${fps < 30 ? 'bad' : fps < 50 ? 'warn' : ''}`;
    }

    const phyEl = this.elements.physicsTimeDisplay.querySelector('.value');
    if (phyEl) phyEl.textContent = `${snapshot.physicsTime.toFixed(1)}ms`;

    // ── Motion State Badge ──
    const badge = document.getElementById('motionBadge');
    const indicator = this.elements.stateBadge.querySelector('.state-indicator');
    if (badge && indicator) {
      const stateMap = {
        [MotionState.SLIDING]:    { text: 'SLIDING',    cls: 'badge-sliding',    ind: 'sliding' },
        [MotionState.TRANSITION]: { text: 'TRANSITION', cls: 'badge-transition', ind: 'transition' },
        [MotionState.ROLLING]:    { text: 'ROLLING',    cls: 'badge-rolling',    ind: 'rolling' },
        [MotionState.RESTING]:    { text: 'RESTING',    cls: 'badge-rolling',    ind: 'idle' },
      };
      const st = stateMap[ball.motionState] || stateMap[MotionState.RESTING];
      badge.textContent = st.text;
      badge.className = `badge ${st.cls}`;
      indicator.className = `state-indicator ${st.ind}`;
    }

    // ── Pins Counter ──
    this.elements.pinsCounter.textContent = snapshot.pinsKnocked;

    // ── Inspector: Ball ──
    this._setText('inspPos', `${ball.position.x.toFixed(2)}, ${ball.position.y.toFixed(2)}, ${ball.position.z.toFixed(2)}`);
    this._setText('inspVel', `${ball.velocity.x.toFixed(2)}, ${ball.velocity.y.toFixed(2)}, ${ball.velocity.z.toFixed(2)}`);
    this._setText('inspSpeed', `${ball.speed.toFixed(3)} m/s`);
    this._setText('inspAngVel', `${ball.angularVelocity.x.toFixed(1)}, ${ball.angularVelocity.y.toFixed(1)}, ${ball.angularVelocity.z.toFixed(1)}`);
    this._setText('inspAngSpeed', `${ball.angularSpeed.toFixed(2)} rad/s`);
    this._setText('inspKE', `${ball.kineticEnergy.toFixed(2)} J`);
    this._setText('inspRE', `${ball.rotationalEnergy.toFixed(2)} J`);
    this._setText('inspTE', `${ball.totalEnergy.toFixed(2)} J`);
    this._setText('inspMom', `${ball.momentum.length().toFixed(2)} kg·m/s`);

    // ── Inspector: Friction ──
    this._setText('inspZone', snapshot.friction.zone === 'oil' ? '🔵 OIL' : '🟡 DRY');
    this._setText('inspMuK', snapshot.friction.mu_k.toFixed(3));
    this._setText('inspMuR', snapshot.friction.mu_r.toFixed(4));
    this._setText('inspMotion', ball.motionState);
    this._setText('inspSinTheta', snapshot.hook.sinTheta.toFixed(4));
    this._setText('inspHookF', `${snapshot.hook.force.toFixed(3)} N`);

    // ── Inspector: Collisions ──
    this._setText('inspCollCount', snapshot.totalCollisions);
    this._setText('inspPinsDown', snapshot.pinsKnocked);
    this._setText('inspBallColl', this.physics.ball.collisionCount);

    // ── Chart Data ──
    this.chartData.velocity.push(ball.speed);
    this.chartData.angularVel.push(ball.angularSpeed);
    this.chartData.energy.push(ball.totalEnergy);
    this.chartData.hookForce.push(snapshot.hook.force);

    for (const key of Object.keys(this.chartData)) {
      if (this.chartData[key].length > this.maxChartPoints) {
        this.chartData[key].shift();
      }
    }

    // Update current value display
    const currentValues = {
      velocity: ball.speed.toFixed(3),
      angularVel: ball.angularSpeed.toFixed(2),
      energy: ball.totalEnergy.toFixed(2),
      hookForce: snapshot.hook.force.toFixed(3),
    };
    this.elements.chartValue.textContent = currentValues[this.activeChart] || '—';

    // Draw chart
    this._drawChart();
  }

  // ════════════════════════════════════════════
  //  HELPERS
  // ════════════════════════════════════════════

  _setText(id, value) {
    const el = this.elements[id];
    if (el) el.textContent = value;
  }

  _el(tag, className = '', innerHTML = '', style = {}) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (innerHTML) el.innerHTML = innerHTML;
    Object.assign(el.style, style);
    return el;
  }

  _divider() {
    return this._el('div', 'toolbar-divider');
  }

  _toolbarBtn(icon, label, onClick) {
    const btn = this._el('button', 'toolbar-btn', `<span class="icon">${icon}</span><span>${label}</span>`);
    btn.addEventListener('click', onClick);
    return btn;
  }

  _slider(label, symbol, unit, min, max, value, step, onChange, id = '') {
    const container = this._el('div', 'slider-container', '', { marginBottom: '8px' });
    container.innerHTML = `
      <span class="slider-label" title="${label}">${symbol}</span>
      <input type="range" id="${id}" min="${min}" max="${max}" value="${value}" step="${step}">
      <span class="slider-value">${Number(value).toFixed(1)}${unit}</span>
    `;
    const input = container.querySelector('input');
    const display = container.querySelector('.slider-value');
    input.addEventListener('input', () => {
      const v = parseFloat(input.value);
      display.textContent = `${v.toFixed(1)}${unit}`;
      onChange(v);
    });
    return container;
  }

  _buildSection(title, content, collapsed = false) {
    const section = this._el('div', `panel-section${collapsed ? ' collapsed' : ''}`);
    const header = this._el('div', `panel-section-header${collapsed ? ' collapsed' : ''}`, `
      <span class="chevron">▼</span>
      <span>${title}</span>
    `);
    header.addEventListener('click', () => {
      section.classList.toggle('collapsed');
      header.classList.toggle('collapsed');
    });

    const body = this._el('div', 'panel-section-content');
    body.appendChild(content);

    section.append(header, body);
    return section;
  }

  _setupEventListeners() {
    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;

      switch (e.code) {
        case 'Space':
          e.preventDefault();
          this.physics.toggle();
          break;
        case 'KeyR':
          this.physics.reset();
          this._clearCharts();
          break;
        case 'KeyN':
          this.physics.stepOnce();
          break;
        case 'Digit1': this.eventBus.emit(Events.CAMERA_PRESET, 'default'); break;
        case 'Digit2': this.eventBus.emit(Events.CAMERA_PRESET, 'followBall'); break;
        case 'Digit3': this.eventBus.emit(Events.CAMERA_PRESET, 'topDown'); break;
        case 'Digit4': this.eventBus.emit(Events.CAMERA_PRESET, 'sideView'); break;
        case 'Digit5': this.eventBus.emit(Events.CAMERA_PRESET, 'pinZone'); break;
        case 'KeyG':
          this.eventBus.emit(Events.VIZ_TOGGLE, { name: 'grid' });
          break;
      }
    });

    // Resize chart on window resize
    window.addEventListener('resize', () => {
      setTimeout(() => this._initChart(), 100);
    });
  }
}

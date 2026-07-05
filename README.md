# Bowling Physics Simulation 🎳

A highly realistic 3D Bowling Simulation built with JavaScript, Three.js, and a custom-built physics engine from scratch. This project is designed for scientific computing and accurate physical simulations of a bowling ball and pins.

## 🌟 Features
- **Custom Physics Engine**: Simulates Newton's laws of motion, continuous collision detection (CCD), and realistic friction.
- **Hook Mechanics**: Advanced sliding and rolling friction modeling allowing the ball to hook like a pro.
- **Zero-Latency Audio**: Professional positional audio (spatial 3D sound) utilizing Web Audio API object pooling.
- **Dynamic Visualization**: Real-time graphing and debugging overlays for forces, velocity, momentum, and collision normal vectors.
- **Multiple Camera Angles**: Follow camera, top-down overhead, and side-view presets for precise analytical observation.

## 🚀 How to Run the Project

This project uses [Vite](https://vitejs.dev/) as a fast build tool and development server.

### Prerequisites
Make sure you have [Node.js](https://nodejs.org/) installed on your machine.

### Installation Steps

1. **Clone the repository** (if you haven't already):
   ```bash
   git clone https://github.com/hamza1111222/bowling-simulation.git
   cd bowling-simulation
   ```

2. **Install Dependencies**:
   Open your terminal in the project folder and run:
   ```bash
   npm install
   ```

3. **Start the Development Server**:
   ```bash
   npm run dev
   ```

4. **Open in Browser**:
   The terminal will provide a local link (usually `http://localhost:5173`). Open this link in your browser to start the simulation.

## 🛠️ Usage
- Use the **Left Panel** to tweak launch parameters (Velocity, Spin, Lane Offset, Drop Height).
- Use the **Right Panel** to inspect the real-time physical properties of the ball.
- Use the **Bottom Panel** to view live analytical charts.
- The **Top Bar** allows you to pause, play, step frame-by-frame, and switch camera angles.

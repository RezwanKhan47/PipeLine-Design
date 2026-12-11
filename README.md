# Natural Gas CMS Auto-Designer & Interactive P&ID Simulator

A modular React 18 + Vite + Tailwind CSS engineering web application for **Natural Gas Customer Metering Station (CMS) Auto-Design** and **Interactive P&ID Simulation**.

## Key Features

### 1. Calculation Studio
- **Dynamic Meter Runs:** Auto-summed connected load supporting 1 to $N$ meter runs.
- **CMS Classification:** Automatic LP/MP/HP station classification (`AS-060` through `F3-150`).
- **Pipe Sizing (Velocity Formula):** Schedule-40 pipe selection with live gas velocity utilization bar.
- **Regulator Sizing ($C_g$ & 10D Sensing Line):** Universal gas sizing with sub-critical/critical regime verification and pluggable manufacturer catalog (Emerson Fisher, Pietro Fiorentini, Honeywell RMG).
- **Meter Run Sizing:** Per-run Turbine, Rotary (RPD), and Diaphragm sizing with 3D/5D straight pipe lengths.
- **Canvas-Driven Bill of Materials & Exports:** Live BOM driven by the P&ID drawing, plus Excel (`.xlsx`) and printable PDF datasheet exports.

### 2. Interactive P&ID Simulator
- **Miro-Style Whiteboard & Magnetic Wiring:** Pointer-captured pan/zoom, `20px` grid snapping, alignment guides, magnetic port-to-port orthogonal wiring, draggable segment midpoint handles, and Undo/Redo (`Ctrl+Z` / `Ctrl+Y`).
- **Flexible 10D Sensing Lines:** Dedicated top/bottom sensing ports on SSV and Pilot Regulator, click-to-tap pipe anchors, T-branching, draggable non-clipping label pills, and live crimson trip pulses.
- **Industrial Equipment Library:** Inlet/Outlet Sources, Ball Valves, 5-Micron Dry Gas Filters, Reducers/Expanders, SSV, Pilot Regulators, Relief Valves, Pressure Gauges, Turbine Meters + EVC, Purging Points, and Offtake Points — all rotatable with selectable sizes and ANSI classes.
- **Build Mode vs. Simulation Mode:** Pre-simulation circuit validator, live pressure/flow/velocity graph solver, valve isolation, RV venting, SSV overpressure trip, live PNG and Draw.io (`.drawio`) exports, and Light/Dark mode with high-contrast cursors.

## Local Development

```bash
npm install
npm run dev
```

## Production Build

```bash
npm run build
```

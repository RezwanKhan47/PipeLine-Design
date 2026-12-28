import React, { useMemo } from 'react';
import { useCmsStore } from '../../store/useCmsStore';
import { solvePidPhysics } from '../../simulator/flowSolver';
import ComponentPalette from './ComponentPalette';
import SimulationCanvas from './SimulationCanvas';
import RightSidebar from './RightSidebar';

export default function PidSimulator() {
  const sim = useCmsStore((s) => s.sim);
  const safetyMargin = useCmsStore((s) => s.constants.safetyMargin);

  const physics = useMemo(
    () =>
      solvePidPhysics({
        nodes: sim.nodes,
        edges: sim.edges,
        simMode: sim.simMode || 'edit',
        playing: sim.playing,
        inletPressure: sim.inletPressure,
        demandLoad: sim.demandLoad,
        setpoint: sim.setpoint,
        tripLimit: sim.tripLimit,
        rvSetPressure: sim.rvSetPressure,
        ssvTripped: sim.ssvTripped,
        safetyMargin,
      }),
    [
      sim.nodes,
      sim.edges,
      sim.simMode,
      sim.playing,
      sim.inletPressure,
      sim.demandLoad,
      sim.setpoint,
      sim.tripLimit,
      sim.rvSetPressure,
      sim.ssvTripped,
      safetyMargin,
    ]
  );

  return (
    <div className="pid-simulator-shell flex-1 min-h-0 flex overflow-hidden">
      <ComponentPalette />
      <SimulationCanvas physics={physics} />
      <RightSidebar physics={physics} />
    </div>
  );
}

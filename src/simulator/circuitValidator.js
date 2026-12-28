/**
 * Pre-Simulation P&ID Circuit Validator
 * Checks structural completeness, connectivity from Inlet Source to Outlets/Purge,
 * and engineering safety warnings before entering Simulation Mode.
 */

export function validateCircuit(
  nodes = [],
  edges = [],
  { inletPressure = 60, reqPressure = 15, limitingVelocity = 60, physics = null } = {}
) {
  const errors = [];
  const warnings = [];
  const errorNodeIds = new Set();
  const warningNodeIds = new Set();

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  const sources = nodes.filter((n) => n.type === 'drs');
  const outlets = nodes.filter((n) => n.type === 'outlet');
  const offtakes = nodes.filter((n) => n.type === 'offtake_point');
  const openPurges = nodes.filter((n) => n.type === 'purging_point' && n.isOpen);
  const regulators = nodes.filter((n) => n.type === 'reg' || n.type === 'reg_ssv');

  // Check 1: At least one Inlet Gas Source
  if (sources.length === 0) {
    errors.push({
      code: 'NO_SOURCE',
      message: 'Missing Inlet Source: add at least one Inlet Source (DRS) to the canvas.',
    });
  }

  // Check 2: At least one Outlet, Offtake, or open Purging Point
  if (outlets.length === 0 && offtakes.length === 0 && openPurges.length === 0) {
    errors.push({
      code: 'NO_OUTLET',
      message: 'Missing Outlet: add at least one Outlet Source (or open Purging/Offtake Point).',
    });
  }

  // Build undirected adjacency for all non-sensing pipe/branch edges
  const adj = new Map();
  const degree = new Map();
  const edgeMap = new Map(edges.map((e) => [e.id, e]));
  nodes.forEach((n) => {
    adj.set(n.id, []);
    degree.set(n.id, 0);
  });

  const activeEdges = edges.filter((e) => {
    const isSensing = e.wireType === 'sensing' || e.kind === 'sensing';
    return !isSensing;
  });

  activeEdges.forEach((e) => {
    // Support pipe-tapped components (PG, RV, Purging Point, Offtake) mounted directly on a pipeline
    if (e.sourceTap?.edgeId) {
      const hostEdge = edgeMap.get(e.sourceTap.edgeId);
      const v = e.targetNodeId || e.to;
      if (hostEdge && adj.has(v)) {
        const hU = hostEdge.sourceNodeId || hostEdge.from;
        const hV = hostEdge.targetNodeId || hostEdge.to;
        if (adj.has(hU)) {
          adj.get(hU).push(v);
          adj.get(v).push(hU);
        }
        if (adj.has(hV)) {
          adj.get(hV).push(v);
          adj.get(v).push(hV);
        }
        degree.set(v, (degree.get(v) || 0) + 1);
      }
      return;
    }

    const u = e.sourceNodeId || e.from;
    const v = e.targetNodeId || e.to;
    if (adj.has(u) && adj.has(v)) {
      adj.get(u).push(v);
      adj.get(v).push(u);
      degree.set(u, (degree.get(u) || 0) + 1);
      degree.set(v, (degree.get(v) || 0) + 1);
    }
  });

  // Check 3: Connectivity from Inlet Sources to downstream destinations
  const visited = new Set();
  const queue = [];
  sources.forEach((s) => {
    visited.add(s.id);
    queue.push(s.id);
  });

  while (queue.length > 0) {
    const curr = queue.shift();
    for (const nxt of adj.get(curr) || []) {
      if (!visited.has(nxt)) {
        visited.add(nxt);
        queue.push(nxt);
      }
    }
  }

  if (sources.length > 0 && activeEdges.length === 0) {
    sources.forEach((s) => errorNodeIds.add(s.id));
    errors.push({
      code: 'NO_PIPES',
      message: 'No connected pipes: drag from a blue component port to connect your circuit.',
    });
  } else if (sources.length > 0) {
    const sinks = [...outlets, ...offtakes, ...openPurges];
    const connectedSinks = sinks.filter((s) => visited.has(s.id));
    if (sinks.length > 0 && connectedSinks.length === 0) {
      sinks.forEach((s) => errorNodeIds.add(s.id));
      sources.forEach((s) => errorNodeIds.add(s.id));
      errors.push({
        code: 'DISCONNECTED_SINK',
        message: 'No continuous pipe path connects an Inlet Source to any Outlet or Purge Point.',
      });
    }
  }

  // Check 4 (Non-blocking Warnings):
  // 4A. Unconnected dangling nodes
  const dangling = nodes.filter((n) => (degree.get(n.id) || 0) === 0);
  if (dangling.length > 0 && errors.length === 0) {
    dangling.forEach((n) => warningNodeIds.add(n.id));
    warnings.push({
      code: 'DANGLING_NODES',
      message: `${dangling.length} unconnected ${
        dangling.length === 1 ? 'component' : 'components'
      } on canvas (${dangling
        .slice(0, 3)
        .map((n) => n.label || n.type)
        .join(', ')}${dangling.length > 3 ? '…' : ''}).`,
    });
  }

  // 4B. Missing pressure regulator when inlet > required pressure
  if (inletPressure > reqPressure && regulators.length === 0 && errors.length === 0) {
    sources.forEach((s) => warningNodeIds.add(s.id));
    warnings.push({
      code: 'NO_REGULATOR',
      message: `No Pilot Regulator found while Inlet (${inletPressure} psig) > Required (${reqPressure} psig).`,
    });
  }

  // 4C. Velocity exceeding safe limit
  if (physics && errors.length === 0) {
    const highVelNodes = nodes.filter(
      (n) => (physics.nodeState?.[n.id]?.velocityFps || 0) > limitingVelocity
    );
    if (highVelNodes.length > 0) {
      highVelNodes.forEach((n) => warningNodeIds.add(n.id));
      warnings.push({
        code: 'HIGH_VELOCITY',
        message: `Gas velocity exceeds ${limitingVelocity} ft/sec on ${highVelNodes.length} component(s).`,
      });
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    errorNodeIds: Array.from(errorNodeIds),
    warningNodeIds: Array.from(warningNodeIds),
    checkedAt: Date.now(),
  };
}

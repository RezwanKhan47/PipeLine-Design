import { PIPE_SCH40_TABLE } from '../catalogs/cmsCatalog.js';

const M3_TO_SCF = 35.3147;
const BASE_PRESSURE_PSIA = 14.73;

function getPipeId(nominalSize) {
  const match =
    PIPE_SCH40_TABLE.find((p) => p.nominal === Number(nominalSize)) ||
    PIPE_SCH40_TABLE.find((p) => p.nominal >= Number(nominalSize)) ||
    PIPE_SCH40_TABLE[4];
  return match.id;
}

function calcVelocityFps(flowM3Hr, pressurePsig, nominalSize) {
  if (flowM3Hr <= 0) return 0;
  const scfh = flowM3Hr * M3_TO_SCF;
  const pAbs = Math.max(0.5, pressurePsig) + BASE_PRESSURE_PSIA;
  const id = getPipeId(nominalSize);
  return (0.75 * scfh) / (pAbs * id * id);
}

/**
 * Graph-based Pressure, Flow, Velocity, Valve Isolation, Relief Valve, SSV,
 * Purging Point, and Offtake Point Physics Solver.
 * Works strictly against whatever live `nodes` and `edges` are currently on the canvas,
 * including custom user-wired circuits in any edge direction.
 */
export function solvePidPhysics({
  nodes = [],
  edges = [],
  simMode = 'running',
  playing = true,
  inletPressure = 60,
  demandLoad = 100,
  setpoint = 15,
  tripLimit = 22,
  rvSetPressure = 18,
  ssvTripped = false,
  safetyMargin = 1.3,
}) {
  const isSimulating = simMode !== 'edit';
  const isActivelyFlowing = simMode === 'running' && playing;

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const edgeMap = new Map(edges.map((e) => [e.id, e]));

  const isSensingEdge = (e) => e.wireType === 'sensing' || e.kind === 'sensing';
  const getEdgeEnds = (e) => ({
    u: e.sourceNodeId || e.from,
    v: e.targetNodeId || e.to,
  });

  // Undirected adjacency for process pipes so custom user wires work regardless of drag direction
  const processAdj = new Map();
  const tapParentMap = new Map(); // childId -> { parentId, edge }
  const pipeTapEdgeMap = new Map(); // childId -> { hostEdgeId, edge } for pipe-mounted PG/RV/Purge/Offtake

  nodes.forEach((n) => {
    processAdj.set(n.id, []);
  });

  const nonSensingEdges = edges.filter((e) => !isSensingEdge(e));
  const isTapType = (t) =>
    t === 'pg' || t === 'rv' || t === 'purging_point' || t === 'offtake_point';

  nonSensingEdges.forEach((e) => {
    // Handle pipe-tapped components (mounted directly on top of a host pipeline via sourceTap)
    if (e.sourceTap?.edgeId) {
      const targetId = e.targetNodeId || e.to;
      const targetNode = nodeMap.get(targetId);
      if (targetNode && isTapType(targetNode.type)) {
        pipeTapEdgeMap.set(targetNode.id, { hostEdgeId: e.sourceTap.edgeId, edge: e });
      }
      return;
    }

    const { u, v } = getEdgeEnds(e);
    const nU = nodeMap.get(u);
    const nV = nodeMap.get(v);
    if (!nU || !nV) return;

    if (isTapType(nV.type) && !isTapType(nU.type)) {
      tapParentMap.set(nV.id, { parentId: nU.id, edge: e });
      return;
    }
    if (isTapType(nU.type) && !isTapType(nV.type)) {
      tapParentMap.set(nU.id, { parentId: nV.id, edge: e });
      return;
    }

    processAdj.get(u).push({ neighbor: v, edge: e });
    processAdj.get(v).push({ neighbor: u, edge: e });
  });

  // In Edit Mode, return clean static/idle telemetry without active flow or alarms
  if (!isSimulating) {
    const nodeState = {};
    nodes.forEach((n) => {
      nodeState[n.id] = {
        pressurized: false,
        pressureIn: n.type === 'drs' ? inletPressure : 0,
        pressureOut: 0,
        flowStd: 0,
        flowLine: 0,
        velocityFps: 0,
        status: 'edit',
        venting: false,
        tripped: false,
        depressurized: false,
      };
    });
    const edgeFlow = {};
    edges.forEach((e) => {
      edgeFlow[e.id] = {
        flowStd: 0,
        pressure: 0,
        velocityFps: 0,
        active: false,
        color: isSensingEdge(e)
          ? '#D97706'
          : e.zone === 'inlet'
          ? '#64748B'
          : '#64748B',
      };
    });

    return {
      nodeState,
      edgeFlow,
      effectiveSsvTripped: false,
      anyVenting: false,
      anyPurgingUnderPressure: false,
      totalFlowStd: 0,
      inletPressure,
      outletPressure: 0,
      systemStatus: 'edit',
      systemBanner: 'Build Mode — Wire & Arrange Components, Then Start Simulation',
    };
  }

  // Check if auto-trip condition is met (setpoint >= tripLimit) when a regulator & ssv / reg_ssv exist
  const hasSsv = nodes.some((n) => n.type === 'ssv' || n.type === 'reg_ssv');
  const anyNodeSsvTripped = nodes.some(
    (n) =>
      n.type === 'reg_ssv' &&
      (Boolean(n.ssvTripped) ||
        (Number(n.setpointPsig ?? setpoint) >= Number(n.tripLimitPsig ?? tripLimit)))
  );
  const effectiveSsvTripped =
    hasSsv && (ssvTripped || setpoint >= tripLimit || anyNodeSsvTripped);

  // Step 1: Forward pressure propagation from all DRS sources via BFS (building a DAG parent tree!)
  const nodeState = {};
  nodes.forEach((n) => {
    nodeState[n.id] = {
      pressurized: false,
      pressureIn: 0,
      pressureOut: 0,
      flowStd: 0,
      flowLine: 0,
      velocityFps: 0,
      status: 'isolated',
      venting: false,
      tripped: false,
      depressurized: false,
      zoneSolved: n.zone || 'inlet',
    };
  });

  // upstreamParentEdges: nodeId -> [{ parentId, edge }] discovered in BFS from DRS
  const upstreamEdges = new Map();
  nodes.forEach((n) => upstreamEdges.set(n.id, []));

  const queue = [];
  const depth = new Map();

  // Helper: resolve whether an edge attaches to a check_valve's 'inlet' (left at 0°) or 'outlet' (right at 0°)
  const resolveCheckValveSide = (cvNode, edge, neighborNode) => {
    if (edge) {
      const { u, v } = getEdgeEnds(edge);
      const portId = u === cvNode.id ? edge.sourcePort : v === cvNode.id ? edge.targetPort : null;
      if (portId === 'left') return 'inlet';
      if (portId === 'right') return 'outlet';
    }
    if (neighborNode) {
      const rad = ((Number(cvNode.rotation) || 0) * Math.PI) / 180;
      const fwdX = Math.cos(rad);
      const fwdY = Math.sin(rad);
      const dot = (neighborNode.x - cvNode.x) * fwdX + (neighborNode.y - cvNode.y) * fwdY;
      return dot <= 0 ? 'inlet' : 'outlet';
    }
    return 'inlet';
  };

  nodes
    .filter((n) => n.type === 'drs')
    .forEach((drs) => {
      depth.set(drs.id, 0);
      nodeState[drs.id].pressurized = true;
      nodeState[drs.id].pressureIn = inletPressure;
      nodeState[drs.id].pressureOut = inletPressure;
      nodeState[drs.id].status = 'optimal';
      nodeState[drs.id].zoneSolved = 'inlet';
      queue.push({ id: drs.id, pressure: inletPressure, zone: 'inlet', d: 0, viaEdge: null, fromId: null });
    });

  while (queue.length > 0) {
    const { id, pressure, zone, d, viaEdge, fromId } = queue.shift();
    const node = nodeMap.get(id);
    if (!node) continue;

    const st = nodeState[id];
    st.pressurized = true;
    st.pressureIn = pressure;
    st.zoneSolved = zone;

    if (
      (node.type === 'bv' ||
        node.type === 'globe_valve' ||
        node.type === 'butterfly_valve') &&
      node.isOpen === false
    ) {
      st.pressureOut = 0;
      st.status = 'isolated';
      continue;
    }

    // Directional Non-Return Check Valve: permits inlet -> outlet only; blocks reverse pressure
    if (node.type === 'check_valve') {
      const incomingSide = resolveCheckValveSide(node, viaEdge, nodeMap.get(fromId));
      if (incomingSide === 'outlet') {
        st.pressureOut = 0;
        st.reverseBlocked = true;
        st.status = 'blocked';
        continue;
      }
      st.reverseBlocked = false;
      st.pressureOut = pressure;
      st.status = 'optimal';
      for (const { neighbor, edge } of processAdj.get(id) || []) {
        if (neighbor === fromId) continue;
        const outSide = resolveCheckValveSide(node, edge, nodeMap.get(neighbor));
        if (outSide !== 'outlet') continue;
        const prevD = depth.get(neighbor);
        if (prevD === undefined) {
          depth.set(neighbor, d + 1);
          upstreamEdges.get(neighbor).push({ parentId: id, edge });
          queue.push({
            id: neighbor,
            pressure,
            zone,
            d: d + 1,
            viaEdge: edge,
            fromId: id,
          });
        } else if (prevD === d + 1) {
          upstreamEdges.get(neighbor).push({ parentId: id, edge });
        }
      }
      continue;
    }

    if (node.type === 'ssv' && effectiveSsvTripped) {
      st.pressureOut = 0;
      st.tripped = true;
      st.status = 'tripped';
      continue;
    }

    if (node.type === 'reg_ssv') {
      const nodeSetP =
        node.setpointPsig !== undefined ? Number(node.setpointPsig) : setpoint;
      const nodeTripP =
        node.tripLimitPsig !== undefined ? Number(node.tripLimitPsig) : tripLimit;
      const isTripped =
        Boolean(node.ssvTripped) || effectiveSsvTripped || nodeSetP >= nodeTripP;
      if (isTripped) {
        st.pressureOut = 0;
        st.tripped = true;
        st.status = 'tripped';
        continue;
      }
      const outP = Math.min(pressure, nodeSetP);
      st.pressureOut = outP;
      st.status = 'optimal';
      for (const { neighbor, edge } of processAdj.get(id) || []) {
        const prevD = depth.get(neighbor);
        if (prevD === undefined) {
          depth.set(neighbor, d + 1);
          upstreamEdges.get(neighbor).push({ parentId: id, edge });
          queue.push({
            id: neighbor,
            pressure: outP,
            zone: 'regulated',
            d: d + 1,
            viaEdge: edge,
            fromId: id,
          });
        } else if (prevD === d + 1) {
          upstreamEdges.get(neighbor).push({ parentId: id, edge });
        }
      }
      continue;
    }

    let outP = pressure;
    let nextZone = zone;
    if (node.type === 'reg') {
      outP = Math.min(pressure, setpoint);
      nextZone = 'regulated';
    }
    st.pressureOut = outP;
    st.status = 'optimal';

    for (const { neighbor, edge } of processAdj.get(id) || []) {
      const prevD = depth.get(neighbor);
      if (prevD === undefined) {
        depth.set(neighbor, d + 1);
        upstreamEdges.get(neighbor).push({ parentId: id, edge });
        queue.push({
          id: neighbor,
          pressure: outP,
          zone: nextZone,
          d: d + 1,
          viaEdge: edge,
          fromId: id,
        });
      } else if (prevD === d + 1) {
        // Parallel path at same BFS depth
        upstreamEdges.get(neighbor).push({ parentId: id, edge });
      }
    }
  }

  // Helper to resolve upstream feeding node for both direct-wired and pipe-tapped components
  const resolveTapParent = (childId) => {
    const direct = tapParentMap.get(childId);
    if (direct) return direct;

    const pipeTap = pipeTapEdgeMap.get(childId);
    if (!pipeTap) return null;

    const hostEdge = edgeMap.get(pipeTap.hostEdgeId);
    if (!hostEdge) return null;

    const { u: hU, v: hV } = getEdgeEnds(hostEdge);
    const dU = depth.get(hU);
    const dV = depth.get(hV);

    let upstreamId = null;
    if (dU !== undefined && dV !== undefined) {
      if (dU < dV) upstreamId = hU;
      else if (dV < dU) upstreamId = hV;
      else {
        upstreamId =
          (nodeState[hU]?.pressureOut || 0) >= (nodeState[hV]?.pressureOut || 0)
            ? hU
            : hV;
      }
    } else if (dU !== undefined) {
      upstreamId = hU;
    } else if (dV !== undefined) {
      upstreamId = hV;
    } else {
      upstreamId = hU || hV || null;
    }

    if (!upstreamId) return null;
    return { parentId: upstreamId, hostEdgeId: hostEdge.id, edge: pipeTap.edge };
  };

  // Step 2: Evaluate Purging Points, Offtake Points, Pressure Gauges & Relief Valves
  let anyPurgingUnderPressure = false;
  let purgeDropRatio = 0;
  const branchDrawSources = []; // { parentId, flowStd, edgeId, hostEdgeId }

  // 2A. Purging Points
  nodes
    .filter((n) => n.type === 'purging_point')
    .forEach((purgeNode) => {
      const st = nodeState[purgeNode.id];
      const conn = resolveTapParent(purgeNode.id);
      const parentSt = conn ? nodeState[conn.parentId] : null;
      const headerP = parentSt && parentSt.pressurized ? parentSt.pressureOut : 0;
      const isOpen = Boolean(purgeNode.isOpen);

      if (!isOpen) {
        st.pressurized = headerP > 0;
        st.pressureIn = headerP;
        st.pressureOut = 0;
        st.flowStd = 0;
        st.venting = false;
        st.status = 'closed';
        return;
      }

      if (headerP > 0) {
        const sz = Number(purgeNode.nominalSize) || 1;
        const baseRate = sz <= 0.5 ? 18 : sz <= 1 ? 45 : 120;
        const pressureScale = Math.max(0.3, headerP / 15);
        const ventFlow = isActivelyFlowing
          ? Number((baseRate * pressureScale).toFixed(1))
          : 0;
        const dropPct = sz >= 2 ? 0.08 : sz >= 1 ? 0.04 : 0.02;

        purgeDropRatio = Math.max(purgeDropRatio, dropPct);
        anyPurgingUnderPressure = true;

        st.pressurized = true;
        st.pressureIn = Number((headerP * (1 - dropPct)).toFixed(2));
        st.pressureOut = 0;
        st.flowStd = ventFlow;
        st.venting = true;
        st.status = 'purging';

        if (conn && ventFlow > 0) {
          branchDrawSources.push({
            parentId: conn.parentId,
            flowStd: ventFlow,
            edgeId: conn.edge?.id,
            hostEdgeId: conn.hostEdgeId || null,
          });
        }
      } else {
        st.pressurized = false;
        st.pressureIn = 0;
        st.pressureOut = 0;
        st.flowStd = 0;
        st.venting = false;
        st.depressurized = true;
        st.status = 'depressurized';

        if (conn && parentSt && !parentSt.pressurized) {
          parentSt.pressureIn = 0;
          parentSt.pressureOut = 0;
          parentSt.depressurized = true;
        }
      }
    });

  if (anyPurgingUnderPressure && purgeDropRatio > 0) {
    nodes.forEach((n) => {
      if (n.type === 'drs' || n.type === 'purging_point' || n.type === 'offtake_point') return;
      const st = nodeState[n.id];
      if (st.pressurized && st.pressureOut > 0) {
        st.pressureOut = Number((st.pressureOut * (1 - purgeDropRatio)).toFixed(2));
      }
    });
  }

  // 2B. Offtake Points
  nodes
    .filter((n) => n.type === 'offtake_point')
    .forEach((offtakeNode) => {
      const st = nodeState[offtakeNode.id];
      const conn = resolveTapParent(offtakeNode.id);
      const parentSt = conn ? nodeState[conn.parentId] : null;
      const headerP = parentSt && parentSt.pressurized ? parentSt.pressureOut : 0;
      const isOpen = Boolean(offtakeNode.isOpen);

      if (!isOpen) {
        st.pressurized = headerP > 0;
        st.pressureIn = headerP;
        st.pressureOut = 0;
        st.flowStd = 0;
        st.status = 'standby';
        return;
      }

      if (headerP > 0) {
        const configuredDraw = Math.max(0, Number(offtakeNode.branchFlow) || 0);
        const liveFlow = isActivelyFlowing ? (configuredDraw * demandLoad) / 100 : 0;
        st.pressurized = true;
        st.pressureIn = headerP;
        st.pressureOut = headerP;
        st.flowStd = liveFlow;
        st.status = 'active';

        if (conn && liveFlow > 0) {
          branchDrawSources.push({
            parentId: conn.parentId,
            flowStd: liveFlow,
            edgeId: conn.edge?.id,
            hostEdgeId: conn.hostEdgeId || null,
          });
        }
      } else {
        st.pressurized = false;
        st.pressureIn = 0;
        st.pressureOut = 0;
        st.flowStd = 0;
        st.status = 'isolated';
      }
    });

  // 2C. Pressure Gauges & Relief Valves
  nodes
    .filter((n) => n.type === 'pg' || n.type === 'rv')
    .forEach((instNode) => {
      const conn = resolveTapParent(instNode.id);
      const parentSt = conn ? nodeState[conn.parentId] : null;
      if (!parentSt) return;
      const tSt = nodeState[instNode.id];
      tSt.pressurized = parentSt.pressurized && parentSt.pressureOut > 0;
      tSt.pressureIn = tSt.pressurized ? parentSt.pressureOut : 0;
      tSt.pressureOut = tSt.pressurized ? parentSt.pressureOut : 0;
      tSt.status = tSt.pressurized ? 'optimal' : 'isolated';

      if (instNode.type === 'rv') {
        const isVenting =
          tSt.pressurized &&
          !effectiveSsvTripped &&
          tSt.pressureOut > rvSetPressure &&
          tSt.pressureOut < tripLimit;
        tSt.venting = isVenting;
        tSt.status = isVenting ? 'caution' : tSt.pressurized ? 'optimal' : 'isolated';
      }
    });

  // Step 3: Backward demand flow aggregation along discovered BFS DAG up to DRS
  const edgeFlow = {};
  edges.forEach((e) => {
    edgeFlow[e.id] = {
      flowStd: 0,
      pressure: 0,
      velocityFps: 0,
      active: false,
      color: isSensingEdge(e) ? '#D97706' : '#94A3B8',
    };
  });

  const backtrackDemand = (startNodeId, flowAmount) => {
    if (flowAmount <= 0) return;
    const visitedBack = new Set([startNodeId]);
    const bQueue = [{ id: startNodeId, amount: flowAmount }];

    while (bQueue.length > 0) {
      const { id, amount } = bQueue.shift();
      const parents = (upstreamEdges.get(id) || []).filter(
        ({ parentId }) => nodeState[parentId]?.pressurized && nodeState[parentId]?.pressureOut > 0
      );
      if (parents.length === 0) continue;

      const share = amount / parents.length;
      parents.forEach(({ parentId, edge }) => {
        if (edgeFlow[edge.id]) {
          edgeFlow[edge.id].flowStd += share;
        }
        nodeState[parentId].flowStd += share;
        if (!visitedBack.has(parentId)) {
          visitedBack.add(parentId);
          bQueue.push({ id: parentId, amount: share });
        }
      });
    }
  };

  const activeOutlets = nodes.filter(
    (n) => n.type === 'outlet' && nodeState[n.id].pressurized && isActivelyFlowing
  );

  activeOutlets.forEach((outlet) => {
    const branchFlow = ((Number(outlet.designStdFlow) || 150) * demandLoad) / 100;
    if (branchFlow <= 0) return;
    nodeState[outlet.id].flowStd += branchFlow;
    backtrackDemand(outlet.id, branchFlow);
  });

  branchDrawSources.forEach(({ parentId, flowStd, edgeId, hostEdgeId }) => {
    if (edgeId && edgeFlow[edgeId]) {
      edgeFlow[edgeId].flowStd += flowStd;
    }
    if (hostEdgeId && edgeFlow[hostEdgeId]) {
      edgeFlow[hostEdgeId].flowStd += flowStd;
    }
    if (nodeState[parentId]) {
      nodeState[parentId].flowStd += flowStd;
      backtrackDemand(parentId, flowStd);
    }
  });

  // Step 4: Compute EVC line flows, velocities, and live pipe colors
  const anyVenting = nodes.some((n) => n.type === 'rv' && nodeState[n.id].venting);
  const anyClosedInletValve = nodes.some(
    (n) =>
      (n.type === 'bv' || n.type === 'globe_valve' || n.type === 'butterfly_valve') &&
      n.zone === 'inlet' &&
      n.isOpen === false
  );

  nodes.forEach((n) => {
    const st = nodeState[n.id];
    const pFactor = (st.pressureOut + BASE_PRESSURE_PSIA) / BASE_PRESSURE_PSIA;
    st.flowLine = st.flowStd > 0 ? st.flowStd / pFactor : 0;

    const velP = st.zoneSolved === 'inlet' ? st.pressureIn : st.pressureOut;
    const nominal = n.type === 'reg' ? 6 : n.nominalSize || 4;
    st.velocityFps = calcVelocityFps(st.flowStd * (safetyMargin > 0 ? 1 : 1), velP, nominal);

    if (n.type === 'reg' || n.type === 'reg_ssv') {
      if (st.tripped || effectiveSsvTripped) st.status = 'tripped';
      else if (!st.pressurized || st.flowStd <= 0) st.status = 'isolated';
      else if (anyVenting || anyPurgingUnderPressure) st.status = 'caution';
      else st.status = 'optimal';
    }
  });

  edges.forEach((e) => {
    if (isSensingEdge(e)) {
      edgeFlow[e.id].color = '#D97706';
      edgeFlow[e.id].active = false;
      return;
    }

    const { u, v } = getEdgeEnds(e);
    const fromNode = nodeMap.get(u);
    const toNode = nodeMap.get(v);
    const fromSt = nodeState[u];
    const toSt = nodeState[v];
    const ef = edgeFlow[e.id];
    const pipeSize = Number(e.pipeSizeInch || e.nominalSize) || 4;

    const branchNode =
      toNode?.type === 'purging_point' || toNode?.type === 'offtake_point'
        ? toNode
        : fromNode?.type === 'purging_point' || fromNode?.type === 'offtake_point'
        ? fromNode
        : null;

    if (branchNode) {
      const bSt = nodeState[branchNode.id];
      ef.pressure = bSt?.pressureIn || 0;
      ef.active = Boolean(isActivelyFlowing && branchNode.isOpen && bSt?.pressurized);
      ef.velocityFps = calcVelocityFps(ef.flowStd, ef.pressure, pipeSize);
      if (branchNode.type === 'purging_point' && ef.active) {
        ef.color = '#D97706';
      } else if (branchNode.type === 'offtake_point' && ef.active) {
        ef.color = '#059669';
      } else {
        ef.color = '#94A3B8';
      }
      return;
    }

    const instNode =
      toNode?.type === 'pg' || toNode?.type === 'rv'
        ? toNode
        : fromNode?.type === 'pg' || fromNode?.type === 'rv'
        ? fromNode
        : null;

    if (instNode) {
      const iSt = nodeState[instNode.id];
      ef.pressure = iSt?.pressureIn || 0;
      ef.active = false;
      ef.velocityFps = 0;
      if (instNode.type === 'rv' && iSt?.venting) {
        ef.color = '#D97706';
      } else if (iSt?.pressurized) {
        const hostEdge = e.sourceTap?.edgeId ? edgeMap.get(e.sourceTap.edgeId) : null;
        const isInletInst = (hostEdge?.zone || e.zone || instNode.zone) === 'inlet';
        ef.color = isInletInst ? '#2563EB' : '#059669';
      } else {
        ef.color = '#94A3B8';
      }
      return;
    }

    const pressurized = Boolean(
      (fromSt?.pressurized && fromSt?.pressureOut > 0 && toSt?.pressurized) ||
        (toSt?.pressurized && toSt?.pressureOut > 0 && fromSt?.pressurized)
    );
    const segP = pressurized
      ? Math.min(
          fromSt?.pressureOut || Infinity,
          toSt?.pressureOut || Infinity
        )
      : 0;
    ef.pressure = Number.isFinite(segP) ? segP : 0;
    ef.active = isActivelyFlowing && ef.flowStd > 0;
    ef.velocityFps = calcVelocityFps(ef.flowStd, ef.pressure, pipeSize);

    const isInletSeg =
      fromSt?.zoneSolved === 'inlet' && toSt?.zoneSolved === 'inlet';

    if (!ef.active) {
      ef.color = '#94A3B8';
    } else if (isInletSeg) {
      ef.color = '#2563EB';
    } else if ((anyVenting || anyPurgingUnderPressure) && !e.runId) {
      ef.color = '#D97706';
    } else {
      ef.color = '#059669';
    }
  });

  const outletFlowSum = activeOutlets.reduce((s, o) => s + nodeState[o.id].flowStd, 0);
  const offtakeFlowSum = nodes
    .filter((n) => n.type === 'offtake_point')
    .reduce((s, o) => s + nodeState[o.id].flowStd, 0);
  const totalFlowStd = outletFlowSum + offtakeFlowSum;

  const regNode = nodes.find((n) => n.type === 'reg' || n.type === 'reg_ssv');
  const regState = regNode ? nodeState[regNode.id] : null;
  const outletPressure = regState && regState.pressurized
    ? regState.pressureOut
    : nodes.some((n) => n.type === 'drs') && !effectiveSsvTripped && !anyClosedInletValve
    ? inletPressure
    : 0;

  let systemStatus = 'normal';
  let systemBanner = 'Simulation Running — System Validated';

  if (simMode === 'paused') {
    systemStatus = 'isolated';
    systemBanner = 'Simulation Paused';
  } else if (effectiveSsvTripped) {
    systemStatus = 'critical';
    systemBanner = 'Overpressure Alert — SSV Tripped (Zero Flow)';
  } else if (anyPurgingUnderPressure) {
    systemStatus = 'caution';
    systemBanner = 'Caution — Purging Line Open Under Pressure';
  } else if (anyClosedInletValve) {
    systemStatus = 'isolated';
    systemBanner = 'Closed Valve (Zero Flow)';
  } else if (totalFlowStd === 0 && !anyPurgingUnderPressure) {
    systemStatus = 'isolated';
    systemBanner = 'Zero Active Flow — Check Valve States';
  } else if (anyVenting) {
    systemStatus = 'caution';
    systemBanner = 'Caution — Relief Valve Venting';
  }

  return {
    nodeState,
    edgeFlow,
    effectiveSsvTripped,
    anyVenting,
    anyPurgingUnderPressure,
    totalFlowStd,
    inletPressure,
    outletPressure,
    systemStatus,
    systemBanner,
  };
}

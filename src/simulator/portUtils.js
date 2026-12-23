/**
 * Port Geometry, Sensing Ports, Pipe-Tap Anchors, Orthogonal 90° Miro-Style Wire Routing,
 * Segment Handles & Magnetic Snap Utilities
 */

export const PORT_SPECS = {
  drs: [
    { id: 'right', x: 46, y: 0, dx: 1, dy: 0, kind: 'pipe' },
    { id: 'top', x: 0, y: -32, dx: 0, dy: -1, kind: 'pipe' },
    { id: 'bottom', x: 0, y: 32, dx: 0, dy: 1, kind: 'pipe' },
  ],
  outlet: [
    { id: 'left', x: -57, y: 0, dx: -1, dy: 0, kind: 'pipe' },
    { id: 'top', x: 0, y: -24, dx: 0, dy: -1, kind: 'pipe' },
    { id: 'bottom', x: 0, y: 24, dx: 0, dy: 1, kind: 'pipe' },
  ],
  ij: [
    { id: 'left', x: -16, y: 0, dx: -1, dy: 0, kind: 'pipe' },
    { id: 'right', x: 16, y: 0, dx: 1, dy: 0, kind: 'pipe' },
    { id: 'top', x: 0, y: -20, dx: 0, dy: -1, kind: 'pipe' },
    { id: 'bottom', x: 0, y: 20, dx: 0, dy: 1, kind: 'pipe' },
  ],
  pg: [{ id: 'bottom', x: 0, y: 20, dx: 0, dy: 1, kind: 'pipe' }],
  rv: [{ id: 'bottom', x: 0, y: 4, dx: 0, dy: 1, kind: 'pipe' }],
  bv: [
    { id: 'left', x: -20, y: 0, dx: -1, dy: 0, kind: 'pipe' },
    { id: 'right', x: 20, y: 0, dx: 1, dy: 0, kind: 'pipe' },
    { id: 'top', x: 0, y: -18, dx: 0, dy: -1, kind: 'pipe' },
    { id: 'bottom', x: 0, y: 16, dx: 0, dy: 1, kind: 'pipe' },
  ],
  fs: [
    { id: 'left', x: -22, y: 0, dx: -1, dy: 0, kind: 'pipe' },
    { id: 'right', x: 22, y: 0, dx: 1, dy: 0, kind: 'pipe' },
    { id: 'top', x: 0, y: -22, dx: 0, dy: -1, kind: 'pipe' },
    { id: 'bottom', x: 0, y: 24, dx: 0, dy: 1, kind: 'pipe' },
  ],
  dgf: [
    { id: 'left', x: -22, y: 0, dx: -1, dy: 0, kind: 'pipe' },
    { id: 'right', x: 22, y: 0, dx: 1, dy: 0, kind: 'pipe' },
    { id: 'top', x: 0, y: -34, dx: 0, dy: -1, kind: 'pipe' },
    { id: 'bottom', x: 0, y: 34, dx: 0, dy: 1, kind: 'pipe' },
  ],
  reducer: [
    { id: 'left', x: -18, y: 0, dx: -1, dy: 0, kind: 'pipe' },
    { id: 'right', x: 18, y: 0, dx: 1, dy: 0, kind: 'pipe' },
  ],
  expander: [
    { id: 'left', x: -18, y: 0, dx: -1, dy: 0, kind: 'pipe' },
    { id: 'right', x: 18, y: 0, dx: 1, dy: 0, kind: 'pipe' },
  ],
  // Dedicated Top & Bottom Sensing Ports on SSV & Pilot Regulator!
  ssv: [
    { id: 'left', x: -18, y: 0, dx: -1, dy: 0, kind: 'pipe' },
    { id: 'right', x: 18, y: 0, dx: 1, dy: 0, kind: 'pipe' },
    { id: 'sensingTop', x: 0, y: -44, dx: 0, dy: -1, kind: 'sensing' },
    { id: 'sensingBottom', x: 0, y: 16, dx: 0, dy: 1, kind: 'sensing' },
  ],
  reg: [
    { id: 'left', x: -22, y: 0, dx: -1, dy: 0, kind: 'pipe' },
    { id: 'right', x: 22, y: 0, dx: 1, dy: 0, kind: 'pipe' },
    { id: 'sensingTop', x: 0, y: -37, dx: 0, dy: -1, kind: 'sensing' },
    { id: 'sensingBottom', x: 0, y: 16, dx: 0, dy: 1, kind: 'sensing' },
  ],
  reg_ssv: [
    { id: 'left', x: -34, y: 0, dx: -1, dy: 0, kind: 'pipe' },
    { id: 'right', x: 34, y: 0, dx: 1, dy: 0, kind: 'pipe' },
    { id: 'sensingTop', x: 0, y: -42, dx: 0, dy: -1, kind: 'sensing' },
    { id: 'sensingBottom', x: 0, y: 16, dx: 0, dy: 1, kind: 'sensing' },
  ],
  tee: [
    { id: 'left', x: -16, y: 0, dx: -1, dy: 0, kind: 'pipe' },
    { id: 'right', x: 16, y: 0, dx: 1, dy: 0, kind: 'pipe' },
    { id: 'top', x: 0, y: -16, dx: 0, dy: -1, kind: 'pipe' },
    { id: 'bottom', x: 0, y: 16, dx: 0, dy: 1, kind: 'pipe' },
  ],
  tm: [
    { id: 'left', x: -26, y: 0, dx: -1, dy: 0, kind: 'pipe' },
    { id: 'right', x: 26, y: 0, dx: 1, dy: 0, kind: 'pipe' },
    { id: 'bottom', x: 0, y: 26, dx: 0, dy: 1, kind: 'pipe' },
  ],
  purging_point: [{ id: 'bottom', x: 0, y: 26, dx: 0, dy: 1, kind: 'pipe' }],
  offtake_point: [{ id: 'top', x: 0, y: -26, dx: 0, dy: -1, kind: 'pipe' }],
};

function rotateVec(x, y, deg) {
  if (!deg) return { x, y };
  const rad = (deg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return {
    x: x * c - y * s,
    y: x * s + y * c,
  };
}

/**
 * Returns all connection ports of a node in world SVG coordinates (accounting for node.rotation).
 */
export function getNodePortsWorld(node) {
  if (!node) return [];
  let base = PORT_SPECS[node.type] || [
    { id: 'left', x: -25, y: 0, dx: -1, dy: 0, kind: 'pipe' },
    { id: 'right', x: 25, y: 0, dx: 1, dy: 0, kind: 'pipe' },
  ];

  if (node.type === 'tm' && (Number(node.nominalSize) || 4) < 4) {
    base = [
      { id: 'left', x: -22, y: 0, dx: -1, dy: 0, kind: 'pipe' },
      { id: 'right', x: 22, y: 0, dx: 1, dy: 0, kind: 'pipe' },
      { id: 'bottom', x: 0, y: 22, dx: 0, dy: 1, kind: 'pipe' },
    ];
  }

  const rot = Number(node.rotation) || 0;
  return base.map((p) => {
    const pos = rotateVec(p.x, p.y, rot);
    const dir = rotateVec(p.dx, p.dy, rot);
    const ax = Math.abs(dir.x) >= Math.abs(dir.y) ? Math.sign(dir.x || 1) : 0;
    const ay = ax === 0 ? Math.sign(dir.y || 1) : 0;
    return {
      nodeId: node.id,
      id: p.id,
      kind: p.kind || 'pipe',
      x: node.x + pos.x,
      y: node.y + pos.y,
      dx: ax,
      dy: ay,
    };
  });
}

/**
 * Resolves a specific port on a node (falling back cleanly if legacy port name 'bottom' is used on SSV/reg).
 */
export function resolvePort(node, portId, otherNode) {
  const ports = getNodePortsWorld(node);
  if (ports.length === 0) {
    return { nodeId: node.id, id: 'center', kind: 'pipe', x: node.x, y: node.y, dx: 1, dy: 0 };
  }
  if (portId) {
    const exact = ports.find((p) => p.id === portId);
    if (exact) return exact;
    if (portId === 'bottom') {
      const sb = ports.find((p) => p.id === 'sensingBottom');
      if (sb) return sb;
    }
    if (portId === 'top') {
      const st = ports.find((p) => p.id === 'sensingTop');
      if (st) return st;
    }
  }
  if (!otherNode) return ports[0];

  let best = ports[0];
  let bestDist = Infinity;
  for (const p of ports) {
    const d = Math.hypot(p.x - otherNode.x, p.y - otherNode.y);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

/**
 * Finds the nearest compatible target port within `snapRadius` world units.
 * If `portKind` is specified ('sensing' | 'pipe'), prioritizes/filters matching port kinds.
 */
export function findNearestPort(
  worldPt,
  nodes,
  excludeNodeId,
  snapRadius = 24,
  portKind = null
) {
  let closest = null;
  let bestDist = snapRadius;

  for (const node of nodes) {
    if (node.id === excludeNodeId) continue;
    const ports = getNodePortsWorld(node);
    for (const p of ports) {
      if (portKind && p.kind !== portKind) continue;
      const d = Math.hypot(p.x - worldPt.x, p.y - worldPt.y);
      if (d <= bestDist) {
        bestDist = d;
        closest = p;
      }
    }
  }
  return closest;
}

/**
 * Computes a world point + outward normal at normalized distance `t ∈ [0, 1]` along a polyline.
 */
export function pointAtNormalizedT(points, t = 0.5) {
  if (!points || points.length === 0) return { x: 0, y: 0, dx: 0, dy: 1 };
  if (points.length === 1) return { x: points[0].x, y: points[0].y, dx: 0, dy: 1 };

  const clampedT = Math.min(1, Math.max(0, Number(t) || 0));
  const segLens = [];
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const len = Math.hypot(points[i + 1].x - points[i].x, points[i + 1].y - points[i].y);
    segLens.push(len);
    total += len;
  }
  if (total < 0.001) return { x: points[0].x, y: points[0].y, dx: 0, dy: 1 };

  let target = clampedT * total;
  for (let i = 0; i < segLens.length; i++) {
    const len = segLens[i];
    if (target <= len || i === segLens.length - 1) {
      const localT = len > 0.001 ? Math.min(1, Math.max(0, target / len)) : 0;
      const a = points[i];
      const b = points[i + 1];
      const isHoriz = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y);
      return {
        x: a.x + (b.x - a.x) * localT,
        y: a.y + (b.y - a.y) * localT,
        dx: isHoriz ? 0 : 1,
        dy: isHoriz ? 1 : 0,
      };
    }
    target -= len;
  }
  const last = points[points.length - 1];
  return { x: last.x, y: last.y, dx: 0, dy: 1 };
}

/**
 * Projects a world point onto a polyline and returns `{ x, y, t, dist }` for magnetic tap snapping or label dragging.
 */
export function projectPointOntoPolyline(worldPt, points) {
  if (!points || points.length < 2) return null;

  const segLens = [];
  let totalLen = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const len = Math.hypot(points[i + 1].x - points[i].x, points[i + 1].y - points[i].y);
    segLens.push(len);
    totalLen += len;
  }
  if (totalLen < 0.001) return null;

  let best = null;
  let accum = 0;

  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const segLen = segLens[i];
    if (segLen < 0.001) continue;

    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const apx = worldPt.x - a.x;
    const apy = worldPt.y - a.y;
    const localT = Math.min(1, Math.max(0, (apx * abx + apy * aby) / (segLen * segLen)));
    const px = a.x + abx * localT;
    const py = a.y + aby * localT;
    const dist = Math.hypot(worldPt.x - px, worldPt.y - py);

    if (!best || dist < best.dist) {
      const t = (accum + localT * segLen) / totalLen;
      const isHoriz = Math.abs(abx) >= Math.abs(aby);
      best = {
        x: px,
        y: py,
        t: Number(t.toFixed(4)),
        dist,
        dx: isHoriz ? 0 : 1,
        dy: isHoriz ? 1 : 0,
      };
    }
    accum += segLen;
  }
  return best;
}

/**
 * Removes collinear/duplicate consecutive points so orthogonal polylines stay crisp.
 */
function simplifyOrthogonal(pts) {
  const dedup = [];
  for (const p of pts) {
    const prev = dedup[dedup.length - 1];
    if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > 0.5) {
      dedup.push({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 });
    }
  }
  if (dedup.length <= 2) return dedup;

  const out = [dedup[0]];
  for (let i = 1; i < dedup.length - 1; i++) {
    const a = out[out.length - 1];
    const b = dedup[i];
    const c = dedup[i + 1];
    const sameX = Math.abs(a.x - b.x) < 0.8 && Math.abs(b.x - c.x) < 0.8;
    const sameY = Math.abs(a.y - b.y) < 0.8 && Math.abs(b.y - c.y) < 0.8;
    if (!sameX && !sameY) {
      out.push(b);
    }
  }
  out.push(dedup[dedup.length - 1]);
  return out;
}

/**
 * Computes clean 90° orthogonal polyline points from source port/tap to target port/point.
 */
export function computeOrthogonalPoints(src, dst, waypoints = [], forceOrthogonal = false) {
  if (Array.isArray(waypoints) && waypoints.length > 0) {
    return [
      { x: src.x, y: src.y },
      ...waypoints.map((w) => ({ x: w.x, y: w.y })),
      { x: dst.x, y: dst.y },
    ];
  }

  const dx = dst.x - src.x;
  const dy = dst.y - src.y;

  if (!forceOrthogonal && Math.abs(dy) < 4 && (src.dx !== 0 || dst.dx !== 0)) {
    return [
      { x: src.x, y: src.y },
      { x: dst.x, y: src.y },
      { x: dst.x, y: dst.y },
    ];
  }
  if (!forceOrthogonal && Math.abs(dx) < 4 && (src.dy !== 0 || dst.dy !== 0)) {
    return [
      { x: src.x, y: src.y },
      { x: src.x, y: dst.y },
      { x: dst.x, y: dst.y },
    ];
  }

  const stub = 18;
  const s1 = { x: src.x + (src.dx || 0) * stub, y: src.y + (src.dy || 0) * stub };
  const d1 = { x: dst.x + (dst.dx || 0) * stub, y: dst.y + (dst.dy || 0) * stub };

  // Sensing line going to Top or Bottom sensing port from a pipe tap: neat U/L route!
  if (dst.kind === 'sensing' && dst.dy !== 0) {
    const clearY = dst.dy < 0 ? Math.min(src.y, dst.y) - 24 : Math.max(src.y, dst.y) + 46;
    return simplifyOrthogonal([
      { x: src.x, y: src.y },
      { x: src.x, y: clearY },
      { x: dst.x, y: clearY },
      { x: dst.x, y: dst.y },
    ]);
  }

  if (src.dy !== 0 && dst.dx !== 0) {
    return simplifyOrthogonal([
      { x: src.x, y: src.y },
      { x: src.x, y: dst.y },
      { x: dst.x, y: dst.y },
    ]);
  }

  if (src.dx !== 0 && dst.dy !== 0) {
    return simplifyOrthogonal([
      { x: src.x, y: src.y },
      { x: dst.x, y: src.y },
      { x: dst.x, y: dst.y },
    ]);
  }

  if (src.dx !== 0 && dst.dx !== 0) {
    const movingForward =
      (src.dx > 0 && dst.x >= src.x + 8) || (src.dx < 0 && dst.x <= src.x - 8);
    if (movingForward) {
      const midX = (src.x + dst.x) / 2;
      return simplifyOrthogonal([
        { x: src.x, y: src.y },
        { x: midX, y: src.y },
        { x: midX, y: dst.y },
        { x: dst.x, y: dst.y },
      ]);
    }
    const midY = Math.abs(dy) > 36 ? (src.y + dst.y) / 2 : src.y - 44;
    return simplifyOrthogonal([
      { x: src.x, y: src.y },
      s1,
      { x: s1.x, y: midY },
      { x: d1.x, y: midY },
      d1,
      { x: dst.x, y: dst.y },
    ]);
  }

  const midY = (src.y + dst.y) / 2;
  return simplifyOrthogonal([
    { x: src.x, y: src.y },
    { x: src.x, y: midY },
    { x: dst.x, y: midY },
    { x: dst.x, y: dst.y },
  ]);
}

/**
 * Resolves the complete orthogonal polyline for ANY edge, including Pipe-Tap anchored sensing lines
 * and T-branched sensing lines (recursive with cycle guard).
 */
export function resolveEdgePolyline(edge, nodeMap, edgeMap, depth = 0) {
  if (!edge || depth > 4) return null;

  const toId = edge.targetNodeId || edge.to;
  const toNode = nodeMap.get(toId);
  if (!toNode) return null;

  let srcPort = null;

  // Check if this edge starts from a Pipe Tap Anchor ({ edgeId, t })
  if (edge.sourceTap?.edgeId) {
    const hostEdge = edgeMap.get(edge.sourceTap.edgeId);
    if (hostEdge) {
      const hostRes = resolveEdgePolyline(hostEdge, nodeMap, edgeMap, depth + 1);
      if (hostRes?.points?.length >= 2) {
        const tapPt = pointAtNormalizedT(hostRes.points, edge.sourceTap.t ?? 0.5);
        srcPort = {
          nodeId: null,
          edgeId: hostEdge.id,
          id: 'tap',
          kind: 'sensing',
          x: tapPt.x,
          y: tapPt.y,
          dx: tapPt.dx,
          dy: tapPt.dy,
        };
      }
    }
  }

  // Fallback to standard node port
  if (!srcPort) {
    const fromId = edge.sourceNodeId || edge.from;
    const fromNode = nodeMap.get(fromId);
    if (!fromNode) return null;
    srcPort = resolvePort(fromNode, edge.sourcePort, toNode);
  }

  const dstPort = resolvePort(toNode, edge.targetPort, srcPort);

  let points;
  if (
    edge.kind === 'instrument' &&
    toNode.tapX !== undefined &&
    toNode.tapY !== undefined &&
    (!edge.waypoints || edge.waypoints.length === 0)
  ) {
    points = [
      { x: toNode.tapX, y: toNode.tapY },
      { x: dstPort.x, y: dstPort.y },
    ];
  } else {
    points = computeOrthogonalPoints(
      srcPort,
      dstPort,
      edge.waypoints,
      Boolean(edge.orthogonal)
    );
  }

  return { srcPort, dstPort, points };
}

/**
 * Finds the nearest pipe or sensing line tap point within `maxDist` world units.
 */
export function findNearestPipeTap(worldPt, edges, nodeMap, edgeMap, maxDist = 18) {
  let best = null;
  for (const edge of edges) {
    if (edge.kind === 'instrument') continue;
    const res = resolveEdgePolyline(edge, nodeMap, edgeMap);
    if (!res?.points || res.points.length < 2) continue;
    const proj = projectPointOntoPolyline(worldPt, res.points);
    if (proj && proj.dist <= maxDist) {
      if (!best || proj.dist < best.dist) {
        best = {
          edgeId: edge.id,
          isSensingHost: edge.wireType === 'sensing' || edge.kind === 'sensing',
          ...proj,
        };
      }
    }
  }
  return best;
}

export function pointsToSvgPath(points) {
  if (!points || points.length === 0) return '';
  return points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
}

export function getWireSegmentHandles(points) {
  if (!points || points.length < 2) return [];
  const handles = [];

  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const dx = Math.abs(b.x - a.x);
    const dy = Math.abs(b.y - a.y);
    const len = Math.hypot(dx, dy);
    if (len < 22) continue;

    const isInterior = i > 0 && i < points.length - 2;
    const isOnlySeg = points.length === 2 || points.length === 3;
    if (!isInterior && !isOnlySeg) continue;

    const orientation = dx >= dy ? 'h' : 'v';
    handles.push({
      segIndex: i,
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      orientation,
    });
  }
  return handles;
}

export function shiftWireSegment(points, segIndex, worldPt, gridSnap = false) {
  if (!points || segIndex < 0 || segIndex >= points.length - 1) return [];
  const snapVal = (v) => (gridSnap ? Math.round(v / 10) * 10 : Math.round(v));

  const cloned = points.map((p) => ({ x: p.x, y: p.y }));
  const a = cloned[segIndex];
  const b = cloned[segIndex + 1];
  const isHoriz = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y);

  if (segIndex === 0 || segIndex === cloned.length - 2) {
    if (isHoriz) {
      const targetY = snapVal(worldPt.y);
      const midX1 = cloned[0].x + (cloned[cloned.length - 1].x - cloned[0].x) * 0.25;
      const midX2 = cloned[0].x + (cloned[cloned.length - 1].x - cloned[0].x) * 0.75;
      if (cloned.length === 2) {
        return [
          { x: Math.round(midX1), y: cloned[0].y },
          { x: Math.round(midX1), y: targetY },
          { x: Math.round(midX2), y: targetY },
          { x: Math.round(midX2), y: cloned[1].y },
        ];
      }
      if (segIndex === 0) {
        return [
          { x: cloned[0].x, y: targetY },
          { x: cloned[1].x, y: targetY },
        ];
      }
      return [
        { x: cloned[1].x, y: targetY },
        { x: cloned[2].x, y: targetY },
      ];
    } else {
      const targetX = snapVal(worldPt.x);
      if (cloned.length === 2) {
        const midY1 = cloned[0].y + (cloned[1].y - cloned[0].y) * 0.25;
        const midY2 = cloned[0].y + (cloned[1].y - cloned[0].y) * 0.75;
        return [
          { x: cloned[0].x, y: Math.round(midY1) },
          { x: targetX, y: Math.round(midY1) },
          { x: targetX, y: Math.round(midY2) },
          { x: cloned[1].x, y: Math.round(midY2) },
        ];
      }
      if (segIndex === 0) {
        return [
          { x: targetX, y: cloned[0].y },
          { x: targetX, y: cloned[1].y },
        ];
      }
      return [
        { x: targetX, y: cloned[1].y },
        { x: targetX, y: cloned[2].y },
      ];
    }
  }

  if (isHoriz) {
    const newY = snapVal(worldPt.y);
    cloned[segIndex].y = newY;
    cloned[segIndex + 1].y = newY;
  } else {
    const newX = snapVal(worldPt.x);
    cloned[segIndex].x = newX;
    cloned[segIndex + 1].x = newX;
  }

  return cloned.slice(1, -1);
}

export function insertWireBend(points, clickPt) {
  if (!points || points.length < 2) return [];
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const d = Math.hypot(clickPt.x - mx, clickPt.y - my);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  const a = points[bestIdx];
  const b = points[bestIdx + 1];
  const isHoriz = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y);

  const inserted = isHoriz
    ? [
        { x: Math.round(clickPt.x), y: a.y },
        { x: Math.round(clickPt.x), y: Math.round(a.y + 32) },
        { x: Math.round((clickPt.x + b.x) / 2), y: Math.round(a.y + 32) },
        { x: Math.round((clickPt.x + b.x) / 2), y: b.y },
      ]
    : [
        { x: a.x, y: Math.round(clickPt.y) },
        { x: Math.round(a.x + 32), y: Math.round(clickPt.y) },
        { x: Math.round(a.x + 32), y: Math.round((clickPt.y + b.y) / 2) },
        { x: b.x, y: Math.round((clickPt.y + b.y) / 2) },
      ];

  const next = [
    ...points.slice(0, bestIdx + 1),
    ...inserted,
    ...points.slice(bestIdx + 1),
  ];
  return next.slice(1, -1);
}

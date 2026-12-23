import React, { useRef, useState, useEffect, useMemo } from 'react';
import { useCmsStore } from '../../store/useCmsStore';
import PidNodeSvg from './PidNodeSvg';
import PidWireSvg from './PidWireSvg';
import FloatingToolbar from './FloatingToolbar';
import {
  findNearestPort,
  findNearestPipeTap,
  resolveEdgePolyline,
  projectPointOntoPolyline,
  computeOrthogonalPoints,
  pointsToSvgPath,
  shiftWireSegment,
  insertWireBend,
} from '../../simulator/portUtils';

function computeNodesBounds(nodes) {
  if (!nodes || nodes.length === 0) {
    return { minX: 0, minY: 0, maxX: 1120, maxY: 460 };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  nodes.forEach((n) => {
    const padL = n.type === 'outlet' ? 68 : n.type === 'drs' ? 56 : 44;
    const padR = n.type === 'outlet' ? 68 : n.type === 'drs' ? 56 : 44;
    const padT =
      n.type === 'tm'
        ? 64
        : n.type === 'ssv'
        ? 74
        : n.type === 'purging_point'
        ? 72
        : n.type === 'pg'
        ? 52
        : n.type === 'rv'
        ? 64
        : 46;
    const padB =
      n.type === 'tm'
        ? 56
        : n.type === 'dgf'
        ? 62
        : n.type === 'offtake_point'
        ? 68
        : n.type === 'reg'
        ? 88
        : 48;

    minX = Math.min(minX, n.x - padL);
    maxX = Math.max(maxX, n.x + padR);
    minY = Math.min(minY, n.y - padT);
    maxY = Math.max(maxY, n.y + padB);
  });

  return { minX, minY, maxX, maxY };
}

export default function SimulationCanvas({ physics }) {
  const theme = useCmsStore((s) => s.theme);
  const sim = useCmsStore((s) => s.sim);
  const syncPromptOpen = useCmsStore((s) => s.syncPromptOpen);
  const sensingDrawMode = useCmsStore((s) => s.sensingDrawMode);
  const sensingLineFactor = useCmsStore(
    (s) => s.calcResults?.regulatorSizing?.sensingLineFactor || 10
  );
  const highlightedNodeIds = useCmsStore((s) => s.highlightedNodeIds);
  const highlightedEdgeIds = useCmsStore((s) => s.highlightedEdgeIds);

  const setSensingDrawMode = useCmsStore((s) => s.setSensingDrawMode);
  const closeSyncPrompt = useCmsStore((s) => s.closeSyncPrompt);
  const applySyncUpdateValuesOnly = useCmsStore((s) => s.applySyncUpdateValuesOnly);
  const rebuildAutoLayout = useCmsStore((s) => s.rebuildAutoLayout);

  const selectNode = useCmsStore((s) => s.selectNode);
  const selectNodes = useCmsStore((s) => s.selectNodes);
  const selectEdge = useCmsStore((s) => s.selectEdge);
  const toggleValve = useCmsStore((s) => s.toggleValve);
  const moveNodes = useCmsStore((s) => s.moveNodes);
  const rotateNode = useCmsStore((s) => s.rotateNode);
  const setNodeRotation = useCmsStore((s) => s.setNodeRotation);
  const rotateSelectedNodes = useCmsStore((s) => s.rotateSelectedNodes);
  const deleteNodes = useCmsStore((s) => s.deleteNodes);
  const deleteEdge = useCmsStore((s) => s.deleteEdge);
  const duplicateSelection = useCmsStore((s) => s.duplicateSelection);
  const pasteFromSnapshot = useCmsStore((s) => s.pasteFromSnapshot);
  const addNodeFromPalette = useCmsStore((s) => s.addNodeFromPalette);
  const addWire = useCmsStore((s) => s.addWire);
  const updateEdge = useCmsStore((s) => s.updateEdge);
  const pushHistorySnapshot = useCmsStore((s) => s.pushHistorySnapshot);
  const undo = useCmsStore((s) => s.undo);
  const redo = useCmsStore((s) => s.redo);
  const setSimField = useCmsStore((s) => s.setSimField);
  const applyScenarioPreset = useCmsStore((s) => s.applyScenarioPreset);
  const dismissValidation = useCmsStore((s) => s.dismissValidation);

  const isDark = theme === 'dark';
  const simMode = sim.simMode || 'edit';

  const selectedIds = useMemo(() => {
    if (Array.isArray(sim.selectedNodeIds)) return sim.selectedNodeIds;
    return sim.selectedNodeId ? [sim.selectedNodeId] : [];
  }, [sim.selectedNodeIds, sim.selectedNodeId]);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const bomHighlightNodeSet = useMemo(
    () => new Set(highlightedNodeIds || []),
    [highlightedNodeIds]
  );
  const bomHighlightEdgeSet = useMemo(
    () => new Set(highlightedEdgeIds || []),
    [highlightedEdgeIds]
  );

  const errorNodeSet = useMemo(
    () => new Set(sim.validationResult?.errorNodeIds || []),
    [sim.validationResult]
  );
  const warningNodeSet = useMemo(
    () => new Set(sim.validationResult?.warningNodeIds || []),
    [sim.validationResult]
  );

  const nodeMap = useMemo(
    () => new Map(sim.nodes.map((n) => [n.id, n])),
    [sim.nodes]
  );
  const edgeMap = useMemo(
    () => new Map(sim.edges.map((e) => [e.id, e])),
    [sim.edges]
  );

  const containerRef = useRef(null);
  const svgRef = useRef(null);
  const [viewport, setViewport] = useState({ width: 1000, height: 640 });
  const [fitBounds, setFitBounds] = useState(() => computeNodesBounds(sim.nodes));

  const [toolMode, setToolMode] = useState('select'); // 'select' | 'pan'
  const [spacePressed, setSpacePressed] = useState(false);
  const [altPressed, setAltPressed] = useState(false);

  // In-memory Miro-style clipboard for Ctrl+C / Ctrl+V
  const clipboardRef = useRef({ nodes: [], edges: [], pasteCount: 0 });
  const wheelHandlerRef = useRef(null);

  // Active pointer interaction states
  const [interaction, setInteraction] = useState(null);
  // 'drag-nodes' | 'rotate-node' | 'pan' | 'marquee' | 'wire-drag' | 'segment-drag' | 'tap-drag' | 'label-drag' | null
  const [marqueeRect, setMarqueeRect] = useState(null);
  const [wirePreview, setWirePreview] = useState(null);
  const [alignGuides, setAlignGuides] = useState({ x: null, y: null });

  // Multi-point 10D Sensing Line Draw State
  const [sensingHoverTap, setSensingHoverTap] = useState(null); // { edgeId, t, x, y }
  const [sensingDraft, setSensingDraft] = useState(null); // { sourceTap, waypoints: [{x,y}], cursorPt, snappedPort }

  const dragOrigin = useRef({
    pointerId: null,
    clientX: 0,
    clientY: 0,
    worldX: 0,
    worldY: 0,
    panX: 0,
    panY: 0,
    initialNodePositions: {},
    initialEdgeWaypoints: {},
    rotateNodeId: null,
    rotateCenterX: 0,
    rotateCenterY: 0,
    startPointerAngle: 0,
    startNodeRotation: 0,
    wireSrcPort: null,
    segmentEdgeId: null,
    segmentIndex: 0,
    segmentPoints: [],
    tapEdgeId: null,
    tapHostEdgeId: null,
    labelEdgeId: null,
    labelPoints: [],
    historyPushed: false,
    moved: false,
  });

  useEffect(() => {
    setFitBounds(computeNodesBounds(sim.nodes));
  }, [sim.lastSyncedAt]);

  // Clear sensing draft when exiting sensing draw mode
  useEffect(() => {
    if (!sensingDrawMode) {
      setSensingDraft(null);
      setSensingHoverTap(null);
    }
  }, [sensingDrawMode]);

  // Keyboard shortcuts: S (Sensing Line Mode), R (rotate), Delete/Backspace, Ctrl+Z/Y, Ctrl+A, Ctrl+C/V/D, Alt, Space, Esc
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Alt') {
        setAltPressed(true);
      }

      const tag = document.activeElement?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      if (e.code === 'Space') {
        e.preventDefault();
        setSpacePressed(true);
        return;
      }

      if (e.key === 'Escape') {
        setToolMode('select');
        setSensingDrawMode(false);
        setSensingDraft(null);
        setSensingHoverTap(null);
        setWirePreview(null);
        setInteraction(null);
        selectNodes([]);
        selectEdge(null);
        return;
      }

      if (
        e.key.toLowerCase() === 's' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey
      ) {
        e.preventDefault();
        setSensingDrawMode(!sensingDrawMode);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        selectNodes(sim.nodes.map((n) => n.id));
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
        if (selectedIds.length > 0) {
          e.preventDefault();
          const idSet = new Set(selectedIds);
          const copiedNodes = sim.nodes
            .filter((n) => idSet.has(n.id))
            .map((n) => ({ ...n }));
          const copiedEdgeIdSet = new Set();
          const copiedEdges = [];
          sim.edges.forEach((edge) => {
            if (edge.sourceTap?.edgeId) return;
            const u = edge.sourceNodeId || edge.from;
            const v = edge.targetNodeId || edge.to;
            if (idSet.has(u) && idSet.has(v)) {
              copiedEdgeIdSet.add(edge.id);
              copiedEdges.push({
                ...edge,
                waypoints: Array.isArray(edge.waypoints)
                  ? edge.waypoints.map((w) => ({ ...w }))
                  : [],
              });
            }
          });
          sim.edges.forEach((edge) => {
            if (!edge.sourceTap?.edgeId) return;
            const v = edge.targetNodeId || edge.to;
            if (copiedEdgeIdSet.has(edge.sourceTap.edgeId) && idSet.has(v)) {
              copiedEdges.push({
                ...edge,
                sourceTap: { ...edge.sourceTap },
                waypoints: Array.isArray(edge.waypoints)
                  ? edge.waypoints.map((w) => ({ ...w }))
                  : [],
              });
            }
          });
          clipboardRef.current = {
            nodes: copiedNodes,
            edges: copiedEdges,
            pasteCount: 0,
          };
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
        if (clipboardRef.current.nodes.length > 0) {
          e.preventDefault();
          clipboardRef.current.pasteCount += 1;
          const step = 40 * clipboardRef.current.pasteCount;
          pasteFromSnapshot(
            clipboardRef.current.nodes,
            clipboardRef.current.edges,
            { x: step, y: step }
          );
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        if (selectedIds.length > 0) {
          e.preventDefault();
          duplicateSelection(selectedIds, { x: 40, y: 40 });
        }
        return;
      }

      if (
        e.key.toLowerCase() === 'r' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        selectedIds.length > 0
      ) {
        e.preventDefault();
        rotateSelectedNodes(90);
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (sim.selectedEdgeId) {
          e.preventDefault();
          deleteEdge(sim.selectedEdgeId);
        } else if (selectedIds.length > 0) {
          e.preventDefault();
          deleteNodes(selectedIds);
        }
      }
    };

    const onKeyUp = (e) => {
      if (e.code === 'Space') setSpacePressed(false);
      if (e.key === 'Alt') setAltPressed(false);
    };

    const onBlur = () => {
      setSpacePressed(false);
      setAltPressed(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [
    selectedIds,
    sim.nodes,
    sim.edges,
    sim.selectedEdgeId,
    sensingDrawMode,
    setSensingDrawMode,
    rotateSelectedNodes,
    deleteNodes,
    deleteEdge,
    duplicateSelection,
    pasteFromSnapshot,
    selectNodes,
    selectEdge,
    undo,
    redo,
  ]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewport({ width: rect.width, height: rect.height });
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const fitTransform = useMemo(() => {
    const bounds = fitBounds;
    const contentW = Math.max(200, bounds.maxX - bounds.minX);
    const contentH = Math.max(160, bounds.maxY - bounds.minY);

    const padX = 32;
    const topSafe = 72;
    const bottomSafe = 84;
    const availW = Math.max(200, viewport.width - padX * 2);
    const availH = Math.max(160, viewport.height - topSafe - bottomSafe);

    const baseScale = Math.min(availW / contentW, availH / contentH, 1.15);
    const effectiveScale = baseScale * sim.zoom;

    const contentCenterX = (bounds.minX + bounds.maxX) / 2;
    const contentCenterY = (bounds.minY + bounds.maxY) / 2;

    const canvasCenterX = viewport.width / 2;
    const canvasCenterY = topSafe + availH / 2;

    const tx = canvasCenterX - contentCenterX * effectiveScale + sim.pan.x;
    const ty = canvasCenterY - contentCenterY * effectiveScale + sim.pan.y;

    return {
      tx,
      ty,
      scale: effectiveScale,
      baseScale,
      contentCenterX,
      contentCenterY,
      canvasCenterX,
      canvasCenterY,
    };
  }, [fitBounds, sim.zoom, sim.pan.x, sim.pan.y, viewport.width, viewport.height]);

  const handleFitToScreen = () => {
    setFitBounds(computeNodesBounds(sim.nodes));
    setSimField({ zoom: 1, pan: { x: 0, y: 0 } });
  };

  const clientToWorld = (clientX, clientY) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: (sx - fitTransform.tx) / fitTransform.scale,
      y: (sy - fitTransform.ty) / fitTransform.scale,
    };
  };

  const capturePointer = (pointerId) => {
    try {
      svgRef.current?.setPointerCapture?.(pointerId);
    } catch {
      // ignore
    }
  };

  const releasePointer = (pointerId) => {
    try {
      if (pointerId != null) svgRef.current?.releasePointerCapture?.(pointerId);
    } catch {
      // ignore
    }
  };

  // Non-passive cursor-anchored smooth wheel zoom (0.4x to 2.5x) — completely blocks page scroll & browser pinch-zoom
  wheelHandlerRef.current = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    const wx = (sx - fitTransform.tx) / fitTransform.scale;
    const wy = (sy - fitTransform.ty) / fitTransform.scale;

    const zoomFactor = e.deltaY < 0 ? 1.1 : 0.91;
    const nextZoom = Math.min(2.5, Math.max(0.4, Number((sim.zoom * zoomFactor).toFixed(3))));
    const nextScale = fitTransform.baseScale * nextZoom;

    const nextPanX =
      sx - fitTransform.canvasCenterX - (wx - fitTransform.contentCenterX) * nextScale;
    const nextPanY =
      sy - fitTransform.canvasCenterY - (wy - fitTransform.contentCenterY) * nextScale;

    setSimField({
      zoom: nextZoom,
      pan: { x: Math.round(nextPanX), y: Math.round(nextPanY) },
    });
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onNativeWheel = (e) => wheelHandlerRef.current?.(e);
    el.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => el.removeEventListener('wheel', onNativeWheel);
  }, []);

  const handleZoomButton = (delta) => {
    const nextZoom = Math.min(2.5, Math.max(0.4, Number((sim.zoom + delta).toFixed(2))));
    setSimField({ zoom: nextZoom });
  };

  // Start dragging a new magnetic wire from any component port (or finish a sensing draft!)
  const handlePortPointerDown = (e, node, port) => {
    e.stopPropagation();

    // If currently drawing a multi-point sensing line and user clicks a target sensing port -> COMPLETE IT!
    if (sensingDrawMode && sensingDraft) {
      addWire({
        sourceTap: sensingDraft.sourceTap
          ? { edgeId: sensingDraft.sourceTap.edgeId, t: sensingDraft.sourceTap.t }
          : null,
        sourceNodeId: sensingDraft.sourceNodeId || null,
        sourcePort: sensingDraft.sourcePort || 'tap',
        targetNodeId: node.id,
        targetPort: port.id,
        wireType: 'sensing',
        waypoints: sensingDraft.waypoints,
        showLabel: true,
      });
      setSensingDraft(null);
      return;
    }

    const worldPort = {
      nodeId: node.id,
      id: port.id,
      kind: port.kind || 'pipe',
      x: port.x,
      y: port.y,
      dx: port.dx,
      dy: port.dy,
    };

    // Dragging directly from an amber sensing port creates a sensing line!
    dragOrigin.current = {
      ...dragOrigin.current,
      pointerId: e.pointerId,
      clientX: e.clientX,
      clientY: e.clientY,
      wireSrcPort: worldPort,
      moved: false,
    };
    setWirePreview({
      srcPort: worldPort,
      cursorPt: { x: worldPort.x, y: worldPort.y },
      snappedPort: null,
      snappedTap: null,
      isSensing: worldPort.kind === 'sensing' || sensingDrawMode,
    });
    setInteraction('wire-drag');
    capturePointer(e.pointerId);
  };

  const handleSegmentPointerDown = (e, edge, handle, points) => {
    e.stopPropagation();
    dragOrigin.current = {
      ...dragOrigin.current,
      pointerId: e.pointerId,
      clientX: e.clientX,
      clientY: e.clientY,
      segmentEdgeId: edge.id,
      segmentIndex: handle.segIndex,
      segmentPoints: points.map((p) => ({ x: p.x, y: p.y })),
      historyPushed: false,
      moved: false,
    };
    setInteraction('segment-drag');
    capturePointer(e.pointerId);
  };

  const handleTapPointerDown = (e, edge) => {
    e.stopPropagation();
    if (!edge.sourceTap?.edgeId) return;
    dragOrigin.current = {
      ...dragOrigin.current,
      pointerId: e.pointerId,
      clientX: e.clientX,
      clientY: e.clientY,
      tapEdgeId: edge.id,
      tapHostEdgeId: edge.sourceTap.edgeId,
      historyPushed: false,
      moved: false,
    };
    setInteraction('tap-drag');
    capturePointer(e.pointerId);
  };

  const handleLabelPointerDown = (e, edge, points) => {
    e.stopPropagation();
    dragOrigin.current = {
      ...dragOrigin.current,
      pointerId: e.pointerId,
      clientX: e.clientX,
      clientY: e.clientY,
      labelEdgeId: edge.id,
      labelPoints: points.map((p) => ({ x: p.x, y: p.y })),
      moved: false,
    };
    setInteraction('label-drag');
    capturePointer(e.pointerId);
  };

  const handleDoubleClickWire = (e, edge, points) => {
    const pt = clientToWorld(e.clientX, e.clientY);
    pushHistorySnapshot();
    const nextWaypoints = insertWireBend(points, pt);
    updateEdge(edge.id, { waypoints: nextWaypoints });
  };

  const handleRotatePointerDown = (e, node) => {
    e.stopPropagation();
    const pt = clientToWorld(e.clientX, e.clientY);
    const startAngle = (Math.atan2(pt.y - node.y, pt.x - node.x) * 180) / Math.PI;

    dragOrigin.current = {
      ...dragOrigin.current,
      pointerId: e.pointerId,
      clientX: e.clientX,
      clientY: e.clientY,
      rotateNodeId: node.id,
      rotateCenterX: node.x,
      rotateCenterY: node.y,
      startPointerAngle: startAngle,
      startNodeRotation: Number(node.rotation) || 0,
      historyPushed: false,
      moved: false,
    };
    setInteraction('rotate-node');
    capturePointer(e.pointerId);
  };

  const handleNodePointerDown = (e, node) => {
    e.stopPropagation();

    // In Sensing Draw Mode, clicking an SSV, Regulator, or combined Reg+SSV snaps to its closest sensing port!
    if (
      sensingDrawMode &&
      sensingDraft &&
      (node.type === 'ssv' || node.type === 'reg' || node.type === 'reg_ssv')
    ) {
      const pt = clientToWorld(e.clientX, e.clientY);
      const nearestSensing = findNearestPort(pt, [node], null, 120, 'sensing');
      if (nearestSensing) {
        addWire({
          sourceTap: sensingDraft.sourceTap
            ? { edgeId: sensingDraft.sourceTap.edgeId, t: sensingDraft.sourceTap.t }
            : null,
          targetNodeId: node.id,
          targetPort: nearestSensing.id,
          wireType: 'sensing',
          waypoints: sensingDraft.waypoints,
          showLabel: true,
        });
        setSensingDraft(null);
        return;
      }
    }

    if (toolMode === 'pan' || spacePressed || e.button === 1) {
      setInteraction('pan');
      dragOrigin.current = {
        ...dragOrigin.current,
        pointerId: e.pointerId,
        clientX: e.clientX,
        clientY: e.clientY,
        panX: sim.pan.x,
        panY: sim.pan.y,
        moved: false,
      };
      capturePointer(e.pointerId);
      return;
    }

    const pt = clientToWorld(e.clientX, e.clientY);

    // Miro-Style Alt + Drag: clone selected group (or clicked node) and smoothly drag the clones!
    if (e.altKey) {
      const sourceIds = selectedSet.has(node.id) ? selectedIds : [node.id];
      const { clonedNodes, clonedEdges } = duplicateSelection(
        sourceIds,
        { x: 0, y: 0 },
        { pushHistory: true }
      );
      if (clonedNodes.length > 0) {
        const initialPositions = {};
        clonedNodes.forEach((cn) => {
          initialPositions[cn.id] = { x: cn.x, y: cn.y };
        });
        const initialWaypoints = {};
        clonedEdges.forEach((ce) => {
          if (Array.isArray(ce.waypoints) && ce.waypoints.length > 0) {
            initialWaypoints[ce.id] = ce.waypoints.map((w) => ({ ...w }));
          }
        });
        dragOrigin.current = {
          ...dragOrigin.current,
          pointerId: e.pointerId,
          clientX: e.clientX,
          clientY: e.clientY,
          worldX: pt.x,
          worldY: pt.y,
          initialNodePositions: initialPositions,
          initialEdgeWaypoints: initialWaypoints,
          historyPushed: true, // Entire Alt+Drag clone + drop is 1 single Undo step!
          moved: true,
        };
        setInteraction('drag-nodes');
        capturePointer(e.pointerId);
        return;
      }
    }

    const additive = e.shiftKey || e.ctrlKey || e.metaKey;
    let activeIds;

    if (additive) {
      selectNode(node.id, true);
      activeIds = selectedSet.has(node.id)
        ? selectedIds.filter((id) => id !== node.id)
        : [...selectedIds, node.id];
    } else if (selectedSet.has(node.id) && selectedIds.length > 1) {
      activeIds = selectedIds;
    } else {
      selectNode(node.id, false);
      activeIds = [node.id];
    }

    const activeIdSet = new Set(activeIds);
    const initialPositions = {};
    activeIds.forEach((id) => {
      const n = nodeMap.get(id);
      if (n) initialPositions[id] = { x: n.x, y: n.y };
    });

    // Capture custom waypoints on internal wires connecting two selected nodes so group drags shift them together!
    const initialWaypoints = {};
    if (activeIds.length > 1) {
      sim.edges.forEach((edge) => {
        if (!Array.isArray(edge.waypoints) || edge.waypoints.length === 0) return;
        const u = edge.sourceNodeId || edge.from;
        const v = edge.targetNodeId || edge.to;
        if (activeIdSet.has(u) && activeIdSet.has(v)) {
          initialWaypoints[edge.id] = edge.waypoints.map((w) => ({ ...w }));
        }
      });
    }

    dragOrigin.current = {
      ...dragOrigin.current,
      pointerId: e.pointerId,
      clientX: e.clientX,
      clientY: e.clientY,
      worldX: pt.x,
      worldY: pt.y,
      initialNodePositions: initialPositions,
      initialEdgeWaypoints: initialWaypoints,
      historyPushed: false,
      moved: false,
    };
    setInteraction('drag-nodes');
    capturePointer(e.pointerId);
  };

  // Click handler for Sensing Line Multi-Point Drawing Mode
  const handleSensingCanvasClick = (pt) => {
    // 1. Not started yet -> check if clicking a pipe/sensing tap!
    if (!sensingDraft) {
      const tap = findNearestPipeTap(pt, sim.edges, nodeMap, edgeMap, 22);
      if (tap) {
        setSensingDraft({
          sourceTap: { edgeId: tap.edgeId, t: tap.t, x: tap.x, y: tap.y },
          waypoints: [],
          cursorPt: { x: tap.x, y: tap.y },
          snappedPort: null,
        });
        setSensingHoverTap(null);
      }
      return;
    }

    // 2. Already drawing -> check if clicking a snapped target sensing port to finish!
    const snapPort = findNearestPort(pt, sim.nodes, null, 26, 'sensing');
    if (snapPort) {
      addWire({
        sourceTap: {
          edgeId: sensingDraft.sourceTap.edgeId,
          t: sensingDraft.sourceTap.t,
        },
        targetNodeId: snapPort.nodeId,
        targetPort: snapPort.id,
        wireType: 'sensing',
        waypoints: sensingDraft.waypoints,
        showLabel: true,
      });
      setSensingDraft(null);
      return;
    }

    // 3. Otherwise drop a 20px-grid-snapped 90° orthogonal bend waypoint!
    const snapCoord = (v) => (sim.gridSnap ? Math.round(v / 20) * 20 : Math.round(v));
    const prevPt =
      sensingDraft.waypoints.length > 0
        ? sensingDraft.waypoints[sensingDraft.waypoints.length - 1]
        : sensingDraft.sourceTap;

    const rawX = snapCoord(pt.x);
    const rawY = snapCoord(pt.y);
    // Keep strictly 90° orthogonal relative to previous point
    const dx = Math.abs(rawX - prevPt.x);
    const dy = Math.abs(rawY - prevPt.y);
    const nextWp =
      dx >= dy ? { x: rawX, y: Math.round(prevPt.y) } : { x: Math.round(prevPt.x), y: rawY };

    setSensingDraft({
      ...sensingDraft,
      waypoints: [...sensingDraft.waypoints, nextWp],
    });
  };

  const handleCanvasPointerDown = (e) => {
    const pt = clientToWorld(e.clientX, e.clientY);

    if (sensingDrawMode && e.button === 0 && !spacePressed) {
      handleSensingCanvasClick(pt);
      return;
    }

    const isBg = e.target === svgRef.current || e.target.dataset.canvasBg === 'true';
    if (!isBg) return;

    if (toolMode === 'pan' || spacePressed || e.button === 1) {
      setInteraction('pan');
      dragOrigin.current = {
        ...dragOrigin.current,
        pointerId: e.pointerId,
        clientX: e.clientX,
        clientY: e.clientY,
        panX: sim.pan.x,
        panY: sim.pan.y,
        moved: false,
      };
      capturePointer(e.pointerId);
      return;
    }

    dragOrigin.current = {
      ...dragOrigin.current,
      pointerId: e.pointerId,
      clientX: e.clientX,
      clientY: e.clientY,
      worldX: pt.x,
      worldY: pt.y,
      moved: false,
    };
    selectEdge(null);
    if (!e.shiftKey && !e.ctrlKey && !e.metaKey) {
      selectNodes([]);
    }
    setMarqueeRect({ x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y });
    setInteraction('marquee');
    capturePointer(e.pointerId);
  };

  const handlePointerMove = (e) => {
    const pt = clientToWorld(e.clientX, e.clientY);

    // Hover feedback in 10D Sensing Draw Mode
    if (sensingDrawMode && !interaction) {
      if (!sensingDraft) {
        const tap = findNearestPipeTap(pt, sim.edges, nodeMap, edgeMap, 20);
        setSensingHoverTap(tap);
      } else {
        const snappedPort = findNearestPort(pt, sim.nodes, null, 26, 'sensing');
        setSensingDraft((prev) =>
          prev ? { ...prev, cursorPt: pt, snappedPort } : null
        );
      }
      return;
    }

    if (!interaction) return;

    const screenDist = Math.hypot(
      e.clientX - dragOrigin.current.clientX,
      e.clientY - dragOrigin.current.clientY
    );
    if (screenDist > 3) {
      dragOrigin.current.moved = true;
    }

    if (interaction === 'drag-nodes') {
      if (!dragOrigin.current.moved) return;
      if (!dragOrigin.current.historyPushed) {
        pushHistorySnapshot();
        dragOrigin.current.historyPushed = true;
      }

      let dx = pt.x - dragOrigin.current.worldX;
      let dy = pt.y - dragOrigin.current.worldY;

      const entries = Object.entries(dragOrigin.current.initialNodePositions);
      const draggedIds = new Set(entries.map(([id]) => id));
      let guideX = null;
      let guideY = null;

      if (entries.length === 1) {
        const [, start] = entries[0];
        let targetX = start.x + dx;
        let targetY = start.y + dy;

        if (sim.gridSnap) {
          targetX = Math.round(targetX / 20) * 20;
          targetY = Math.round(targetY / 20) * 20;
        }

        for (const other of sim.nodes) {
          if (draggedIds.has(other.id)) continue;
          if (guideX === null && Math.abs(targetX - other.x) <= 8) {
            targetX = other.x;
            guideX = other.x;
          }
          if (guideY === null && Math.abs(targetY - other.y) <= 8) {
            targetY = other.y;
            guideY = other.y;
          }
        }

        dx = targetX - start.x;
        dy = targetY - start.y;
      } else if (sim.gridSnap) {
        dx = Math.round(dx / 20) * 20;
        dy = Math.round(dy / 20) * 20;
      }

      setAlignGuides({ x: guideX, y: guideY });

      const nextPositions = {};
      entries.forEach(([id, start]) => {
        nextPositions[id] = { x: start.x + dx, y: start.y + dy };
      });
      const wpEntries = Object.entries(dragOrigin.current.initialEdgeWaypoints || {});
      let nextWaypoints = null;
      if (wpEntries.length > 0) {
        nextWaypoints = {};
        wpEntries.forEach(([edgeId, wps]) => {
          nextWaypoints[edgeId] = wps.map((w) => ({
            x: Math.round(w.x + dx),
            y: Math.round(w.y + dy),
          }));
        });
      }
      moveNodes(nextPositions, nextWaypoints);
    } else if (interaction === 'wire-drag') {
      const srcPort = dragOrigin.current.wireSrcPort;
      const isSensingDrag = srcPort?.kind === 'sensing' || sensingDrawMode;
      const snappedPort = findNearestPort(
        pt,
        sim.nodes,
        srcPort?.nodeId,
        24,
        isSensingDrag ? null : 'pipe'
      );
      // If dragging FROM an SSV/Reg sensing port, allow snapping onto ANY pipe as a tap!
      const snappedTap =
        isSensingDrag && !snappedPort
          ? findNearestPipeTap(pt, sim.edges, nodeMap, edgeMap, 20)
          : null;

      setWirePreview({
        srcPort,
        cursorPt: pt,
        snappedPort,
        snappedTap,
        isSensing: isSensingDrag,
      });
    } else if (interaction === 'segment-drag') {
      if (!dragOrigin.current.moved) return;
      if (!dragOrigin.current.historyPushed) {
        pushHistorySnapshot();
        dragOrigin.current.historyPushed = true;
      }
      const nextWaypoints = shiftWireSegment(
        dragOrigin.current.segmentPoints,
        dragOrigin.current.segmentIndex,
        pt,
        sim.gridSnap
      );
      updateEdge(dragOrigin.current.segmentEdgeId, { waypoints: nextWaypoints });
    } else if (interaction === 'tap-drag') {
      if (!dragOrigin.current.moved) return;
      if (!dragOrigin.current.historyPushed) {
        pushHistorySnapshot();
        dragOrigin.current.historyPushed = true;
      }
      const hostEdge = edgeMap.get(dragOrigin.current.tapHostEdgeId);
      const hostRes = hostEdge ? resolveEdgePolyline(hostEdge, nodeMap, edgeMap) : null;
      if (hostRes?.points?.length >= 2) {
        const proj = projectPointOntoPolyline(pt, hostRes.points);
        if (proj) {
          const clampedT = Math.min(0.95, Math.max(0.05, proj.t));
          updateEdge(dragOrigin.current.tapEdgeId, {
            sourceTap: { edgeId: hostEdge.id, t: clampedT },
          });
        }
      }
    } else if (interaction === 'label-drag') {
      const proj = projectPointOntoPolyline(pt, dragOrigin.current.labelPoints);
      if (proj) {
        updateEdge(dragOrigin.current.labelEdgeId, {
          labelT: Math.min(0.92, Math.max(0.08, proj.t)),
        });
      }
    } else if (interaction === 'rotate-node') {
      if (!dragOrigin.current.moved) return;
      if (!dragOrigin.current.historyPushed) {
        pushHistorySnapshot();
        dragOrigin.current.historyPushed = true;
      }
      const currAngle =
        (Math.atan2(
          pt.y - dragOrigin.current.rotateCenterY,
          pt.x - dragOrigin.current.rotateCenterX
        ) *
          180) /
        Math.PI;
      const delta = currAngle - dragOrigin.current.startPointerAngle;
      const rawAngle = dragOrigin.current.startNodeRotation + delta;
      const snap = e.shiftKey ? 90 : 15;
      const snapped = Math.round(rawAngle / snap) * snap;
      setNodeRotation(dragOrigin.current.rotateNodeId, snapped);
    } else if (interaction === 'pan') {
      const dx = e.clientX - dragOrigin.current.clientX;
      const dy = e.clientY - dragOrigin.current.clientY;
      setSimField({
        pan: {
          x: Math.round(dragOrigin.current.panX + dx),
          y: Math.round(dragOrigin.current.panY + dy),
        },
      });
    } else if (interaction === 'marquee') {
      const nextRect = {
        x1: dragOrigin.current.worldX,
        y1: dragOrigin.current.worldY,
        x2: pt.x,
        y2: pt.y,
      };
      setMarqueeRect(nextRect);

      const minX = Math.min(nextRect.x1, nextRect.x2);
      const maxX = Math.max(nextRect.x1, nextRect.x2);
      const minY = Math.min(nextRect.y1, nextRect.y2);
      const maxY = Math.max(nextRect.y1, nextRect.y2);

      const hitIds = sim.nodes
        .filter((n) => n.x >= minX && n.x <= maxX && n.y >= minY && n.y <= maxY)
        .map((n) => n.id);
      selectNodes(hitIds);
    }
  };

  const handlePointerUp = () => {
    if (
      interaction === 'rotate-node' &&
      !dragOrigin.current.moved &&
      dragOrigin.current.rotateNodeId
    ) {
      rotateNode(dragOrigin.current.rotateNodeId, 90);
    }

    if (interaction === 'wire-drag' && wirePreview?.srcPort) {
      if (wirePreview.snappedTap && wirePreview.isSensing) {
        // User dragged FROM an SSV/Reg sensing port directly onto a pipe!
        addWire({
          sourceTap: {
            edgeId: wirePreview.snappedTap.edgeId,
            t: wirePreview.snappedTap.t,
          },
          targetNodeId: wirePreview.srcPort.nodeId,
          targetPort: wirePreview.srcPort.id,
          wireType: 'sensing',
          showLabel: true,
        });
      } else if (wirePreview.snappedPort) {
        const isSensing =
          wirePreview.isSensing || wirePreview.snappedPort.kind === 'sensing';
        addWire({
          sourceNodeId: wirePreview.srcPort.nodeId,
          sourcePort: wirePreview.srcPort.id,
          targetNodeId: wirePreview.snappedPort.nodeId,
          targetPort: wirePreview.snappedPort.id,
          wireType: isSensing ? 'sensing' : 'pipe',
          showLabel: isSensing,
        });
      }
    }

    releasePointer(dragOrigin.current.pointerId);
    dragOrigin.current.pointerId = null;
    setInteraction(null);
    setMarqueeRect(null);
    setWirePreview(null);
    setAlignGuides({ x: null, y: null });
  };

  const handleNodeClick = (e, node) => {
    e.stopPropagation();
    if (sensingDrawMode || dragOrigin.current.moved) return;
    if (!e.shiftKey && !e.ctrlKey && !e.metaKey) {
      selectNode(node.id, false);
    }
  };

  const handleNodeDoubleClick = (e, node) => {
    e.stopPropagation();
    if (
      node.type === 'bv' ||
      node.type === 'purging_point' ||
      node.type === 'offtake_point'
    ) {
      toggleValve(node.id);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    const raw = e.dataTransfer.getData('application/cms-node');
    if (!raw) return;
    try {
      const item = JSON.parse(raw);
      const pt = clientToWorld(e.clientX, e.clientY);
      const x = sim.gridSnap ? Math.round(pt.x / 20) * 20 : pt.x;
      const y = sim.gridSnap ? Math.round(pt.y / 20) * 20 : pt.y;
      addNodeFromPalette(item, x, y);
    } catch {
      // ignore
    }
  };

  const statusDotClass =
    physics.systemStatus === 'edit'
      ? 'bg-primary'
      : physics.systemStatus === 'critical'
      ? 'bg-process-critical'
      : physics.systemStatus === 'caution'
      ? 'bg-process-caution'
      : physics.systemStatus === 'isolated'
      ? 'bg-process-closed'
      : 'bg-process-regulated';

  const isPanCursor = toolMode === 'pan' || spacePressed || interaction === 'pan';
  const isWiringActive = interaction === 'wire-drag';
  const snappedPortKey = wirePreview?.snappedPort
    ? `${wirePreview.snappedPort.nodeId}:${wirePreview.snappedPort.id}`
    : sensingDraft?.snappedPort
    ? `${sensingDraft.snappedPort.nodeId}:${sensingDraft.snappedPort.id}`
    : null;

  // Live orthogonal preview while dragging from a port
  const previewPathD = useMemo(() => {
    if (!wirePreview?.srcPort) return '';
    const dst = wirePreview.snappedPort
      ? wirePreview.snappedPort
      : wirePreview.snappedTap
      ? { x: wirePreview.snappedTap.x, y: wirePreview.snappedTap.y, dx: 0, dy: 0 }
      : { x: wirePreview.cursorPt.x, y: wirePreview.cursorPt.y, dx: 0, dy: 0 };
    const pts = computeOrthogonalPoints(wirePreview.srcPort, dst, [], false);
    return pointsToSvgPath(pts);
  }, [wirePreview]);

  // Live orthogonal preview while clicking multi-point 10D Sensing Line waypoints
  const sensingDraftPathD = useMemo(() => {
    if (!sensingDraft?.sourceTap) return '';
    const endPt = sensingDraft.snappedPort
      ? { x: sensingDraft.snappedPort.x, y: sensingDraft.snappedPort.y }
      : sensingDraft.cursorPt;
    const basePts = [
      { x: sensingDraft.sourceTap.x, y: sensingDraft.sourceTap.y },
      ...sensingDraft.waypoints,
    ];
    const last = basePts[basePts.length - 1];
    const tail =
      Math.abs(endPt.x - last.x) >= Math.abs(endPt.y - last.y)
        ? [{ x: endPt.x, y: last.y }, endPt]
        : [{ x: last.x, y: endPt.y }, endPt];
    return pointsToSvgPath([...basePts, ...tail]);
  }, [sensingDraft]);

  const validation = sim.validationResult;
  const hasValidationBanner =
    validation && (validation.errors.length > 0 || validation.warnings.length > 0);

  return (
    <main
      ref={containerRef}
      className="flex-1 min-w-0 h-full dot-grid-canvas relative overflow-hidden overscroll-none touch-none select-none flex flex-col justify-between"
      onDragOver={(e) => {
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = 'copy';
      }}
      onDrop={handleDrop}
    >
      {/* Full-bleed Interactive P&ID SVG Canvas with Pointer Capture & Non-Passive Wheel Zoom */}
      <svg
        ref={svgRef}
        id="pid-svg"
        width={viewport.width}
        height={viewport.height}
        viewBox={`0 0 ${viewport.width} ${viewport.height}`}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`absolute inset-0 w-full h-full select-none ${
          isDark ? 'canvas-cursor-dark' : 'canvas-cursor-light'
        } ${isPanCursor ? 'canvas-cursor-panning' : ''} ${
          isWiringActive || sensingDrawMode ? 'canvas-cursor-wire' : ''
        } ${altPressed && !isPanCursor && !isWiringActive && !sensingDrawMode ? 'canvas-cursor-copy' : ''}`}
        aria-label="Interactive P&ID Schematic"
      >
        <rect
          data-canvas-bg="true"
          x="0"
          y="0"
          width={viewport.width}
          height={viewport.height}
          fill="transparent"
        />

        <g
          id="pid-world-layer"
          transform={`translate(${fitTransform.tx.toFixed(2)}, ${fitTransform.ty.toFixed(
            2
          )}) scale(${fitTransform.scale.toFixed(4)})`}
        >
          {/* Alignment Guide Lines */}
          {alignGuides.x !== null && (
            <line
              x1={alignGuides.x}
              y1={-2000}
              x2={alignGuides.x}
              y2={3000}
              stroke="#06B6D4"
              strokeWidth="1.25"
              strokeDasharray="4 4"
              pointerEvents="none"
            />
          )}
          {alignGuides.y !== null && (
            <line
              x1={-2000}
              y1={alignGuides.y}
              x2={4000}
              y2={alignGuides.y}
              stroke="#06B6D4"
              strokeWidth="1.25"
              strokeDasharray="4 4"
              pointerEvents="none"
            />
          )}

          {/* Individual Miro-Style Pipes & Flexible 10D Sensing Lines */}
          {sim.edges.map((edge) => (
            <PidWireSvg
              key={edge.id}
              edge={edge}
              nodeMap={nodeMap}
              edgeMap={edgeMap}
              edgeFlow={physics.edgeFlow[edge.id]}
              simMode={simMode}
              ssvTripped={physics.effectiveSsvTripped}
              selected={sim.selectedEdgeId === edge.id}
              bomHighlighted={bomHighlightEdgeSet.has(edge.id)}
              isDark={isDark}
              onSelect={(id) => {
                if (sensingDrawMode) return;
                selectEdge(id);
              }}
              onSegmentPointerDown={handleSegmentPointerDown}
              onTapPointerDown={handleTapPointerDown}
              onLabelPointerDown={handleLabelPointerDown}
              onDoubleClickWire={handleDoubleClickWire}
            />
          ))}

          {/* Magnetic Amber Tap Snap Indicator while hovering pipes in Sensing Draw Mode */}
          {(sensingHoverTap || wirePreview?.snappedTap) && (
            <g
              transform={`translate(${(sensingHoverTap || wirePreview.snappedTap).x.toFixed(
                1
              )}, ${(sensingHoverTap || wirePreview.snappedTap).y.toFixed(1)})`}
              pointerEvents="none"
            >
              <circle
                cx="0"
                cy="0"
                r="11"
                fill="none"
                stroke="#D97706"
                strokeWidth="2.5"
                className="port-snap-pulse"
              />
              <circle cx="0" cy="0" r="5" fill="#D97706" stroke="#FFFFFF" strokeWidth="1.8" />
            </g>
          )}

          {/* Live Multi-Point Orthogonal Sensing Draft Preview */}
          {sensingDraft && sensingDraftPathD && (
            <g pointerEvents="none">
              <circle
                cx={sensingDraft.sourceTap.x}
                cy={sensingDraft.sourceTap.y}
                r="5"
                fill="#D97706"
                stroke="#FFFFFF"
                strokeWidth="1.5"
              />
              <path
                d={sensingDraftPathD}
                fill="none"
                stroke={sensingDraft.snappedPort ? '#059669' : '#D97706'}
                strokeWidth="2.2"
                strokeDasharray="5 4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {sensingDraft.waypoints.map((wp, idx) => (
                <circle
                  key={`swp-${idx}`}
                  cx={wp.x}
                  cy={wp.y}
                  r="3.5"
                  fill="#FFFFFF"
                  stroke="#D97706"
                  strokeWidth="1.8"
                />
              ))}
            </g>
          )}

          {/* Live Orthogonal Drag-to-Connect Preview Wire */}
          {isWiringActive && previewPathD && (
            <path
              d={previewPathD}
              fill="none"
              stroke={
                wirePreview?.snappedPort || wirePreview?.snappedTap
                  ? '#059669'
                  : wirePreview?.isSensing
                  ? '#D97706'
                  : '#2563EB'
              }
              strokeWidth={wirePreview?.isSensing ? '2.2' : '3'}
              strokeDasharray={
                wirePreview?.snappedPort && !wirePreview?.isSensing ? undefined : '6 4'
              }
              strokeLinecap="round"
              strokeLinejoin="round"
              pointerEvents="none"
            />
          )}

          {/* Equipment Nodes with Pipe & Sensing Ports */}
          {sim.nodes.map((node) => {
            const validationTone = errorNodeSet.has(node.id)
              ? 'error'
              : warningNodeSet.has(node.id)
              ? 'warning'
              : null;

            return (
              <PidNodeSvg
                key={node.id}
                node={node}
                state={physics.nodeState[node.id]}
                selected={selectedSet.has(node.id)}
                showRotateHandle={selectedIds.length === 1}
                isWiringActive={isWiringActive}
                sensingDrawMode={sensingDrawMode}
                bomHighlighted={bomHighlightNodeSet.has(node.id)}
                snappedPortKey={snappedPortKey}
                validationTone={validationTone}
                playing={simMode === 'running' && sim.playing}
                isDark={isDark}
                onPointerDown={handleNodePointerDown}
                onClick={handleNodeClick}
                onDoubleClick={handleNodeDoubleClick}
                onRotatePointerDown={handleRotatePointerDown}
                onPortPointerDown={handlePortPointerDown}
              />
            );
          })}

          {/* Marquee Multi-Select Box */}
          {marqueeRect && (
            <rect
              x={Math.min(marqueeRect.x1, marqueeRect.x2)}
              y={Math.min(marqueeRect.y1, marqueeRect.y2)}
              width={Math.abs(marqueeRect.x2 - marqueeRect.x1)}
              height={Math.abs(marqueeRect.y2 - marqueeRect.y1)}
              fill={isDark ? 'rgba(96, 165, 250, 0.18)' : 'rgba(37, 99, 235, 0.12)'}
              stroke={isDark ? '#60A5FA' : '#2563EB'}
              strokeWidth="1.5"
              strokeDasharray="5 3"
              pointerEvents="none"
            />
          )}
        </g>
      </svg>

      {/* Top Overlay: Status Banner + Tools + Sensing Mode Banner + Validation Banner */}
      <div className="p-md flex flex-col gap-sm pointer-events-none z-10 relative">
        <div className="flex flex-wrap items-center justify-between gap-sm">
          {/* Status Pill */}
          <div className="bg-surface border border-outline rounded-sm px-md py-xs flex items-center gap-md pointer-events-auto floating-bar-shadow">
            <div className="flex items-center gap-xs">
              <span
                id="sim-status-dot"
                className={`w-2 h-2 rounded-full ${statusDotClass}`}
              />
              <span
                id="sim-status-label"
                className="font-label text-label-md text-on-surface"
              >
                {physics.systemBanner}
              </span>
            </div>
            <span className="text-outline">|</span>
            <div className="hidden sm:flex items-center gap-sm font-mono text-mono-sm">
              <span className="flex items-center gap-xs text-process-inlet">
                <span className="w-2.5 h-1 rounded-full bg-process-inlet" />
                Inlet {sim.inletPressure} psig
              </span>
              <span className="flex items-center gap-xs text-on-secondary-container">
                <span className="w-2.5 h-1 rounded-full bg-process-regulated" />
                Regulated{' '}
                {simMode === 'edit'
                  ? `${sim.setpoint} psig (set)`
                  : `${physics.outletPressure.toFixed(1)} psig`}
              </span>
            </div>
          </div>

          {/* Canvas Tools & Quick Scenarios */}
          <div className="flex flex-wrap items-center gap-xs bg-surface border border-outline rounded-sm p-xs pointer-events-auto floating-bar-shadow">
            <button
              type="button"
              onClick={() => {
                setToolMode('select');
                setSensingDrawMode(false);
              }}
              title="Select, move, box-select, or drag from blue ports to wire"
              className={`inline-flex items-center gap-xs px-sm py-xs rounded-xs font-label text-label-sm transition-colors ${
                toolMode === 'select' && !sensingDrawMode
                  ? 'bg-primary-container text-on-primary-container border border-primary/40'
                  : 'text-on-surface-variant hover:bg-surface-container'
              }`}
            >
              <span className="material-symbols-outlined text-body-md">near_me</span>
              Select
            </button>

            <button
              type="button"
              onClick={() => {
                setToolMode('pan');
                setSensingDrawMode(false);
              }}
              title="Pan canvas (or hold Space + drag)"
              className={`inline-flex items-center gap-xs px-sm py-xs rounded-xs font-label text-label-sm transition-colors ${
                toolMode === 'pan' && !sensingDrawMode
                  ? 'bg-primary-container text-on-primary-container border border-primary/40'
                  : 'text-on-surface-variant hover:bg-surface-container'
              }`}
            >
              <span className="material-symbols-outlined text-body-md">pan_tool</span>
              Pan
            </button>

            <button
              type="button"
              onClick={() => setSensingDrawMode(!sensingDrawMode)}
              title={`Draw ${sensingLineFactor}D Sensing Line: tap any pipe, click bends, connect to SSV/Regulator (Shortcut: S)`}
              className={`inline-flex items-center gap-xs px-sm py-xs rounded-xs font-label text-label-sm transition-colors ${
                sensingDrawMode
                  ? 'bg-tertiary-container text-on-tertiary-container border border-tertiary'
                  : 'text-on-surface-variant hover:bg-surface-container'
              }`}
            >
              <span className="material-symbols-outlined text-body-md">timeline</span>
              {sensingLineFactor}D Sensing
            </button>

            <button
              type="button"
              onClick={() => setSimField({ gridSnap: !sim.gridSnap })}
              title="Toggle 20px grid snapping"
              className={`inline-flex items-center gap-xs px-sm py-xs rounded-xs font-label text-label-sm transition-colors ${
                sim.gridSnap
                  ? 'bg-secondary-container text-on-secondary-container border border-secondary/30'
                  : 'text-on-surface-variant hover:bg-surface-container'
              }`}
            >
              <span className="material-symbols-outlined text-body-md">grid_on</span>
              Snap
            </button>

            <span className="text-outline">|</span>

            <button
              id="preset-normal"
              type="button"
              onClick={() => applyScenarioPreset('normal')}
              className="px-sm py-xs rounded-xs font-label text-label-sm bg-secondary-container text-on-secondary-container hover:opacity-90 transition-opacity"
            >
              Normal
            </button>
            <button
              id="preset-closed"
              type="button"
              onClick={() => applyScenarioPreset('closed')}
              className="px-sm py-xs rounded-xs font-label text-label-sm text-on-surface-variant hover:bg-surface-container transition-colors"
            >
              Close Valve
            </button>
            <button
              id="preset-overpressure"
              type="button"
              onClick={() => applyScenarioPreset('overpressure')}
              className="px-sm py-xs rounded-xs font-label text-label-sm text-on-surface-variant hover:bg-error-container hover:text-on-error-container transition-colors"
            >
              Overpressure Trip
            </button>
          </div>
        </div>

        {/* Active Sensing Line Draw Guide Pill */}
        {sensingDrawMode && (
          <div className="pointer-events-auto self-start bg-tertiary-container border border-tertiary text-on-tertiary-container rounded-sm px-md py-xs floating-bar-shadow flex items-center gap-md">
            <span className="material-symbols-outlined text-body-md">timeline</span>
            <span className="font-label text-label-sm">
              {!sensingDraft
                ? `${sensingLineFactor}D Sensing Mode: Click anywhere on a downstream pipe (or existing sensing line) to create a tap.`
                : 'Click empty canvas to add orthogonal bends, then click an amber SSV or Regulator sensing port to connect.'}
            </span>
            <button
              type="button"
              onClick={() => setSensingDrawMode(false)}
              className="font-mono text-mono-sm underline hover:opacity-80"
            >
              Esc to exit
            </button>
          </div>
        )}

        {/* Inline Pre-Simulation Validation Banner */}
        {hasValidationBanner && (
          <div
            role="alert"
            className={`pointer-events-auto self-start max-w-2xl rounded-sm border px-md py-sm floating-bar-shadow flex items-start justify-between gap-md ${
              validation.errors.length > 0
                ? 'bg-error-container border-error text-on-error-container'
                : 'bg-tertiary-container border-tertiary text-on-tertiary-container'
            }`}
          >
            <div className="flex items-start gap-sm">
              <span className="material-symbols-outlined text-headline-md shrink-0 mt-0.5">
                {validation.errors.length > 0 ? 'error' : 'warning'}
              </span>
              <div className="flex flex-col gap-0.5">
                <span className="font-label text-label-md font-semibold">
                  {validation.errors.length > 0
                    ? 'Circuit Validation Failed — Fix Before Running Simulation'
                    : 'Simulation Running with Engineering Advisories'}
                </span>
                {validation.errors.map((err, i) => (
                  <span key={`e-${i}`} className="font-body text-body-sm">
                    • {err.message}
                  </span>
                ))}
                {validation.warnings.map((w, i) => (
                  <span key={`w-${i}`} className="font-body text-body-sm">
                    • {w.message}
                  </span>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={dismissValidation}
              aria-label="Dismiss validation notice"
              className="p-0.5 hover:opacity-75 shrink-0"
            >
              <span className="material-symbols-outlined text-body-md">close</span>
            </button>
          </div>
        )}
      </div>

      {/* Safe Sync Conflict Modal */}
      {syncPromptOpen && (
        <div className="absolute inset-0 bg-on-surface/40 backdrop-blur-[1px] z-30 flex items-center justify-center p-lg">
          <div className="bg-surface border border-outline rounded-md p-xl max-w-md w-full floating-bar-shadow flex flex-col gap-lg">
            <div className="flex items-start gap-sm">
              <div className="w-9 h-9 rounded-sm bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-headline-md">sync</span>
              </div>
              <div>
                <h3 className="font-headline text-headline-md text-on-surface">
                  Custom P&amp;ID Layout Detected
                </h3>
                <p className="font-body text-body-sm text-on-surface-variant mt-xs">
                  You have manual edits on this canvas. How would you like to apply
                  your latest Calculation Studio parameters?
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-sm">
              <button
                type="button"
                onClick={applySyncUpdateValuesOnly}
                className="w-full px-md py-sm rounded-sm bg-primary text-on-primary hover:bg-on-primary-container font-label text-label-md transition-colors text-left flex items-center justify-between"
              >
                <span>Update Values Only (Keep My Layout)</span>
                <span className="material-symbols-outlined text-body-md">check_circle</span>
              </button>

              <button
                type="button"
                onClick={() => rebuildAutoLayout(false)}
                className="w-full px-md py-sm rounded-sm bg-surface-container text-on-surface border border-outline hover:border-primary font-label text-label-md transition-colors text-left flex items-center justify-between"
              >
                <span>Rebuild Fresh Auto-Layout from Latest Calc</span>
                <span className="material-symbols-outlined text-body-md">auto_fix_high</span>
              </button>

              <button
                type="button"
                onClick={closeSyncPrompt}
                className="w-full px-md py-xs rounded-sm text-on-surface-variant hover:bg-surface-container font-label text-label-sm transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Controls */}
      <div className="p-md flex flex-wrap items-end justify-between gap-md z-10 pointer-events-none relative">
        <div className="bg-surface border border-outline rounded-sm p-xs flex items-center gap-xs pointer-events-auto floating-bar-shadow">
          <button
            type="button"
            onClick={() => handleZoomButton(-0.15)}
            aria-label="Zoom out"
            className="w-7 h-7 rounded-xs hover:bg-surface-container flex items-center justify-center text-on-surface-variant"
          >
            <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
              remove
            </span>
          </button>
          <button
            type="button"
            onClick={handleFitToScreen}
            title="Fit schematic to screen"
            className="font-mono text-mono-sm text-on-surface px-xs tabular-nums hover:text-primary"
          >
            {Math.round(sim.zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => handleZoomButton(0.15)}
            aria-label="Zoom in"
            className="w-7 h-7 rounded-xs hover:bg-surface-container flex items-center justify-center text-on-surface-variant"
          >
            <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
              add
            </span>
          </button>
          <span className="text-outline">|</span>
          <button
            type="button"
            onClick={handleFitToScreen}
            title="Fit to screen"
            aria-label="Fit to screen"
            className="w-7 h-7 rounded-xs hover:bg-surface-container flex items-center justify-center text-on-surface-variant"
          >
            <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
              fit_screen
            </span>
          </button>
        </div>

        <FloatingToolbar svgRef={svgRef} />

        <div className="hidden xl:block w-16" />
      </div>
    </main>
  );
}

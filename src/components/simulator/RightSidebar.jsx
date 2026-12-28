import React, { useMemo, useState } from 'react';
import { useCmsStore } from '../../store/useCmsStore';
import { getBrandById } from '../../engine/regulatorCatalog';
import { COMPONENT_SIZE_OPTIONS, METER_RATING_OPTIONS } from './ComponentPalette';
import {
  CUSTOM_BOM_CATEGORIES,
  CUSTOM_BOM_UNITS,
  aggregateCanvasBom,
  buildBalancedPage1BomLayout,
  detectHostPipeDiaForPg,
  detectHostPipeDiaForSensing,
  getMajorOnlyBomKeys,
  normalizeOletType,
  normalizePgSize,
  resolveActiveSelectedBomKeySet,
} from '../../engine/canvasBomAggregator';
import { exportCanvasBomToExcel } from '../../simulator/exporters';

const OLET_TYPES = [
  { value: 'TOL', label: 'TOL (Threadolet)' },
  { value: 'WOL', label: 'WOL (Weldolet)' },
  { value: 'SOL', label: 'SOL (Sockolet)' },
];

const HOST_PIPE_DIAS = ['1"', '1.5"', '2"', '3"', '4"', '6"', '8"', '10"', '12"'];
const SMALL_BRANCH_SIZES = ['1/2"', '3/4"', '1"'];
const PG_SCALE_OPTIONS = [30, 60, 100, 150, 300];
const FLANGEABLE_NODE_TYPES = new Set([
  'bv',
  'check_valve',
  'globe_valve',
  'butterfly_valve',
  'fs',
  'dgf',
  'tm',
  'meter',
  'diaphragm_meter',
  'rotary_meter',
  'reg_ssv',
  'ssv',
  'reg',
]);

const NODE_TYPE_META = {
  drs: { icon: 'gas_meter', subtitle: 'Inlet Gas Source' },
  ij: { icon: 'electrical_services', subtitle: 'Cathodic Isolation Joint' },
  pg: { icon: 'speed', subtitle: 'Bourdon Pressure Gauge' },
  bv: { icon: 'valve', subtitle: 'Full-Bore Isolation Ball Valve' },
  check_valve: { icon: 'double_arrow', subtitle: 'Directional Swing Check Valve' },
  globe_valve: { icon: 'adjust', subtitle: 'Throttling / Control Globe Valve' },
  butterfly_valve: { icon: 'motion_photos_on', subtitle: 'Quarter-Turn Butterfly Valve' },
  fs: { icon: 'filter_list', subtitle: 'Flanged Filter Separator' },
  dgf: { icon: 'filter_alt', subtitle: '5-Micron Dry Gas Filtration' },
  reducer: { icon: 'compress', subtitle: 'Reducer / Expander (Rotatable)' },
  expander: { icon: 'expand', subtitle: 'Reducer / Expander (Rotatable)' },
  ssv: { icon: 'security', subtitle: 'Overpressure Safety Shut-off' },
  reg: { icon: 'tune', subtitle: 'Active Pressure Control' },
  reg_ssv: { icon: 'shield', subtitle: 'Combined Pilot Regulator + SSV' },
  rv: { icon: 'air', subtitle: 'Token Overpressure Relief' },
  elbow: { icon: 'turn_right', subtitle: '90° Butt-Weld Pipe Elbow' },
  tee: { icon: 'call_split', subtitle: 'Equal Branch Pipe Tee' },
  tm: { icon: 'cyclone', subtitle: 'Turbine Meter with EVC' },
  diaphragm_meter: { icon: 'gas_meter', subtitle: 'Positive Displacement Diaphragm Meter' },
  rotary_meter: { icon: 'donut_large', subtitle: 'Positive Displacement Rotary Meter' },
  outlet: { icon: 'output', subtitle: 'Outlet Delivery Source' },
  purging_point: { icon: 'air', subtitle: 'Maintenance Vent & Purge Assembly' },
  offtake_point: { icon: 'fork_right', subtitle: 'Future / Secondary Branch Connection' },
};

const ANSI_CLASSES = ['150#', '300#', '600#'];

export default function RightSidebar({ physics }) {
  const projectTitle = useCmsStore((s) => s.projectTitle);
  const sim = useCmsStore((s) => s.sim);
  const regulatorBrand = useCmsStore((s) => s.regulatorBrand);
  const cmsClass = useCmsStore((s) => s.calcResults.cmsClass);
  const sensingLineFactor = useCmsStore(
    (s) => s.calcResults?.regulatorSizing?.sensingLineFactor || 10
  );
  const sensingLineInches = useCmsStore(
    (s) => s.calcResults?.regulatorSizing?.sensingLineInches || 60
  );
  const flashBomHighlight = useCmsStore((s) => s.flashBomHighlight);
  const pdfSelectedBomKeys = useCmsStore((s) => s.pdfSelectedBomKeys);
  const togglePdfBomKey = useCmsStore((s) => s.togglePdfBomKey);
  const setPdfBomKeys = useCmsStore((s) => s.setPdfBomKeys);
  const bomExtraQtyByKey = useCmsStore((s) => s.bomExtraQtyByKey);
  const customBomItems = useCmsStore((s) => s.customBomItems);
  const incrementBomExtraQty = useCmsStore((s) => s.incrementBomExtraQty);
  const setBomExtraQty = useCmsStore((s) => s.setBomExtraQty);
  const resetBomExtraQty = useCmsStore((s) => s.resetBomExtraQty);
  const resetAllBomExtraQtys = useCmsStore((s) => s.resetAllBomExtraQtys);
  const addCustomBomItem = useCmsStore((s) => s.addCustomBomItem);
  const updateCustomBomItem = useCmsStore((s) => s.updateCustomBomItem);
  const removeCustomBomItem = useCmsStore((s) => s.removeCustomBomItem);

  // Inline "type exact order qty" editor state for Materials List rows
  const [editingQtyKey, setEditingQtyKey] = useState(null);
  const [editingQtyVal, setEditingQtyVal] = useState('');

  // Manual Custom BOM Item inline form state
  const [customFormOpen, setCustomFormOpen] = useState(true);
  const [customDesc, setCustomDesc] = useState('');
  const [customQty, setCustomQty] = useState('1');
  const [customUnit, setCustomUnit] = useState('METER');
  const [customCategory, setCustomCategory] = useState('Line Pipe');

  const canvasBom = useMemo(
    () =>
      aggregateCanvasBom(
        sim.nodes,
        sim.edges,
        sensingLineFactor,
        sensingLineInches,
        bomExtraQtyByKey,
        customBomItems
      ),
    [
      sim.nodes,
      sim.edges,
      sensingLineFactor,
      sensingLineInches,
      bomExtraQtyByKey,
      customBomItems,
    ]
  );

  const commitQtyEdit = (item) => {
    const typed = Number(editingQtyVal);
    if (Number.isFinite(typed) && typed > 0) {
      if (item.isCustom && item.extraQty === 0) {
        updateCustomBomItem(item.id, { qty: typed });
      } else {
        const roundedTyped = item.isCustom ? Number(typed.toFixed(2)) : Math.floor(typed);
        // Typed value is the final order qty; it can never drop below the canvas-required count
        setBomExtraQty(item.key, Math.max(0, Math.floor(roundedTyped - item.canvasQty)));
      }
    }
    setEditingQtyKey(null);
    setEditingQtyVal('');
  };

  const handleAddCustomItem = (e) => {
    if (e) e.preventDefault();
    const desc = customDesc.trim();
    if (!desc) return;
    addCustomBomItem({
      description: desc,
      category: customCategory,
      qty: Math.max(0.01, Number(customQty) || 1),
      unit: customUnit,
    });
    setCustomDesc('');
    setCustomQty('1');
  };

  const selectedBomKeySet = useMemo(
    () => resolveActiveSelectedBomKeySet(canvasBom.items, pdfSelectedBomKeys),
    [canvasBom.items, pdfSelectedBomKeys]
  );

  const page1Fit = useMemo(
    () => buildBalancedPage1BomLayout(canvasBom.items, selectedBomKeySet),
    [canvasBom.items, selectedBomKeySet]
  );

  const nodeMap = useMemo(
    () => new Map(sim.nodes.map((n) => [n.id, n])),
    [sim.nodes]
  );
  const edgeMap = useMemo(
    () => new Map(sim.edges.map((e) => [e.id, e])),
    [sim.edges]
  );

  const setSimField = useCmsStore((s) => s.setSimField);
  const toggleValve = useCmsStore((s) => s.toggleValve);
  const toggleSsv = useCmsStore((s) => s.toggleSsv);
  const updateNodeProps = useCmsStore((s) => s.updateNodeProps);
  const rotateNode = useCmsStore((s) => s.rotateNode);
  const rotateSelectedNodes = useCmsStore((s) => s.rotateSelectedNodes);
  const moveNodes = useCmsStore((s) => s.moveNodes);
  const deleteNode = useCmsStore((s) => s.deleteNode);
  const deleteNodes = useCmsStore((s) => s.deleteNodes);
  const duplicateSelection = useCmsStore((s) => s.duplicateSelection);
  const updateEdge = useCmsStore((s) => s.updateEdge);
  const resetEdgeRoute = useCmsStore((s) => s.resetEdgeRoute);
  const deleteEdge = useCmsStore((s) => s.deleteEdge);

  const selectedEdge = sim.selectedEdgeId
    ? sim.edges.find((e) => e.id === sim.selectedEdgeId) || null
    : null;
  const edgeTelemetry = selectedEdge ? physics.edgeFlow[selectedEdge.id] : null;
  const edgeFromNode = selectedEdge
    ? sim.nodes.find((n) => n.id === (selectedEdge.sourceNodeId || selectedEdge.from))
    : null;
  const edgeTapHost =
    selectedEdge?.sourceTap?.edgeId ? edgeMap.get(selectedEdge.sourceTap.edgeId) || null : null;
  const edgeToNode = selectedEdge
    ? sim.nodes.find((n) => n.id === (selectedEdge.targetNodeId || selectedEdge.to))
    : null;
  const simMode = sim.simMode || 'edit';

  const selectedIds = Array.isArray(sim.selectedNodeIds)
    ? sim.selectedNodeIds
    : sim.selectedNodeId
    ? [sim.selectedNodeId]
    : [];
  const selectedNodesList = sim.nodes.filter((n) => selectedIds.includes(n.id));
  const isMultiSelect = selectedNodesList.length > 1;

  const selectedNode =
    sim.nodes.find((n) => n.id === sim.selectedNodeId) ||
    sim.nodes.find((n) => n.type === 'reg') ||
    sim.nodes[0];

  const handleAlignSelected = (axis) => {
    if (selectedNodesList.length < 2) return;
    const avg =
      selectedNodesList.reduce((sum, n) => sum + n[axis], 0) /
      selectedNodesList.length;
    const positions = {};
    selectedNodesList.forEach((n) => {
      positions[n.id] =
        axis === 'y' ? { x: n.x, y: avg } : { x: avg, y: n.y };
    });
    moveNodes(positions);
  };

  const nodeSt = selectedNode ? physics.nodeState[selectedNode.id] : null;
  const bv1Node = sim.nodes.find((n) => n.id === 'bv-1');
  const bv1Open = bv1Node ? bv1Node.isOpen !== false : true;
  const meta = NODE_TYPE_META[selectedNode?.type] || {
    icon: 'tune',
    subtitle: 'Process Component',
  };

  const isPurgeNode = selectedNode?.type === 'purging_point';
  const isOfftakeNode = selectedNode?.type === 'offtake_point';
  const isBranchValveNode = isPurgeNode || isOfftakeNode;

  const statusBadge = (() => {
    if (isPurgeNode) {
      if (selectedNode.isOpen && nodeSt?.pressurized) {
        return {
          bg: 'bg-tertiary-container text-on-tertiary-container',
          dot: 'bg-process-caution',
          text: 'Purging Active',
        };
      }
      if (selectedNode.isOpen) {
        return {
          bg: 'bg-primary-container text-on-primary-container',
          dot: 'bg-process-inlet',
          text: 'Depressurized',
        };
      }
      return {
        bg: 'bg-secondary-container text-on-secondary-container',
        dot: 'bg-process-regulated',
        text: 'Closed / Safe',
      };
    }

    if (isOfftakeNode) {
      if (selectedNode.isOpen && nodeSt?.pressurized) {
        return {
          bg: 'bg-secondary-container text-on-secondary-container',
          dot: 'bg-process-regulated',
          text: 'Active Branch',
        };
      }
      if (selectedNode.isOpen) {
        return {
          bg: 'bg-surface-container text-on-surface-variant',
          dot: 'bg-process-closed',
          text: 'Open (No Supply)',
        };
      }
      return {
        bg: 'bg-surface-container text-on-surface-variant',
        dot: 'bg-process-closed',
        text: 'Standby / Capped',
      };
    }

    if (physics.effectiveSsvTripped) {
      return {
        bg: 'bg-error-container text-on-error-container',
        dot: 'bg-process-critical',
        text: 'SSV Tripped',
      };
    }
    if (
      (selectedNode?.type === 'bv' ||
        selectedNode?.type === 'globe_valve' ||
        selectedNode?.type === 'butterfly_valve') &&
      selectedNode.isOpen === false
    ) {
      return {
        bg: 'bg-surface-container text-on-surface-variant',
        dot: 'bg-process-closed',
        text: 'Valve Closed',
      };
    }
    if (selectedNode?.type === 'check_valve') {
      if (nodeSt?.reverseBlocked) {
        return {
          bg: 'bg-error-container text-on-error-container',
          dot: 'bg-process-critical',
          text: 'BACKFLOW BLOCKED',
        };
      }
      if (simMode === 'running' && (nodeSt?.flowStd ?? 0) > 0) {
        return {
          bg: 'bg-secondary-container text-on-secondary-container',
          dot: 'bg-process-regulated',
          text: 'AUTO-OPEN',
        };
      }
      return {
        bg: 'bg-surface-container text-on-surface-variant',
        dot: 'bg-process-closed',
        text: 'SEALED',
      };
    }
    if (nodeSt?.venting || physics.anyVenting || physics.anyPurgingUnderPressure) {
      return {
        bg: 'bg-tertiary-container text-on-tertiary-container',
        dot: 'bg-process-caution',
        text: physics.anyPurgingUnderPressure ? 'Purging Active' : 'Relief Active',
      };
    }
    if (!nodeSt?.pressurized || nodeSt?.flowStd <= 0) {
      return {
        bg: 'bg-surface-container text-on-surface-variant',
        dot: 'bg-process-closed',
        text: 'Isolated',
      };
    }
    return {
      bg: 'bg-secondary-container text-on-secondary-container',
      dot: 'bg-process-regulated',
      text: 'Optimal',
    };
  })();

  const isMaterials = sim.activeRightTab === 'materials';

  return (
    <aside
      style={{ width: '296px' }}
      className="h-full min-h-0 shrink-0 bg-surface border-l border-outline flex flex-col overflow-hidden"
    >
      {/* Right Sidebar Tab Switcher */}
      <div className="p-sm border-b border-outline bg-surface-container-low shrink-0">
        <div
          role="tablist"
          aria-label="Right sidebar views"
          className="grid grid-cols-2 p-xs rounded-sm bg-surface-container border border-outline gap-xs"
        >
          <button
            id="right-tab-inspector"
            role="tab"
            type="button"
            aria-selected={!isMaterials}
            onClick={() => setSimField({ activeRightTab: 'inspector' })}
            className={`px-sm py-xs rounded-xs font-label text-label-sm transition-colors ${
              !isMaterials
                ? 'bg-surface text-on-surface border border-outline'
                : 'text-on-surface-variant hover:text-on-surface border border-transparent'
            }`}
          >
            Inspector
          </button>
          <button
            id="right-tab-materials"
            role="tab"
            type="button"
            aria-selected={isMaterials}
            onClick={() => setSimField({ activeRightTab: 'materials' })}
            className={`px-sm py-xs rounded-xs font-label text-label-sm transition-colors ${
              isMaterials
                ? 'bg-surface text-on-surface border border-outline'
                : 'text-on-surface-variant hover:text-on-surface border border-transparent'
            }`}
          >
            Materials List ({canvasBom.uniqueCount})
          </button>
        </div>
      </div>

      {/* Tab Panel 1: Component & Wire Inspector */}
      {!isMaterials ? (
        <div
          id="right-panel-inspector"
          role="tabpanel"
          className="flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          {selectedEdge ? (
            /* Wire Properties Inspector */
            <>
              <div className="p-lg flex flex-col gap-lg flex-1 min-h-0 overflow-y-auto overscroll-contain thin-scrollbar">
                <div className="flex items-start gap-sm border-b border-outline pb-md">
                  <div className="w-9 h-9 rounded-sm bg-primary-container border border-outline flex items-center justify-center text-on-primary-container shrink-0">
                    <span className="material-symbols-outlined text-headline-md">
                      timeline
                    </span>
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-headline text-headline-md text-on-surface truncate">
                      {(selectedEdge.wireType === 'sensing' || selectedEdge.kind === 'sensing')
                        ? `${sensingLineFactor}D Sensing Line`
                        : `${selectedEdge.pipeSizeInch || selectedEdge.nominalSize || 4}" Gas Pipe`}
                    </h2>
                    <span className="font-body text-body-sm text-on-surface-variant block truncate">
                      {edgeFromNode?.label ||
                        (edgeTapHost
                          ? `Pipe Tap (${edgeTapHost.pipeSizeInch || edgeTapHost.nominalSize || 4}")`
                          : selectedEdge.from)}{' '}
                      → {edgeToNode?.label || selectedEdge.to}
                    </span>
                  </div>
                </div>

                {/* Wire Status */}
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-sm uppercase text-on-surface-variant">
                    Segment Status
                  </span>
                  <span
                    className={`inline-flex items-center gap-xs px-md py-xs rounded-full ${
                      simMode === 'edit'
                        ? 'bg-primary-container text-on-primary-container'
                        : selectedEdge.wireType === 'sensing' || selectedEdge.kind === 'sensing'
                        ? 'bg-tertiary-container text-on-tertiary-container'
                        : edgeTelemetry?.active
                        ? 'bg-secondary-container text-on-secondary-container'
                        : 'bg-surface-container text-on-surface-variant'
                    }`}
                  >
                    <span className="font-label text-label-sm">
                      {simMode === 'edit'
                        ? 'Build Mode'
                        : selectedEdge.wireType === 'sensing' || selectedEdge.kind === 'sensing'
                        ? 'Impulse Line'
                        : edgeTelemetry?.active
                        ? 'Flowing'
                        : 'Zero Flow'}
                    </span>
                  </span>
                </div>

                {/* Live Wire Segment Telemetry (2x2) */}
                <div className="grid grid-cols-2 gap-sm">
                  <div className="bg-surface-container-low border border-outline rounded-sm p-sm flex flex-col gap-xs">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      Pressure
                    </span>
                    <span className="font-mono text-mono-md text-process-inlet tabular-nums">
                      {(edgeTelemetry?.pressure ?? 0).toFixed(1)} psig
                    </span>
                  </div>
                  <div className="bg-surface-container-low border border-outline rounded-sm p-sm flex flex-col gap-xs">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      Flow Rate
                    </span>
                    <span className="font-mono text-mono-md text-on-surface tabular-nums">
                      {Math.round(edgeTelemetry?.flowStd ?? 0).toLocaleString()} m³/hr
                    </span>
                  </div>
                  <div className="bg-surface-container-low border border-outline rounded-sm p-sm flex flex-col gap-xs">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      Velocity
                    </span>
                    <span className="font-mono text-mono-md text-on-surface tabular-nums">
                      {(edgeTelemetry?.velocityFps ?? 0).toFixed(1)} ft/s
                    </span>
                  </div>
                  <div className="bg-surface-container-low border border-outline rounded-sm p-sm flex flex-col gap-xs">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      Nominal Size
                    </span>
                    <span className="font-mono text-mono-md text-on-surface tabular-nums">
                      {selectedEdge.wireType === 'sensing' || selectedEdge.kind === 'sensing'
                        ? selectedEdge.sensingSize || '1/2"'
                        : `${selectedEdge.pipeSizeInch || selectedEdge.nominalSize || 4}"`}
                    </span>
                  </div>
                </div>

                {/* Wire Type Switcher */}
                <div className="flex flex-col gap-xs pt-sm border-t border-outline">
                  <span className="font-label text-label-sm uppercase text-on-surface-variant">
                    Wire Type
                  </span>
                  <div className="grid grid-cols-2 gap-xs">
                    <button
                      type="button"
                      onClick={() => updateEdge(selectedEdge.id, { wireType: 'pipe' })}
                      className={`px-sm py-xs rounded-xs border font-label text-label-sm transition-colors ${
                        selectedEdge.wireType !== 'sensing' && selectedEdge.kind !== 'sensing'
                          ? 'bg-primary-container text-on-primary-container border-primary'
                          : 'bg-surface-container-low text-on-surface-variant border-outline hover:border-primary'
                      }`}
                    >
                      Main Gas Pipe
                    </button>
                    <button
                      type="button"
                      onClick={() => updateEdge(selectedEdge.id, { wireType: 'sensing' })}
                      className={`px-sm py-xs rounded-xs border font-label text-label-sm transition-colors ${
                        selectedEdge.wireType === 'sensing' || selectedEdge.kind === 'sensing'
                          ? 'bg-tertiary-container text-on-tertiary-container border-tertiary'
                          : 'bg-surface-container-low text-on-surface-variant border-outline hover:border-tertiary'
                      }`}
                    >
                      {sensingLineFactor}D Sensing
                    </button>
                  </div>
                </div>

                {/* Sensing Line Size, OLET, Host Pipe & Label Controls */}
                {(selectedEdge.wireType === 'sensing' || selectedEdge.kind === 'sensing') && (() => {
                  const sSize = selectedEdge.sensingSize || '1/2"';
                  const sOlet = normalizeOletType(selectedEdge.oletType);
                  const autoHostDia = detectHostPipeDiaForSensing(
                    { ...selectedEdge, hostPipeDia: null },
                    nodeMap,
                    edgeMap
                  );
                  const effectiveHostDia = selectedEdge.hostPipeDia || autoHostDia;

                  return (
                    <div className="flex flex-col gap-sm pt-sm border-t border-outline">
                      <span className="font-label text-label-sm uppercase text-on-surface-variant">
                        Sensing Line Fittings (BOM)
                      </span>
                      <div className="grid grid-cols-2 gap-xs">
                        <label className="flex flex-col gap-xs">
                          <span className="font-label text-[11px] text-on-surface-variant">
                            Sensing Size
                          </span>
                          <select
                            aria-label="Sensing line size"
                            value={sSize}
                            onChange={(e) =>
                              updateEdge(selectedEdge.id, { sensingSize: e.target.value })
                            }
                            className="bg-surface-container-low border border-outline rounded-xs pl-2.5 pr-8 py-1 font-mono text-mono-sm text-on-surface focus:border-primary focus:ring-0"
                          >
                            {SMALL_BRANCH_SIZES.map((sz) => (
                              <option key={sz} value={sz}>
                                {sz}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="flex flex-col gap-xs">
                          <span className="font-label text-[11px] text-on-surface-variant">
                            OLET Type
                          </span>
                          <select
                            aria-label="Sensing OLET type"
                            value={sOlet}
                            onChange={(e) =>
                              updateEdge(selectedEdge.id, { oletType: e.target.value })
                            }
                            className="bg-surface-container-low border border-outline rounded-xs pl-2.5 pr-8 py-1 font-mono text-mono-sm text-on-surface focus:border-primary focus:ring-0"
                          >
                            {OLET_TYPES.map((o) => (
                              <option key={o.value} value={o.value}>
                                {o.value}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>

                      <label className="flex flex-col gap-xs">
                        <span className="font-label text-[11px] text-on-surface-variant">
                          Host Pipe Diameter
                        </span>
                        <select
                          aria-label="Sensing host pipe diameter"
                          value={selectedEdge.hostPipeDia || '__auto__'}
                          onChange={(e) =>
                            updateEdge(selectedEdge.id, {
                              hostPipeDia:
                                e.target.value === '__auto__' ? null : e.target.value,
                            })
                          }
                          className="bg-surface-container-low border border-outline rounded-xs pl-2.5 pr-8 py-1 font-mono text-mono-sm text-on-surface focus:border-primary focus:ring-0"
                        >
                          <option value="__auto__">Auto ({autoHostDia})</option>
                          {HOST_PIPE_DIAS.map((dia) => (
                            <option key={dia} value={dia}>
                              {dia}
                            </option>
                          ))}
                        </select>
                      </label>

                      <p className="font-mono text-[11px] text-on-surface-variant bg-surface-container-low border border-outline rounded-xs px-sm py-xs">
                        Auto-BOM: {sSize} x {effectiveHostDia} {sOlet}, Nipple &amp; Isolation BV
                      </p>

                      <div className="flex items-center justify-between pt-xs">
                        <span className="font-label text-label-sm uppercase text-on-surface-variant">
                          Sensing Label
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateEdge(selectedEdge.id, {
                              showLabel: selectedEdge.showLabel === false ? true : false,
                            })
                          }
                          className={`px-sm py-0.5 rounded-full font-label text-[11px] border transition-colors ${
                            selectedEdge.showLabel !== false
                              ? 'bg-tertiary-container text-on-tertiary-container border-tertiary/50'
                              : 'bg-surface-container text-on-surface-variant border-outline'
                          }`}
                        >
                          {selectedEdge.showLabel !== false ? 'Visible' : 'Hidden'}
                        </button>
                      </div>
                      <input
                        type="text"
                        value={selectedEdge.label || ''}
                        placeholder={`e.g. ${sensingLineFactor}D Sensing (${sensingLineInches}")`}
                        onChange={(e) =>
                          updateEdge(selectedEdge.id, {
                            label: e.target.value,
                            showLabel: true,
                          })
                        }
                        className="bg-surface-container-low border border-outline rounded-xs px-sm py-xs font-mono text-mono-sm text-on-surface focus:border-primary focus:ring-0"
                      />
                      <div className="flex flex-wrap gap-xs">
                        {[
                          `${sensingLineFactor}D Sensing (${sensingLineInches}")`,
                          'SSV Impulse',
                          'Regulator Impulse',
                        ].map((presetLabel) => (
                          <button
                            key={presetLabel}
                            type="button"
                            onClick={() =>
                              updateEdge(selectedEdge.id, {
                                label: presetLabel,
                                showLabel: true,
                              })
                            }
                            className="px-xs py-0.5 rounded-xs bg-surface-container hover:bg-tertiary-container text-[10px] font-mono text-on-surface-variant hover:text-on-tertiary-container border border-outline transition-colors"
                          >
                            {presetLabel}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {/* Pipe Nominal Size (for main pipes) */}
                {selectedEdge.wireType !== 'sensing' && selectedEdge.kind !== 'sensing' && (
                  <label className="flex flex-col gap-xs">
                    <span className="font-label text-label-sm uppercase text-on-surface-variant">
                      Pipe Nominal Size
                    </span>
                    <select
                      aria-label="Pipe nominal size"
                      value={Number(selectedEdge.pipeSizeInch || selectedEdge.nominalSize || 4)}
                      onChange={(e) =>
                        updateEdge(selectedEdge.id, {
                          pipeSizeInch: Number(e.target.value),
                        })
                      }
                      className="bg-surface-container-low border border-outline rounded-xs pl-2.5 pr-8 py-1 font-mono text-mono-sm text-on-surface focus:border-primary focus:ring-0"
                    >
                      {[1, 2, 3, 4, 6, 8].map((sz) => (
                        <option key={sz} value={sz}>
                          {sz}&quot; Sch-40
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {/* Routing Hint & Reset Route */}
                <div className="flex flex-col gap-xs pt-sm border-t border-outline">
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Drag midpoint handles to shift segments, drag the amber tap dot to
                    slide along a pipe, or double-click to add a bend.
                  </p>
                  <button
                    type="button"
                    onClick={() => resetEdgeRoute(selectedEdge.id)}
                    className="w-full inline-flex items-center justify-center gap-xs px-md py-xs rounded-xs bg-surface-container-low border border-outline hover:border-primary hover:bg-primary-container font-label text-label-sm text-on-surface transition-colors"
                  >
                    <span className="material-symbols-outlined text-body-md">
                      restart_alt
                    </span>
                    Reset Wire Route
                  </button>
                </div>
              </div>

              <div className="p-lg border-t border-outline">
                <button
                  type="button"
                  onClick={() => deleteEdge(selectedEdge.id)}
                  className="w-full inline-flex items-center justify-center gap-sm px-md py-sm rounded-sm bg-error-container text-on-error-container border border-outline hover:bg-error hover:text-on-error transition-colors duration-state-change"
                >
                  <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                    delete
                  </span>
                  <span className="font-label text-label-md">Delete Wire</span>
                </button>
              </div>
            </>
          ) : isMultiSelect ? (
            <>
              <div className="p-lg flex flex-col gap-lg flex-1 min-h-0 overflow-y-auto overscroll-contain thin-scrollbar">
                <div className="flex items-center gap-sm border-b border-outline pb-md">
                  <div className="w-9 h-9 rounded-sm bg-primary-container border border-outline flex items-center justify-center text-on-primary-container shrink-0">
                    <span className="material-symbols-outlined text-headline-md">
                      select_all
                    </span>
                  </div>
                  <div>
                    <h2 className="font-headline text-headline-md text-on-surface">
                      {selectedNodesList.length} Components Selected
                    </h2>
                    <span className="font-body text-body-sm text-on-surface-variant">
                      Drag to move together, or Alt+Drag to duplicate
                    </span>
                  </div>
                </div>

                {/* Group Align Controls */}
                <div className="flex flex-col gap-xs">
                  <span className="font-label text-label-sm uppercase text-on-surface-variant">
                    Align Selection
                  </span>
                  <div className="grid grid-cols-2 gap-xs">
                    <button
                      type="button"
                      onClick={() => handleAlignSelected('y')}
                      className="inline-flex items-center justify-center gap-xs px-sm py-xs rounded-xs bg-surface-container-low border border-outline hover:border-primary hover:bg-primary-container font-label text-label-sm text-on-surface transition-colors"
                    >
                      <span className="material-symbols-outlined text-body-md">
                        align_vertical_center
                      </span>
                      Row (Y)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAlignSelected('x')}
                      className="inline-flex items-center justify-center gap-xs px-sm py-xs rounded-xs bg-surface-container-low border border-outline hover:border-primary hover:bg-primary-container font-label text-label-sm text-on-surface transition-colors"
                    >
                      <span className="material-symbols-outlined text-body-md">
                        align_horizontal_center
                      </span>
                      Column (X)
                    </button>
                  </div>
                </div>

                {/* Group Rotate Controls */}
                <div className="flex flex-col gap-xs">
                  <span className="font-label text-label-sm uppercase text-on-surface-variant">
                    Rotate Selected
                  </span>
                  <div className="grid grid-cols-3 gap-xs">
                    <button
                      type="button"
                      onClick={() => rotateSelectedNodes(-90)}
                      className="inline-flex items-center justify-center gap-xs px-xs py-xs rounded-xs bg-surface-container-low border border-outline hover:border-primary hover:bg-primary-container font-label text-label-sm text-on-surface transition-colors"
                    >
                      -90°
                    </button>
                    <button
                      type="button"
                      onClick={() => rotateSelectedNodes(90)}
                      className="inline-flex items-center justify-center gap-xs px-xs py-xs rounded-xs bg-surface-container-low border border-outline hover:border-primary hover:bg-primary-container font-label text-label-sm text-on-surface transition-colors"
                    >
                      +90°
                    </button>
                    <button
                      type="button"
                      onClick={() => rotateSelectedNodes(180)}
                      className="inline-flex items-center justify-center gap-xs px-xs py-xs rounded-xs bg-surface-container-low border border-outline hover:border-primary hover:bg-primary-container font-label text-label-sm text-on-surface transition-colors"
                    >
                      180°
                    </button>
                  </div>
                </div>

                {/* Selected Items List */}
                <div className="flex flex-col gap-xs">
                  <span className="font-label text-label-sm uppercase text-on-surface-variant">
                    Selected Items
                  </span>
                  <ul className="divide-y divide-outline border border-outline rounded-sm bg-surface-container-low max-h-52 overflow-y-auto">
                    {selectedNodesList.map((n) => (
                      <li
                        key={n.id}
                        className="px-sm py-xs flex items-center justify-between text-body-sm"
                      >
                        <span className="font-body text-on-surface truncate">
                          {n.label}
                        </span>
                        <span className="font-mono text-mono-sm text-on-surface-variant">
                          {n.nominalSize}&quot;
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="p-lg border-t border-outline flex flex-col gap-xs shrink-0">
                <button
                  type="button"
                  onClick={() => duplicateSelection(selectedIds, { x: 40, y: 40 })}
                  className="w-full inline-flex items-center justify-center gap-sm px-md py-sm rounded-sm bg-primary-container text-on-primary-container border border-primary/40 hover:bg-primary hover:text-on-primary transition-colors duration-state-change"
                >
                  <span
                    className="material-symbols-outlined text-headline-md"
                    aria-hidden="true"
                  >
                    content_copy
                  </span>
                  <span className="font-label text-label-md">
                    Duplicate Selection ({selectedNodesList.length})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => deleteNodes(selectedIds)}
                  className="w-full inline-flex items-center justify-center gap-sm px-md py-sm rounded-sm bg-error-container text-on-error-container border border-outline hover:bg-error hover:text-on-error transition-colors duration-state-change"
                >
                  <span
                    className="material-symbols-outlined text-headline-md"
                    aria-hidden="true"
                  >
                    delete
                  </span>
                  <span className="font-label text-label-md">
                    Delete Selected ({selectedNodesList.length})
                  </span>
                </button>
              </div>
            </>
          ) : selectedNode ? (
            <>
              <div className="p-lg flex flex-col gap-lg flex-1 min-h-0 overflow-y-auto overscroll-contain thin-scrollbar">
                {/* Selected Component Header */}
                <div className="flex items-start justify-between gap-sm border-b border-outline pb-md">
                  <div className="flex items-center gap-sm min-w-0">
                    <div className="w-9 h-9 rounded-sm bg-secondary-container border border-outline flex items-center justify-center text-on-secondary-container shrink-0">
                      <span
                        className="material-symbols-outlined text-headline-md"
                        aria-hidden="true"
                      >
                        {meta.icon}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <h2
                        id="insp-title"
                        className="font-headline text-headline-md text-on-surface truncate"
                      >
                        {isPurgeNode
                          ? `${selectedNode.sizeOption || `${selectedNode.nominalSize}"`} ${
                              selectedNode.ansiClass || '150#'
                            } Purging Point`
                          : isOfftakeNode
                          ? `${selectedNode.sizeOption || `${selectedNode.nominalSize}"`} ${
                              selectedNode.ansiClass || '150#'
                            } Offtake Point`
                          : selectedNode.type === 'reg'
                          ? selectedNode.sublabel
                          : selectedNode.label}
                      </h2>
                      <span className="font-body text-body-sm text-on-surface-variant block truncate">
                        {selectedNode.type === 'reg' || selectedNode.type === 'reg_ssv'
                          ? (() => {
                              const brand = getBrandById(
                                selectedNode.brandId || regulatorBrand
                              );
                              const sz = Number(selectedNode.nominalSize) || 2;
                              const catalogModel = brand.models.find((m) => m.size === sz);
                              const maxCgVal =
                                catalogModel?.maxCg ??
                                selectedNode.maxCg ??
                                selectedNode.ratedCg;
                              return maxCgVal
                                ? `${brand.name} · Max Cg ${Number(maxCgVal).toLocaleString()}`
                                : `${brand.name} · ${meta.subtitle}`;
                            })()
                          : meta.subtitle}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Component Status */}
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-sm uppercase text-on-surface-variant">
                    Component Status
                  </span>
                  <span
                    id="insp-status-pill"
                    role="status"
                    className={`inline-flex items-center gap-xs px-md py-xs rounded-full ${statusBadge.bg}`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${statusBadge.dot}`}
                      aria-hidden="true"
                    />
                    <span
                      id="insp-status-text"
                      className="font-label text-label-sm"
                    >
                      {statusBadge.text}
                    </span>
                  </span>
                </div>

                {/* Pipe-Mount Status Indicator for PG, Relief Valve & Purging Point */}
                {(selectedNode.type === 'pg' ||
                  selectedNode.type === 'rv' ||
                  selectedNode.type === 'purging_point') && (() => {
                  const mountEdge = sim.edges.find(
                    (e) =>
                      e.sourceTap?.edgeId &&
                      (e.targetNodeId || e.to) === selectedNode.id &&
                      e.wireType !== 'sensing' &&
                      e.kind !== 'sensing'
                  );
                  const hostPipe = mountEdge ? edgeMap.get(mountEdge.sourceTap.edgeId) : null;
                  return (
                    <div
                      className={`rounded-xs border px-sm py-xs flex items-center gap-xs text-[11px] font-body ${
                        hostPipe
                          ? 'bg-secondary-container/50 border-secondary/40 text-on-secondary-container'
                          : 'bg-tertiary-container/40 border-tertiary/40 text-on-tertiary-container'
                      }`}
                    >
                      <span className="material-symbols-outlined text-body-md shrink-0">
                        {hostPipe ? 'link' : 'info'}
                      </span>
                      <span>
                        {hostPipe
                          ? `Mounted on ${hostPipe.pipeSizeInch || hostPipe.nominalSize || 4}" Pipeline`
                          : 'Drag onto any pipeline (or drag port to pipe) to mount'}
                      </span>
                    </div>
                  );
                })()}

                {/* Live Telemetry Grid (2x2 Monospace Readout Boxes) */}
                {isBranchValveNode ? (
                  <div className="grid grid-cols-2 gap-sm">
                    <div className="bg-surface-container-low border border-outline rounded-sm p-sm flex flex-col gap-xs">
                      <span className="font-label text-label-sm text-on-surface-variant">
                        Line Pressure
                      </span>
                      <span className="font-mono text-mono-md text-process-inlet tabular-nums">
                        {(nodeSt?.pressureIn ?? 0).toFixed(1)} psig
                      </span>
                    </div>
                    <div className="bg-surface-container-low border border-outline rounded-sm p-sm flex flex-col gap-xs">
                      <span className="font-label text-label-sm text-on-surface-variant">
                        Valve State
                      </span>
                      <span
                        className={`font-mono text-mono-md tabular-nums ${
                          selectedNode.isOpen
                            ? isPurgeNode
                              ? 'text-on-tertiary-container'
                              : 'text-on-secondary-container'
                            : 'text-on-surface-variant'
                        }`}
                      >
                        {selectedNode.isOpen ? 'OPEN' : 'CLOSED'}
                      </span>
                    </div>
                    <div className="bg-surface-container-low border border-outline rounded-sm p-sm flex flex-col gap-xs">
                      <span className="font-label text-label-sm text-on-surface-variant">
                        Size &amp; Rating
                      </span>
                      <span className="font-mono text-mono-md text-on-surface tabular-nums">
                        {selectedNode.sizeOption || `${selectedNode.nominalSize}"`}{' '}
                        {selectedNode.ansiClass || '150#'}
                      </span>
                    </div>
                    <div className="bg-surface-container-low border border-outline rounded-sm p-sm flex flex-col gap-xs">
                      <span className="font-label text-label-sm text-on-surface-variant">
                        {isPurgeNode ? 'Vent Flow' : 'Branch Flow'}
                      </span>
                      <span className="font-mono text-mono-md text-on-surface tabular-nums">
                        {(nodeSt?.flowStd ?? 0).toFixed(1)} m³/hr
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-sm">
                    <div className="bg-surface-container-low border border-outline rounded-sm p-sm flex flex-col gap-xs">
                      <span className="font-label text-label-sm text-on-surface-variant">
                        Inlet Press.
                      </span>
                      <span
                        id="insp-p-in"
                        className="font-mono text-mono-md text-process-inlet tabular-nums"
                      >
                        {(nodeSt?.pressureIn ?? 0).toFixed(1)} psig
                      </span>
                    </div>
                    <div className="bg-surface-container-low border border-outline rounded-sm p-sm flex flex-col gap-xs">
                      <span className="font-label text-label-sm text-on-surface-variant">
                        Outlet Press.
                      </span>
                      <span
                        id="insp-p-out"
                        className="font-mono text-mono-md text-on-secondary-container tabular-nums"
                      >
                        {(nodeSt?.pressureOut ?? 0).toFixed(1)} psig
                      </span>
                    </div>
                    <div className="bg-surface-container-low border border-outline rounded-sm p-sm flex flex-col gap-xs">
                      <span className="font-label text-label-sm text-on-surface-variant">
                        Flow Rate
                      </span>
                      <span
                        id="insp-flow"
                        className="font-mono text-mono-md text-on-surface tabular-nums"
                      >
                        {Math.round(nodeSt?.flowStd ?? 0).toLocaleString()} m³/hr
                      </span>
                    </div>
                    <div className="bg-surface-container-low border border-outline rounded-sm p-sm flex flex-col gap-xs">
                      <span className="font-label text-label-sm text-on-surface-variant">
                        Velocity
                      </span>
                      <span
                        id="insp-vel"
                        className="font-mono text-mono-md text-on-surface tabular-nums"
                      >
                        {(nodeSt?.velocityFps ?? 0).toFixed(1)} ft/s
                      </span>
                    </div>
                  </div>
                )}

                {/* Dedicated Primary Toggle & Controls for Purging Point & Offtake Point */}
                {isBranchValveNode && (
                  <div className="flex flex-col gap-md pt-sm border-t border-outline">
                    <button
                      type="button"
                      onClick={() => toggleValve(selectedNode.id)}
                      className={`w-full inline-flex items-center justify-center gap-xs px-md py-sm rounded-sm font-label text-label-md border transition-colors ${
                        selectedNode.isOpen
                          ? isPurgeNode
                            ? 'bg-tertiary-container text-on-tertiary-container border-tertiary hover:opacity-90'
                            : 'bg-secondary-container text-on-secondary-container border-secondary hover:opacity-90'
                          : 'bg-primary text-on-primary border-primary hover:bg-on-primary-container'
                      }`}
                    >
                      <span className="material-symbols-outlined text-body-md">
                        {selectedNode.isOpen ? 'lock' : 'lock_open'}
                      </span>
                      {isPurgeNode
                        ? selectedNode.isOpen
                          ? 'CLOSE PURGE VALVE'
                          : 'OPEN PURGE VALVE'
                        : selectedNode.isOpen
                        ? 'CLOSE OFFTAKE'
                        : 'OPEN OFFTAKE'}
                    </button>

                    {isOfftakeNode && (
                      <label className="flex flex-col gap-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-label text-label-sm uppercase text-on-surface-variant">
                            Secondary Draw (m³/hr)
                          </span>
                          <span className="font-mono text-mono-sm text-primary tabular-nums">
                            {Number(selectedNode.branchFlow) || 0} m³/hr
                          </span>
                        </div>
                        <input
                          type="number"
                          min="0"
                          max="2000"
                          value={Number(selectedNode.branchFlow) || 0}
                          onChange={(e) =>
                            updateNodeProps(selectedNode.id, {
                              branchFlow: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="bg-surface-container-low border border-outline rounded-xs px-sm py-xs font-mono text-mono-sm text-on-surface focus:border-primary focus:ring-0 tabular-nums"
                        />
                      </label>
                    )}

                    {/* ANSI Class Rating Selector */}
                    <label className="flex flex-col gap-xs">
                      <span className="font-label text-label-sm uppercase text-on-surface-variant">
                        ANSI Pressure Class
                      </span>
                      <select
                        aria-label="ANSI pressure class"
                        value={selectedNode.ansiClass || '150#'}
                        onChange={(e) =>
                          updateNodeProps(selectedNode.id, {
                            ansiClass: e.target.value,
                            sublabel: `${
                              selectedNode.sizeOption || `${selectedNode.nominalSize}"`
                            } ${e.target.value} ${
                              isPurgeNode ? 'Purging Point' : 'Offtake Point'
                            }`,
                          })
                        }
                        className="bg-surface-container-low border border-outline rounded-xs pl-2.5 pr-8 py-1 font-mono text-mono-sm text-on-surface focus:border-primary focus:ring-0"
                      >
                        {ANSI_CLASSES.map((cls) => (
                          <option key={cls} value={cls}>
                            ANSI {cls}
                          </option>
                        ))}
                      </select>
                    </label>

                    {/* Purging Point OLET Type Selector & Auto-BOM Summary */}
                    {isPurgeNode && (
                      <div className="flex flex-col gap-xs">
                        <label className="flex flex-col gap-xs">
                          <span className="font-label text-label-sm uppercase text-on-surface-variant">
                            OLET Type
                          </span>
                          <select
                            aria-label="Purging point OLET type"
                            value={normalizeOletType(selectedNode.oletType)}
                            onChange={(e) =>
                              updateNodeProps(selectedNode.id, { oletType: e.target.value })
                            }
                            className="bg-surface-container-low border border-outline rounded-xs pl-2.5 pr-8 py-1 font-mono text-mono-sm text-on-surface focus:border-primary focus:ring-0"
                          >
                            {OLET_TYPES.map((o) => (
                              <option key={o.value} value={o.value}>
                                {o.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <p className="font-mono text-[11px] text-on-surface-variant bg-surface-container-low border border-outline rounded-xs px-sm py-xs">
                          Auto-BOM: {selectedNode.sizeOption || `${selectedNode.nominalSize}"`}{' '}
                          {normalizeOletType(selectedNode.oletType)}, Nipple, 1&quot; &amp; 2&quot;{' '}
                          {selectedNode.ansiClass || '150#'} Flanges, 2&quot; 90° Elbow
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Combined Regulator with SSV Dedicated Controls */}
                {selectedNode.type === 'reg_ssv' && (() => {
                  const nodeSetP =
                    selectedNode.setpointPsig !== undefined
                      ? Number(selectedNode.setpointPsig)
                      : sim.setpoint;
                  const nodeTripP =
                    selectedNode.tripLimitPsig !== undefined
                      ? Number(selectedNode.tripLimitPsig)
                      : sim.tripLimit;
                  const isNodeTripped =
                    Boolean(selectedNode.ssvTripped) ||
                    nodeSetP >= nodeTripP ||
                    Boolean(nodeSt?.tripped);
                  return (
                    <div className="flex flex-col gap-md pt-sm border-t border-outline">
                      <div className="flex items-center justify-between">
                        <span className="font-label text-label-md text-on-surface">
                          Unit SSV Interlock
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const nextTripped = !isNodeTripped;
                            updateNodeProps(selectedNode.id, {
                              ssvTripped: nextTripped,
                              setpointPsig:
                                !nextTripped && nodeSetP >= nodeTripP
                                  ? Math.max(5, nodeTripP - 5)
                                  : nodeSetP,
                            });
                          }}
                          className={`px-md py-xs rounded-full font-label text-label-sm border border-outline transition-colors ${
                            isNodeTripped
                              ? 'bg-error-container text-on-error-container'
                              : 'bg-secondary-container text-on-secondary-container'
                          }`}
                        >
                          {isNodeTripped ? 'RESET SSV (TRIPPED)' : 'ARMED'}
                        </button>
                      </div>

                      <label className="flex flex-col gap-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-label text-label-sm text-on-surface">
                            Setpoint Pressure (psig)
                          </span>
                          <input
                            type="number"
                            min="1"
                            max="100"
                            value={nodeSetP}
                            onChange={(e) => {
                              const val = Math.max(1, Number(e.target.value) || 0);
                              updateNodeProps(selectedNode.id, { setpointPsig: val });
                            }}
                            className="w-16 bg-surface-container-low border border-outline rounded-xs px-xs py-0.5 font-mono text-mono-sm text-primary text-right tabular-nums focus:border-primary focus:ring-0"
                          />
                        </div>
                        <input
                          type="range"
                          min="5"
                          max="40"
                          value={Math.min(40, Math.max(5, nodeSetP))}
                          onChange={(e) =>
                            updateNodeProps(selectedNode.id, {
                              setpointPsig: Number(e.target.value),
                            })
                          }
                          className="w-full accent-primary"
                        />
                      </label>

                      <label className="flex flex-col gap-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-label text-label-sm text-on-surface">
                            Overpressure Trip Limit (psig)
                          </span>
                          <input
                            type="number"
                            min="5"
                            max="120"
                            value={nodeTripP}
                            onChange={(e) => {
                              const val = Math.max(5, Number(e.target.value) || 0);
                              updateNodeProps(selectedNode.id, { tripLimitPsig: val });
                            }}
                            className="w-16 bg-surface-container-low border border-outline rounded-xs px-xs py-0.5 font-mono text-mono-sm text-error text-right tabular-nums focus:border-primary focus:ring-0"
                          />
                        </div>
                        <input
                          type="range"
                          min="10"
                          max="60"
                          value={Math.min(60, Math.max(10, nodeTripP))}
                          onChange={(e) =>
                            updateNodeProps(selectedNode.id, {
                              tripLimitPsig: Number(e.target.value),
                            })
                          }
                          className="w-full accent-error"
                        />
                      </label>
                    </div>
                  );
                })()}

                {/* Read-Only Automatic Check Valve Status Card (no manual override) */}
                {selectedNode.type === 'check_valve' && (() => {
                  const isBlocked = Boolean(nodeSt?.reverseBlocked);
                  const isAutoOpen =
                    simMode === 'running' && !isBlocked && (nodeSt?.flowStd ?? 0) > 0;
                  const pillText = isBlocked
                    ? 'BACKFLOW BLOCKED'
                    : isAutoOpen
                    ? 'AUTO-OPEN'
                    : 'SEALED';
                  const pillClasses = isBlocked
                    ? 'bg-error-container text-on-error-container border-error/40'
                    : isAutoOpen
                    ? 'bg-secondary-container text-on-secondary-container border-secondary/40'
                    : 'bg-surface-container text-on-surface-variant border-outline';
                  return (
                    <div className="bg-surface-container-low border border-outline rounded-sm p-sm flex flex-col gap-xs">
                      <div className="flex items-center justify-between gap-xs">
                        <span className="font-label text-label-sm uppercase text-on-surface-variant">
                          Auto Valve Status
                        </span>
                        <span
                          data-check-status-pill="true"
                          className={`px-sm py-0.5 rounded-full font-mono text-[11px] font-semibold border ${pillClasses}`}
                        >
                          {pillText}
                        </span>
                      </div>
                      <p className="font-body text-[11px] text-on-surface-variant leading-snug">
                        Automatic non-return valve (opens on forward flow, seals on reverse pressure)
                      </p>
                    </div>
                  );
                })()}

                {/* Context-Specific Selected Valve Control (BV, Globe Valve, Butterfly Valve) */}
                {((selectedNode.type === 'bv' && selectedNode.id !== 'bv-1') ||
                  selectedNode.type === 'globe_valve' ||
                  selectedNode.type === 'butterfly_valve') && (
                  <div className="bg-primary-container/60 border border-outline rounded-sm p-sm flex items-center justify-between">
                    <span className="font-label text-label-md text-on-surface">
                      {selectedNode.label} State
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleValve(selectedNode.id)}
                      className={`px-md py-xs rounded-full font-label text-label-sm border border-outline transition-colors ${
                        selectedNode.isOpen !== false
                          ? 'bg-secondary-container text-on-secondary-container'
                          : 'bg-error-container text-on-error-container'
                      }`}
                    >
                      {selectedNode.isOpen !== false ? 'OPEN' : 'CLOSED'}
                    </button>
                  </div>
                )}

                {/* Station Safety & Regulation Controls */}
                <div className="flex flex-col gap-md pt-sm border-t border-outline">
                  <div className="flex items-center justify-between">
                    <span className="font-label text-label-md text-on-surface">
                      Inlet Valve (BV-1)
                    </span>
                    <button
                      id="toggle-bv1"
                      type="button"
                      role="switch"
                      aria-checked={bv1Open}
                      onClick={() => bv1Node && toggleValve(bv1Node.id)}
                      className={`px-md py-xs rounded-full font-label text-label-sm border border-outline transition-colors ${
                        bv1Open
                          ? 'bg-secondary-container text-on-secondary-container'
                          : 'bg-surface-container text-on-surface-variant'
                      }`}
                    >
                      {bv1Open ? 'OPEN' : 'CLOSED'}
                    </button>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="font-label text-label-md text-on-surface">
                      SSV Interlock
                    </span>
                    <button
                      id="toggle-ssv"
                      type="button"
                      onClick={toggleSsv}
                      className={`px-md py-xs rounded-full font-label text-label-sm border border-outline transition-colors ${
                        physics.effectiveSsvTripped
                          ? 'bg-error-container text-on-error-container'
                          : 'bg-surface-container text-on-surface hover:bg-surface-container-high'
                      }`}
                    >
                      {physics.effectiveSsvTripped ? 'RESET SSV' : 'ARMED'}
                    </button>
                  </div>

                  <label className="flex flex-col gap-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-label text-label-md text-on-surface">
                        Setpoint Pressure
                      </span>
                      <span
                        id="val-setpoint"
                        className="font-mono text-mono-sm text-primary tabular-nums"
                      >
                        {sim.setpoint} psig
                      </span>
                    </div>
                    <input
                      id="slider-setpoint"
                      type="range"
                      min="5"
                      max="35"
                      value={sim.setpoint}
                      onChange={(e) =>
                        setSimField({ setpoint: Number(e.target.value) })
                      }
                      className="w-full accent-primary"
                    />
                  </label>

                  <label className="flex flex-col gap-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-label text-label-md text-on-surface">
                        Overpressure Trip Limit
                      </span>
                      <span
                        id="val-trip-limit"
                        className="font-mono text-mono-sm text-error tabular-nums"
                      >
                        {sim.tripLimit} psig
                      </span>
                    </div>
                    <input
                      id="slider-trip-limit"
                      type="range"
                      min="16"
                      max="40"
                      value={sim.tripLimit}
                      onChange={(e) =>
                        setSimField({ tripLimit: Number(e.target.value) })
                      }
                      className="w-full accent-error"
                    />
                  </label>
                </div>

                {/* Editable Tag, Size & Orientation (Rotate) */}
                <div className="flex flex-col gap-sm pt-sm border-t border-outline">
                  <label className="flex flex-col gap-xs">
                    <span className="font-label text-label-sm uppercase text-on-surface-variant">
                      Component Tag
                    </span>
                    <input
                      type="text"
                      value={selectedNode.label || ''}
                      onChange={(e) =>
                        updateNodeProps(selectedNode.id, { label: e.target.value })
                      }
                      className="bg-surface-container-low border border-outline rounded-xs px-sm py-xs font-mono text-mono-sm text-on-surface focus:border-primary focus:ring-0"
                    />
                  </label>

                  {/* Component Size Selector (non-PG components) */}
                  {selectedNode.type !== 'pg' &&
                    COMPONENT_SIZE_OPTIONS[selectedNode.type]?.length > 0 && (
                      <label className="flex flex-col gap-xs">
                        <span className="font-label text-label-sm uppercase text-on-surface-variant">
                          Component Size
                        </span>
                        <select
                          aria-label="Selected component size"
                          value={
                            selectedNode.sizeOption || `${selectedNode.nominalSize}"`
                          }
                          onChange={(e) => {
                            const opts = COMPONENT_SIZE_OPTIONS[selectedNode.type] || [];
                            const chosen = opts.find((o) => o.value === e.target.value);
                            if (!chosen) return;
                            const patch = {
                              nominalSize: chosen.nominalSize,
                              sizeOption: chosen.value,
                            };
                            if (chosen.gSize) patch.gSize = chosen.gSize;
                            if (chosen.maxScale) patch.maxScale = chosen.maxScale;
                            if (
                              selectedNode.type === 'reducer' ||
                              selectedNode.type === 'expander'
                            ) {
                              patch.label = chosen.value;
                            } else if (selectedNode.type === 'tm') {
                              patch.label = chosen.label;
                            } else if (
                              selectedNode.type === 'drs' ||
                              selectedNode.type === 'outlet'
                            ) {
                              patch.sublabel = chosen.sublabel;
                            } else if (
                              selectedNode.type === 'purging_point' ||
                              selectedNode.type === 'offtake_point'
                            ) {
                              const ansi = selectedNode.ansiClass || '150#';
                              patch.label = chosen.label;
                              patch.sublabel = `${chosen.value} ${ansi} ${
                                selectedNode.type === 'purging_point'
                                  ? 'Purging Point'
                                  : 'Offtake Point'
                              }`;
                            } else if (
                              selectedNode.type === 'reg' ||
                              selectedNode.type === 'reg_ssv'
                            ) {
                              const brand = getBrandById(
                                selectedNode.brandId || regulatorBrand
                              );
                              const catalogModel = brand.models.find(
                                (m) => m.size === Number(chosen.nominalSize)
                              );
                              const ansi = selectedNode.ansiClass || '150#';
                              patch.label = chosen.label;
                              patch.sublabel = `${chosen.value} ${ansi} ${brand.name}${
                                selectedNode.type === 'reg_ssv' ? ' Reg + SSV' : ''
                              }`;
                              patch.brandId = brand.id;
                              patch.brandName = brand.name;
                              patch.series = `${brand.name} (Pilot Operated)`;
                              patch.maxCg = catalogModel?.maxCg ?? null;
                              patch.ratedCg = catalogModel?.maxCg ?? null;
                              patch.modelC1 = catalogModel?.c1 ?? null;
                            } else if (
                              selectedNode.type === 'elbow' ||
                              selectedNode.type === 'tee'
                            ) {
                              const sch = selectedNode.schedule || 'Sch-40';
                              patch.label = chosen.label;
                              patch.sublabel = `${chosen.value} ${
                                selectedNode.type === 'elbow' ? '90° Elbow' : 'Equal Tee'
                              } (${sch})`;
                            } else if (
                              selectedNode.type === 'diaphragm_meter' ||
                              selectedNode.type === 'rotary_meter'
                            ) {
                              const rCfg = METER_RATING_OPTIONS[selectedNode.type];
                              const validR = rCfg?.bySize?.[chosen.value] || rCfg?.all || [];
                              const currR = selectedNode.gSize || selectedNode.rating;
                              const nextR = validR.includes(currR) ? currR : validR[0] || chosen.gSize;
                              const typeName =
                                selectedNode.type === 'diaphragm_meter' ? 'Diaphragm' : 'Rotary';
                              patch.gSize = nextR;
                              patch.rating = nextR;
                              patch.label = `${chosen.value} ${nextR} ${typeName}`;
                              patch.sublabel = `${chosen.value} ${nextR} ${typeName} Meter`;
                            } else if (
                              selectedNode.type === 'bv' ||
                              selectedNode.type === 'check_valve' ||
                              selectedNode.type === 'globe_valve' ||
                              selectedNode.type === 'butterfly_valve' ||
                              selectedNode.type === 'fs' ||
                              selectedNode.type === 'ssv' ||
                              selectedNode.type === 'rv' ||
                              selectedNode.type === 'ij' ||
                              selectedNode.type === 'dgf'
                            ) {
                              patch.label = chosen.label;
                              patch.sublabel = chosen.sublabel;
                            }
                            updateNodeProps(selectedNode.id, patch);
                          }}
                          className="bg-surface-container-low border border-outline rounded-xs pl-2.5 pr-8 py-1 font-mono text-mono-sm text-on-surface focus:border-primary focus:ring-0"
                        >
                          {COMPONENT_SIZE_OPTIONS[selectedNode.type].map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.value}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}

                  {/* Meter G-Rating Selector for Diaphragm & Rotary Meters */}
                  {(selectedNode.type === 'diaphragm_meter' ||
                    selectedNode.type === 'rotary_meter') && (() => {
                    const rCfg = METER_RATING_OPTIONS[selectedNode.type];
                    const szText =
                      selectedNode.sizeOption ||
                      (Math.abs(Number(selectedNode.nominalSize) - 0.75) < 0.01
                        ? '3/4"'
                        : `${selectedNode.nominalSize || 1}"`);
                    const ratings = rCfg?.all || [];
                    const currR = selectedNode.gSize || selectedNode.rating || ratings[0];
                    const typeName =
                      selectedNode.type === 'diaphragm_meter' ? 'Diaphragm' : 'Rotary';
                    return (
                      <label className="flex flex-col gap-xs">
                        <span className="font-label text-label-sm uppercase text-on-surface-variant">
                          Meter G-Rating
                        </span>
                        <select
                          aria-label="Meter G-rating"
                          value={currR}
                          onChange={(e) => {
                            const nextR = e.target.value;
                            updateNodeProps(selectedNode.id, {
                              gSize: nextR,
                              rating: nextR,
                              label: `${szText} ${nextR} ${typeName}`,
                              sublabel: `${szText} ${nextR} ${typeName} Meter`,
                            });
                          }}
                          className="bg-surface-container-low border border-outline rounded-xs pl-2.5 pr-8 py-1 font-mono text-mono-sm text-on-surface focus:border-primary focus:ring-0"
                        >
                          {ratings.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      </label>
                    );
                  })()}

                  {/* Pipe Schedule Selector for 90° Elbow & Tee */}
                  {(selectedNode.type === 'elbow' || selectedNode.type === 'tee') && (
                    <label className="flex flex-col gap-xs">
                      <span className="font-label text-label-sm uppercase text-on-surface-variant">
                        Pipe Schedule
                      </span>
                      <select
                        aria-label="Pipe fitting schedule"
                        value={selectedNode.schedule || 'Sch-40'}
                        onChange={(e) => {
                          const sch = e.target.value;
                          const sz = selectedNode.sizeOption || `${selectedNode.nominalSize || 6}"`;
                          updateNodeProps(selectedNode.id, {
                            schedule: sch,
                            sublabel: `${sz} ${
                              selectedNode.type === 'elbow' ? '90° Elbow' : 'Equal Tee'
                            } (${sch})`,
                          });
                        }}
                        className="bg-surface-container-low border border-outline rounded-xs pl-2.5 pr-8 py-1 font-mono text-mono-sm text-on-surface focus:border-primary focus:ring-0"
                      >
                        <option value="Sch-40">Sch-40 (Standard)</option>
                        <option value="Sch-80">Sch-80 (Extra Strong)</option>
                      </select>
                    </label>
                  )}

                  {/* Pressure Gauge (PG) Specific Controls: Size, OLET, Host Pipe Dia & Dial Range */}
                  {selectedNode.type === 'pg' && (() => {
                    const pgSize = normalizePgSize(selectedNode);
                    const pgOlet = normalizeOletType(selectedNode.oletType);
                    const autoHostDia = detectHostPipeDiaForPg(
                      { ...selectedNode, hostPipeDia: null },
                      sim.edges,
                      nodeMap
                    );
                    const effectiveHostDia = selectedNode.hostPipeDia || autoHostDia;

                    return (
                      <div className="flex flex-col gap-sm">
                        <div className="grid grid-cols-2 gap-xs">
                          <label className="flex flex-col gap-xs">
                            <span className="font-label text-label-sm uppercase text-on-surface-variant">
                              PG Size
                            </span>
                            <select
                              aria-label="Pressure gauge size"
                              value={pgSize}
                              onChange={(e) =>
                                updateNodeProps(selectedNode.id, {
                                  pgSize: e.target.value,
                                  sizeOption: e.target.value,
                                  label: `PG (${e.target.value})`,
                                })
                              }
                              className="bg-surface-container-low border border-outline rounded-xs pl-2.5 pr-8 py-1 font-mono text-mono-sm text-on-surface focus:border-primary focus:ring-0"
                            >
                              {SMALL_BRANCH_SIZES.map((sz) => (
                                <option key={sz} value={sz}>
                                  {sz}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className="flex flex-col gap-xs">
                            <span className="font-label text-label-sm uppercase text-on-surface-variant">
                              OLET Type
                            </span>
                            <select
                              aria-label="Pressure gauge OLET type"
                              value={pgOlet}
                              onChange={(e) =>
                                updateNodeProps(selectedNode.id, {
                                  oletType: e.target.value,
                                })
                              }
                              className="bg-surface-container-low border border-outline rounded-xs pl-2.5 pr-8 py-1 font-mono text-mono-sm text-on-surface focus:border-primary focus:ring-0"
                            >
                              {OLET_TYPES.map((o) => (
                                <option key={o.value} value={o.value}>
                                  {o.value}
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>

                        <label className="flex flex-col gap-xs">
                          <span className="font-label text-label-sm uppercase text-on-surface-variant">
                            Host Pipe Diameter
                          </span>
                          <select
                            aria-label="Host pipe diameter"
                            value={selectedNode.hostPipeDia || '__auto__'}
                            onChange={(e) =>
                              updateNodeProps(selectedNode.id, {
                                hostPipeDia:
                                  e.target.value === '__auto__' ? null : e.target.value,
                              })
                            }
                            className="bg-surface-container-low border border-outline rounded-xs pl-2.5 pr-8 py-1 font-mono text-mono-sm text-on-surface focus:border-primary focus:ring-0"
                          >
                            <option value="__auto__">Auto ({autoHostDia})</option>
                            {HOST_PIPE_DIAS.map((dia) => (
                              <option key={dia} value={dia}>
                                {dia}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="flex flex-col gap-xs">
                          <span className="font-label text-label-sm uppercase text-on-surface-variant">
                            Dial Scale Range
                          </span>
                          <select
                            aria-label="Pressure gauge scale range"
                            value={Number(selectedNode.maxScale) || 100}
                            onChange={(e) =>
                              updateNodeProps(selectedNode.id, {
                                maxScale: Number(e.target.value),
                              })
                            }
                            className="bg-surface-container-low border border-outline rounded-xs pl-2.5 pr-8 py-1 font-mono text-mono-sm text-on-surface focus:border-primary focus:ring-0"
                          >
                            {PG_SCALE_OPTIONS.map((sc) => (
                              <option key={sc} value={sc}>
                                0–{sc} psig
                              </option>
                            ))}
                          </select>
                        </label>

                        <p className="font-mono text-[11px] text-on-surface-variant bg-surface-container-low border border-outline rounded-xs px-sm py-xs">
                          Auto-BOM: {pgSize} x {effectiveHostDia} {pgOlet} &amp; Nipple
                        </p>
                      </div>
                    );
                  })()}

                  {/* ANSI Class Rating Selector for all physical flanged components */}
                  {!isBranchValveNode &&
                    [
                      'ij',
                      'bv',
                      'check_valve',
                      'globe_valve',
                      'butterfly_valve',
                      'fs',
                      'dgf',
                      'ssv',
                      'reg',
                      'reg_ssv',
                      'rv',
                      'tm',
                      'diaphragm_meter',
                      'rotary_meter',
                    ].includes(selectedNode.type) && (
                      <label className="flex flex-col gap-xs">
                        <span className="font-label text-label-sm uppercase text-on-surface-variant">
                          ANSI Pressure Class
                        </span>
                        <select
                          aria-label="Component ANSI class"
                          value={selectedNode.ansiClass || '150#'}
                          onChange={(e) =>
                            updateNodeProps(selectedNode.id, {
                              ansiClass: e.target.value,
                            })
                          }
                          className="bg-surface-container-low border border-outline rounded-xs pl-2.5 pr-8 py-1 font-mono text-mono-sm text-on-surface focus:border-primary focus:ring-0"
                        >
                          {ANSI_CLASSES.map((cls) => (
                            <option key={cls} value={cls}>
                              ANSI {cls}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}

                  {/* Relief Valve (RV) OLET Type Selector & Auto-BOM Summary */}
                  {selectedNode.type === 'rv' && (
                    <div className="flex flex-col gap-xs">
                      <label className="flex flex-col gap-xs">
                        <span className="font-label text-label-sm uppercase text-on-surface-variant">
                          OLET Type
                        </span>
                        <select
                          aria-label="Relief valve OLET type"
                          value={normalizeOletType(selectedNode.oletType)}
                          onChange={(e) =>
                            updateNodeProps(selectedNode.id, { oletType: e.target.value })
                          }
                          className="bg-surface-container-low border border-outline rounded-xs pl-2.5 pr-8 py-1 font-mono text-mono-sm text-on-surface focus:border-primary focus:ring-0"
                        >
                          {OLET_TYPES.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <p className="font-mono text-[11px] text-on-surface-variant bg-surface-container-low border border-outline rounded-xs px-sm py-xs">
                        Auto-BOM: {selectedNode.sizeOption || `${selectedNode.nominalSize || 1}"`}{' '}
                        {normalizeOletType(selectedNode.oletType)}, Nipple, 1&quot; &amp; 2&quot;{' '}
                        {selectedNode.ansiClass || '150#'} Flanges, 2&quot; 90° Elbow
                      </p>
                    </div>
                  )}

                  {/* Flanged vs. Non-Flanged Toggle for BV, FS, DGF, Turbine Meter, SSV, Pilot Reg, Reg+SSV */}
                  {FLANGEABLE_NODE_TYPES.has(selectedNode.type) && (() => {
                    const withFlange =
                      typeof selectedNode.withFlange === 'boolean'
                        ? selectedNode.withFlange
                        : selectedNode.type === 'diaphragm_meter'
                        ? (Number(selectedNode.nominalSize) || 1) >= 2
                        : true;
                    const compSize =
                      selectedNode.sizeOption || `${selectedNode.nominalSize || 4}"`;
                    const compAnsi = selectedNode.ansiClass || '150#';
                    return (
                      <div className="bg-surface-container-low border border-outline rounded-xs p-sm flex flex-col gap-1">
                        <label className="inline-flex items-center gap-sm cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={withFlange}
                            onChange={(e) =>
                              updateNodeProps(selectedNode.id, {
                                withFlange: e.target.checked,
                              })
                            }
                            className="rounded-xs border-outline text-primary focus:ring-0"
                          />
                          <span className="font-label text-label-md text-on-surface">
                            With Flange
                          </span>
                        </label>
                        <span className="font-mono text-[11px] text-on-surface-variant pl-6">
                          {withFlange
                            ? `Adds 2× ${compSize} ${compAnsi} RF Flanges to BOM`
                            : 'Without Flange (Welded / Threaded) — 0 flanges'}
                        </span>
                      </div>
                    );
                  })()}

                  {/* Rotation / Flip Controls (turns Reducer <-> Expander & fits vertical lines) */}
                  <div className="flex flex-col gap-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-label text-label-sm uppercase text-on-surface-variant">
                        Orientation / Rotate
                      </span>
                      <span className="font-mono text-mono-sm text-primary tabular-nums">
                        {Number(selectedNode.rotation) || 0}°
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-xs">
                      <button
                        type="button"
                        onClick={() => rotateNode(selectedNode.id, -90)}
                        className="inline-flex items-center justify-center gap-xs px-xs py-xs rounded-xs bg-surface-container-low border border-outline hover:border-primary hover:bg-primary-container font-label text-label-sm text-on-surface transition-colors"
                      >
                        <span className="material-symbols-outlined text-body-md">
                          rotate_left
                        </span>
                        -90°
                      </button>
                      <button
                        type="button"
                        onClick={() => rotateNode(selectedNode.id, 90)}
                        className="inline-flex items-center justify-center gap-xs px-xs py-xs rounded-xs bg-surface-container-low border border-outline hover:border-primary hover:bg-primary-container font-label text-label-sm text-on-surface transition-colors"
                      >
                        <span className="material-symbols-outlined text-body-md">
                          rotate_right
                        </span>
                        +90°
                      </button>
                      <button
                        type="button"
                        onClick={() => rotateNode(selectedNode.id, 180)}
                        title="Flip 180° (Reducer ↔ Expander)"
                        className="inline-flex items-center justify-center gap-xs px-xs py-xs rounded-xs bg-surface-container-low border border-outline hover:border-primary hover:bg-primary-container font-label text-label-sm text-on-surface transition-colors"
                      >
                        <span className="material-symbols-outlined text-body-md">
                          flip
                        </span>
                        180°
                      </button>
                    </div>
                    {selectedNode.type === 'check_valve' && (
                      <button
                        type="button"
                        onClick={() => rotateNode(selectedNode.id, 180)}
                        title="Reverse permitted non-return flow direction by 180°"
                        className="w-full inline-flex items-center justify-center gap-xs px-sm py-xs rounded-xs bg-primary-container/70 border border-primary/40 hover:bg-primary hover:text-on-primary font-label text-label-sm text-on-primary-container transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-body-md">
                          swap_horiz
                        </span>
                        Flip Flow Direction (180°)
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Bottom Duplicate & Delete Actions */}
              <div className="p-lg border-t border-outline grid grid-cols-2 gap-xs shrink-0">
                <button
                  type="button"
                  onClick={() => duplicateSelection([selectedNode.id], { x: 40, y: 40 })}
                  title="Duplicate component (Ctrl+D or Alt+Drag)"
                  className="inline-flex items-center justify-center gap-xs px-sm py-sm rounded-sm bg-primary-container text-on-primary-container border border-primary/40 hover:bg-primary hover:text-on-primary transition-colors duration-state-change"
                >
                  <span
                    className="material-symbols-outlined text-body-lg"
                    aria-hidden="true"
                  >
                    content_copy
                  </span>
                  <span className="font-label text-label-sm">Duplicate</span>
                </button>
                <button
                  type="button"
                  onClick={() => deleteNode(selectedNode.id)}
                  className="inline-flex items-center justify-center gap-xs px-sm py-sm rounded-sm bg-error-container text-on-error-container border border-outline hover:bg-error hover:text-on-error transition-colors duration-state-change"
                >
                  <span
                    className="material-symbols-outlined text-body-lg"
                    aria-hidden="true"
                  >
                    delete
                  </span>
                  <span className="font-label text-label-sm">Delete</span>
                </button>
              </div>
            </>
          ) : (
            <div className="p-lg text-center text-on-surface-variant font-body text-body-sm">
              Select a component on the P&amp;ID canvas to inspect live telemetry.
            </div>
          )}
        </div>
      ) : (
        /* Tab Panel 2: Strictly Canvas-Driven Live Materials List + Manual Custom BOM Entries */
        <div
          id="right-panel-materials"
          role="tabpanel"
          className="flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          {/* Pinned Top Controls (Never scrolls out of view) */}
          <div className="shrink-0 px-md pt-sm pb-sm border-b border-outline bg-surface flex flex-col gap-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-xs">
                <span
                  className="material-symbols-outlined text-headline-md text-primary"
                  aria-hidden="true"
                >
                  inventory_2
                </span>
                <h2 className="font-headline text-headline-md text-on-surface">
                  Materials List
                </h2>
              </div>
              <span className="font-mono text-mono-sm text-on-surface-variant">
                Live Canvas
              </span>
            </div>

            {canvasBom.items.length > 0 && (
              <div className="bg-surface-container-low border border-outline rounded-sm p-xs flex flex-col gap-xs">
                <div className="flex items-center justify-between gap-xs">
                  <span className="font-mono text-[11px] text-on-surface-variant">
                    Total: {canvasBom.uniqueCount} items
                  </span>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-primary-container text-on-primary-container font-mono text-[11px] font-semibold">
                    In PDF: {page1Fit.selectedCount} / {canvasBom.uniqueCount}
                  </span>
                </div>

                {canvasBom.totalExtraQty > 0 && (
                  <div className="flex items-center justify-between gap-xs">
                    <span
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 font-mono text-[11px] font-semibold"
                      title={`${canvasBom.adjustedCount} row(s) include manually added safety/spare units`}
                    >
                      <span className="material-symbols-outlined text-[13px] leading-none">
                        add_box
                      </span>
                      +{canvasBom.totalExtraQty} Extra
                    </span>
                    <button
                      type="button"
                      onClick={resetAllBomExtraQtys}
                      title="Revert all safety/spare adjustments back to exact canvas quantities"
                      className="inline-flex items-center gap-0.5 font-label text-[11px] text-amber-800 hover:text-amber-950 hover:underline"
                    >
                      <span className="material-symbols-outlined text-[13px] leading-none">
                        restart_alt
                      </span>
                      Reset Extras
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-xs">
                  <button
                    type="button"
                    onClick={() =>
                      setPdfBomKeys(getMajorOnlyBomKeys(canvasBom.items))
                    }
                    title="Select core major equipment & manual items (excludes auto flanges, OLETs, nipples, elbows)"
                    className="px-xs py-1 rounded-xs bg-surface border border-outline hover:border-primary hover:bg-primary-container/50 font-label text-[11px] text-on-surface transition-colors"
                  >
                    Major Only
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPdfBomKeys(canvasBom.items.map((i) => i.key))
                    }
                    title="Include all items on Page 1 BOM"
                    className="px-xs py-1 rounded-xs bg-surface border border-outline hover:border-primary hover:bg-primary-container/50 font-label text-[11px] text-on-surface transition-colors"
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => setPdfBomKeys([])}
                    title="Uncheck all items from Page 1 BOM"
                    className="px-xs py-1 rounded-xs bg-surface border border-outline hover:border-error hover:bg-error-container/50 font-label text-[11px] text-on-surface transition-colors"
                  >
                    Clear
                  </button>
                </div>

                {/* Live PDF Page-1 Fit Indicator */}
                {page1Fit.selectedCount === 0 ? (
                  <div className="flex items-center gap-xs px-xs py-1 rounded-xs bg-surface-container text-on-surface-variant font-body text-[11px]">
                    <span className="material-symbols-outlined text-body-sm shrink-0">
                      info
                    </span>
                    <span>No Page 1 items — Full BOM will print on Page 2</span>
                  </div>
                ) : page1Fit.fitsCleanly ? (
                  <div className="flex items-center gap-xs px-xs py-1 rounded-xs bg-secondary-container text-on-secondary-container font-body text-[11px]">
                    <span className="material-symbols-outlined text-body-sm shrink-0">
                      check_circle
                    </span>
                    <span>Fits cleanly on Page 1 BOM</span>
                  </div>
                ) : (
                  <div className="flex items-start gap-xs px-xs py-1 rounded-xs bg-tertiary-container text-on-tertiary-container font-body text-[11px]">
                    <span className="material-symbols-outlined text-body-sm shrink-0 mt-0.5">
                      warning
                    </span>
                    <span>
                      May overflow Page 1 — uncheck minor items or use Full Report (Page 2)
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Single Smooth Scrollable BOM List Area (Zero double scrollbars, zero row clipping) */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain thin-scrollbar px-3 py-2 space-y-2">
            {canvasBom.items.length === 0 ? (
              <div className="flex flex-col items-center justify-center text-center p-lg gap-sm bg-surface-container-low border border-dashed border-outline rounded-sm">
                <span
                  className="material-symbols-outlined text-display-md text-muted"
                  aria-hidden="true"
                >
                  inventory_2
                </span>
                <p className="font-label text-label-md text-on-surface">
                  No components placed yet
                </p>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Drag items onto the canvas or add custom pipe lengths below.
                </p>
              </div>
            ) : (
              <>
                <ul className="divide-y divide-outline border border-outline rounded-sm bg-surface">
                  {canvasBom.items.map((item) => {
                    const isChecked = selectedBomKeySet.has(item.key);
                    const isAdjusted = item.extraQty > 0;
                    const isEditing = editingQtyKey === item.key;
                    return (
                      <li
                        key={item.key}
                        className={`flex items-start gap-xs px-sm py-sm transition-all ${
                          isAdjusted
                            ? 'border-l-2 border-l-amber-400 bg-amber-50/25 hover:bg-amber-50/60'
                            : item.isCustom
                            ? 'border-l-2 border-l-indigo-300 bg-indigo-50/20 hover:bg-indigo-50/50'
                            : 'border-l-2 border-l-transparent hover:bg-primary-container/40'
                        } ${isChecked ? '' : 'opacity-65'}`}
                      >
                        <label
                          className="pt-0.5 shrink-0 cursor-pointer flex items-center"
                          title={
                            isChecked
                              ? 'Included in Page 1 Major Components BOM (click to exclude)'
                              : 'Full report only (Page 2+) — click to include on Page 1'
                          }
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() =>
                              togglePdfBomKey(item.key, canvasBom.items)
                            }
                            aria-label={`Include ${item.name} in Page 1 PDF BOM`}
                            className="rounded-xs border-outline text-primary focus:ring-0 cursor-pointer"
                          />
                        </label>

                        <button
                          type="button"
                          onClick={() => {
                            if (!item.isCustom) {
                              flashBomHighlight(item.nodeIds, item.edgeIds);
                            }
                          }}
                          title={
                            item.isCustom
                              ? 'Manual custom BOM entry'
                              : 'Click to highlight matching components on canvas'
                          }
                          className={`flex-1 min-w-0 text-left ${
                            item.isCustom ? 'cursor-default' : 'cursor-pointer'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-xs flex-wrap">
                              <p
                                className={`font-body text-body-sm break-words ${
                                  isChecked
                                    ? 'text-on-surface font-medium'
                                    : 'text-on-surface-variant'
                                }`}
                              >
                                <span className="font-mono text-on-surface-variant mr-xs">
                                  {item.itemNo}
                                </span>
                                {item.name}
                              </p>
                              {isChecked ? (
                                <span className="px-1 py-0.5 rounded-xs bg-primary-container text-on-primary-container font-mono text-[9px] leading-none font-semibold shrink-0">
                                  PDF
                                </span>
                              ) : (
                                <span className="px-1 py-0.5 rounded-xs bg-surface-container text-on-surface-variant font-mono text-[9px] leading-none shrink-0">
                                  Full report
                                </span>
                              )}
                              {item.isCustom && (
                                <span className="px-1 py-0.5 rounded-xs bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono text-[10px] leading-none font-semibold shrink-0">
                                  Manual
                                </span>
                              )}
                              {item.isAuto && (
                                <span className="px-1 py-0.5 rounded-xs bg-surface-container border border-outline font-mono text-[9px] leading-none text-on-surface-variant shrink-0">
                                  Auto
                                </span>
                              )}
                              {isAdjusted && (
                                <span className="px-1 py-0.5 rounded-xs bg-amber-100 text-amber-800 border border-amber-200 font-mono text-[10px] leading-none font-semibold shrink-0">
                                  +{item.extraQty} Extra
                                </span>
                              )}
                            </div>
                            <p className="font-mono text-[11px] text-on-surface-variant truncate">
                              {item.spec}
                            </p>
                          </div>
                        </button>

                        {/* Compact Inline Quantity Stepper (+ Delete button for Manual Custom Items) */}
                        <div
                          className="shrink-0 flex flex-col items-end gap-0.5"
                          onClick={(e) => e.stopPropagation()}
                          onPointerDown={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-0.5">
                            <div
                              className={`inline-flex items-center rounded-xs border overflow-hidden ${
                                isAdjusted
                                  ? 'bg-amber-50 border-amber-300 text-amber-900'
                                  : 'bg-surface-container border-outline text-on-surface'
                              }`}
                            >
                              <button
                                type="button"
                                disabled={!isAdjusted && !(item.isCustom && item.canvasQty > 1)}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (isAdjusted) {
                                    incrementBomExtraQty(item.key, -1);
                                  } else if (item.isCustom && item.canvasQty > 1) {
                                    updateCustomBomItem(item.id, {
                                      qty: Math.max(0.1, Number((item.canvasQty - 1).toFixed(2))),
                                    });
                                  }
                                }}
                                aria-label={`Decrease quantity for ${item.name}`}
                                title={
                                  isAdjusted
                                    ? 'Remove 1 spare unit'
                                    : item.isCustom
                                    ? 'Decrease manual item quantity by 1'
                                    : 'Cannot go below the canvas-required quantity'
                                }
                                className={`w-5 h-5 flex items-center justify-center font-mono text-[12px] leading-none transition-colors ${
                                  isAdjusted
                                    ? 'hover:bg-amber-100 text-amber-900'
                                    : item.isCustom && item.canvasQty > 1
                                    ? 'hover:bg-slate-100 text-on-surface-variant hover:text-on-surface'
                                    : 'text-muted cursor-not-allowed opacity-50'
                                }`}
                              >
                                &minus;
                              </button>
                              {isEditing ? (
                                <input
                                  type="number"
                                  autoFocus
                                  step="any"
                                  min={item.isCustom && !isAdjusted ? 0.1 : item.canvasQty}
                                  value={editingQtyVal}
                                  onChange={(e) => setEditingQtyVal(e.target.value)}
                                  onBlur={() => commitQtyEdit(item)}
                                  onKeyDown={(e) => {
                                    e.stopPropagation();
                                    if (e.key === 'Enter') commitQtyEdit(item);
                                    if (e.key === 'Escape') {
                                      setEditingQtyKey(null);
                                      setEditingQtyVal('');
                                    }
                                  }}
                                  aria-label={`Final order quantity for ${item.name}`}
                                  className="w-12 h-5 border-0 bg-surface px-1 py-0 font-mono text-[11px] text-center tabular-nums focus:ring-0"
                                />
                              ) : (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setEditingQtyKey(item.key);
                                    setEditingQtyVal(String(item.qty));
                                  }}
                                  title="Click to type the exact quantity"
                                  className={`px-1 h-5 min-w-[46px] font-mono text-[11px] tabular-nums whitespace-nowrap border-x ${
                                    isAdjusted
                                      ? 'border-amber-300 font-semibold'
                                      : 'border-outline'
                                  }`}
                                >
                                  {item.qty} {item.unit}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  incrementBomExtraQty(item.key, 1);
                                }}
                                aria-label={`Add 1 spare ${item.name}`}
                                title="Add 1 safety/spare unit"
                                className={`w-5 h-5 flex items-center justify-center font-mono text-[12px] leading-none transition-colors ${
                                  isAdjusted
                                    ? 'hover:bg-amber-100 text-amber-900'
                                    : 'hover:bg-slate-100 text-on-surface-variant hover:text-on-surface'
                                }`}
                              >
                                +
                              </button>
                            </div>

                            {item.isCustom && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  removeCustomBomItem(item.id);
                                }}
                                aria-label={`Delete manual item ${item.name}`}
                                title="Remove manual item"
                                className="w-5 h-5 rounded-xs flex items-center justify-center text-on-surface-variant hover:bg-error-container hover:text-on-error-container transition-colors"
                              >
                                <span className="material-symbols-outlined text-[14px] leading-none">
                                  close
                                </span>
                              </button>
                            )}
                          </div>

                          {isAdjusted && (
                            <div className="inline-flex items-center gap-0.5 font-mono text-[10px] text-amber-800 whitespace-nowrap">
                              <span>
                                Base: {item.canvasQty} + {item.extraQty} spare
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  resetBomExtraQty(item.key);
                                }}
                                aria-label={`Reset spare quantity for ${item.name}`}
                                title="Revert to base quantity"
                                className="w-4 h-4 rounded-xs flex items-center justify-center hover:bg-amber-100 text-amber-800"
                              >
                                &#8634;
                              </button>
                            </div>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>

                {canvasBom.boundaryCount > 0 && (
                  <p className="font-body text-[11px] text-on-surface-variant px-xs pb-xs">
                    Excludes {canvasBom.boundaryCount} virtual boundary{' '}
                    {canvasBom.boundaryCount === 1 ? 'tag' : 'tags'} (Inlet/Outlet
                    Sources). Click any canvas row to highlight it.
                  </p>
                )}
              </>
            )}
          </div>

          {/* Pinned Bottom: Manual Custom Component / Pipe Length Entry + Summary Footer */}
          <div className="shrink-0 border-t border-outline bg-surface-container-low flex flex-col">
            {/* Collapsible Manual Add Strip */}
            <div className="px-sm py-xs border-b border-outline/80 bg-surface">
              <button
                type="button"
                onClick={() => setCustomFormOpen((v) => !v)}
                className="w-full flex items-center justify-between gap-xs font-label text-[11px] text-on-surface hover:text-primary transition-colors"
              >
                <span className="inline-flex items-center gap-1">
                  <span className="material-symbols-outlined text-[14px] text-primary leading-none">
                    add_circle
                  </span>
                  <span>Add Custom Item / Pipe Length</span>
                </span>
                <span
                  className="material-symbols-outlined text-[16px] text-on-surface-variant transition-transform"
                  style={{ transform: customFormOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}
                >
                  expand_more
                </span>
              </button>

              {customFormOpen && (
                <form
                  onSubmit={handleAddCustomItem}
                  className="mt-xs flex flex-col gap-xs"
                >
                  <input
                    id="custom-bom-desc"
                    type="text"
                    value={customDesc}
                    onChange={(e) => setCustomDesc(e.target.value)}
                    placeholder='e.g. 6" API 5L Gr-B Line Pipe (Sch-40)...'
                    className="w-full bg-surface-container-low border border-outline rounded-xs px-xs py-1 font-body text-[11px] text-on-surface placeholder:text-muted focus:border-primary focus:bg-surface focus:ring-0"
                  />
                  <div className="flex items-center gap-1">
                    <input
                      id="custom-bom-qty"
                      type="number"
                      min="0.1"
                      step="any"
                      value={customQty}
                      onChange={(e) => setCustomQty(e.target.value)}
                      aria-label="Custom item quantity"
                      title="Quantity"
                      className="w-14 bg-surface-container-low border border-outline rounded-xs px-1.5 py-1 font-mono text-[11px] text-on-surface tabular-nums focus:border-primary focus:bg-surface focus:ring-0"
                    />
                    <select
                      id="custom-bom-unit"
                      aria-label="Custom item unit"
                      value={customUnit}
                      onChange={(e) => setCustomUnit(e.target.value)}
                      className="w-[74px] bg-surface-container-low border border-outline rounded-xs pl-1.5 pr-6 py-1 font-mono text-[11px] text-on-surface focus:border-primary focus:ring-0"
                    >
                      {CUSTOM_BOM_UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                    <select
                      id="custom-bom-category"
                      aria-label="Custom item category"
                      value={customCategory}
                      onChange={(e) => setCustomCategory(e.target.value)}
                      className="flex-1 min-w-0 bg-surface-container-low border border-outline rounded-xs pl-1.5 pr-6 py-1 font-body text-[11px] text-on-surface focus:border-primary focus:ring-0"
                    >
                      {CUSTOM_BOM_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      disabled={!customDesc.trim()}
                      className={`px-2 py-1 rounded-xs font-label text-[11px] font-semibold shrink-0 transition-colors ${
                        customDesc.trim()
                          ? 'bg-blue-600 text-white hover:bg-blue-700'
                          : 'bg-surface-container text-muted cursor-not-allowed'
                      }`}
                    >
                      + Add
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Live BOM Summary Footer + Quick Excel Export */}
            <div className="px-sm py-xs flex flex-col gap-1">
              <div className="flex items-start justify-between gap-xs font-mono text-[11px] text-on-surface">
                <span>System Total: {canvasBom.uniqueCount} Unique</span>
                {canvasBom.totalExtraQty > 0 ? (
                  <span className="text-right">
                    <span className="font-semibold text-amber-900">
                      {canvasBom.totalFinalQty} Nos.
                    </span>
                    <span className="block text-[10px] text-amber-800">
                      (Base {canvasBom.totalCanvasQty} + {canvasBom.totalExtraQty} extra)
                    </span>
                  </span>
                ) : (
                  <span>{canvasBom.totalQty} Total</span>
                )}
              </div>
              <div className="flex items-center justify-between font-mono text-[11px] text-on-primary-container">
                <span>Page 1 Major BOM:</span>
                <span className="font-semibold">{page1Fit.selectedCount} Selected</span>
              </div>
              <button
                type="button"
                disabled={canvasBom.items.length === 0}
                onClick={() =>
                  exportCanvasBomToExcel(projectTitle, canvasBom.items, selectedBomKeySet)
                }
                className={`mt-0.5 w-full inline-flex items-center justify-center gap-xs px-md py-1 rounded-sm font-label text-label-sm border transition-colors ${
                  canvasBom.items.length === 0
                    ? 'bg-surface-container text-muted border-outline cursor-not-allowed'
                    : 'bg-surface text-on-surface border-outline hover:border-primary hover:bg-primary-container'
                }`}
              >
                <span className="material-symbols-outlined text-body-md text-secondary">
                  table_view
                </span>
                Export BOM (Excel)
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}

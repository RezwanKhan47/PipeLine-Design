import React, { useMemo } from 'react';
import { useCmsStore } from '../../store/useCmsStore';
import { COMPONENT_SIZE_OPTIONS } from './ComponentPalette';
import { aggregateCanvasBom } from '../../engine/canvasBomAggregator';
import { exportCanvasBomToExcel } from '../../simulator/exporters';

const NODE_TYPE_META = {
  drs: { icon: 'gas_meter', subtitle: 'Inlet Gas Source' },
  ij: { icon: 'electrical_services', subtitle: 'Cathodic Isolation Joint' },
  pg: { icon: 'speed', subtitle: 'Bourdon Pressure Gauge' },
  bv: { icon: 'valve', subtitle: 'Full-Bore Isolation Ball Valve' },
  fs: { icon: 'filter_list', subtitle: 'Flanged Filter Separator' },
  dgf: { icon: 'filter_alt', subtitle: '5-Micron Dry Gas Filtration' },
  reducer: { icon: 'compress', subtitle: 'Reducer / Expander (Rotatable)' },
  expander: { icon: 'expand', subtitle: 'Reducer / Expander (Rotatable)' },
  ssv: { icon: 'security', subtitle: 'Overpressure Safety Shut-off' },
  reg: { icon: 'tune', subtitle: 'Active Pressure Control' },
  rv: { icon: 'air', subtitle: 'Token Overpressure Relief' },
  tee: { icon: 'call_split', subtitle: 'Header Distribution Manifold' },
  tm: { icon: 'cyclone', subtitle: 'Turbine Meter with EVC' },
  outlet: { icon: 'output', subtitle: 'Outlet Delivery Source' },
  purging_point: { icon: 'air', subtitle: 'Maintenance Vent & Purge Assembly' },
  offtake_point: { icon: 'fork_right', subtitle: 'Future / Secondary Branch Connection' },
};

const ANSI_CLASSES = ['150#', '300#', '600#'];

export default function RightSidebar({ physics }) {
  const projectTitle = useCmsStore((s) => s.projectTitle);
  const sim = useCmsStore((s) => s.sim);
  const cmsClass = useCmsStore((s) => s.calcResults.cmsClass);
  const sensingLineFactor = useCmsStore(
    (s) => s.calcResults?.regulatorSizing?.sensingLineFactor || 10
  );
  const sensingLineInches = useCmsStore(
    (s) => s.calcResults?.regulatorSizing?.sensingLineInches || 60
  );
  const flashBomHighlight = useCmsStore((s) => s.flashBomHighlight);

  const canvasBom = useMemo(
    () => aggregateCanvasBom(sim.nodes, sim.edges, sensingLineFactor),
    [sim.nodes, sim.edges, sensingLineFactor]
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
    if (selectedNode?.type === 'bv' && selectedNode.isOpen === false) {
      return {
        bg: 'bg-surface-container text-on-surface-variant',
        dot: 'bg-process-closed',
        text: 'Valve Closed',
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
      style={{ width: '280px' }}
      className="shrink-0 bg-surface border-l border-outline flex flex-col justify-between"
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
          className="flex-1 flex flex-col justify-between min-h-0"
        >
          {selectedEdge ? (
            /* Wire Properties Inspector */
            <>
              <div className="p-lg flex flex-col gap-lg overflow-y-auto">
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
                      {edgeFromNode?.label || selectedEdge.from} →{' '}
                      {edgeToNode?.label || selectedEdge.to}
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
                      {selectedEdge.pipeSizeInch || selectedEdge.nominalSize || 4}&quot;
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

                {/* Sensing Line Label Controls */}
                {(selectedEdge.wireType === 'sensing' || selectedEdge.kind === 'sensing') && (
                  <div className="flex flex-col gap-sm pt-sm border-t border-outline">
                    <div className="flex items-center justify-between">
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
                      ].map(
                        (presetLabel) => (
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
                        )
                      )}
                    </div>
                  </div>
                )}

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
              <div className="p-lg flex flex-col gap-lg overflow-y-auto">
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
                      Drag any selected item to move all together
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

              <div className="p-lg border-t border-outline">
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
              <div className="p-lg flex flex-col gap-lg overflow-y-auto">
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
                        {selectedNode.type === 'reg'
                          ? selectedNode.series || meta.subtitle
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
                  </div>
                )}

                {/* Context-Specific Selected Valve Control */}
                {selectedNode.type === 'bv' && selectedNode.id !== 'bv-1' && (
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

                  {/* Component Size Selector */}
                  {COMPONENT_SIZE_OPTIONS[selectedNode.type]?.length > 0 && (
                    <label className="flex flex-col gap-xs">
                      <span className="font-label text-label-sm uppercase text-on-surface-variant">
                        Component Size
                      </span>
                      <select
                        aria-label="Selected component size"
                        value={
                          selectedNode.sizeOption ||
                          (selectedNode.type === 'pg' && selectedNode.maxScale
                            ? `${selectedNode.maxScale} psig`
                            : `${selectedNode.nominalSize}"`)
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
                          if (selectedNode.type === 'reducer' || selectedNode.type === 'expander') {
                            patch.label = chosen.value;
                          } else if (selectedNode.type === 'tm') {
                            patch.label = chosen.label;
                          } else if (selectedNode.type === 'drs' || selectedNode.type === 'outlet') {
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
                            selectedNode.type === 'bv' ||
                            selectedNode.type === 'ssv' ||
                            selectedNode.type === 'reg' ||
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

                  {/* ANSI Class Rating Selector for all physical flanged components */}
                  {!isBranchValveNode &&
                    ['ij', 'bv', 'dgf', 'ssv', 'reg', 'rv', 'tm'].includes(
                      selectedNode.type
                    ) && (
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
                  </div>
                </div>
              </div>

              {/* Bottom Destructive Action */}
              <div className="p-lg border-t border-outline">
                <button
                  type="button"
                  onClick={() => deleteNode(selectedNode.id)}
                  className="w-full inline-flex items-center justify-center gap-sm px-md py-sm rounded-sm bg-error-container text-on-error-container border border-outline hover:bg-error hover:text-on-error transition-colors duration-state-change"
                >
                  <span
                    className="material-symbols-outlined text-headline-md"
                    aria-hidden="true"
                  >
                    delete
                  </span>
                  <span className="font-label text-label-md">
                    Delete Component
                  </span>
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
        /* Tab Panel 2: Strictly Canvas-Driven Live Materials List (BOM) */
        <div
          id="right-panel-materials"
          role="tabpanel"
          className="flex-1 flex flex-col justify-between min-h-0"
        >
          <div className="p-md flex flex-col gap-md overflow-y-auto flex-1">
            <div className="flex items-center justify-between border-b border-outline pb-sm">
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

            {canvasBom.items.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-lg gap-sm bg-surface-container-low border border-dashed border-outline rounded-sm">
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
                  Drag items onto the canvas to generate your live Materials List.
                </p>
              </div>
            ) : (
              <>
                <ul className="divide-y divide-outline border border-outline rounded-sm bg-surface">
                  {canvasBom.items.map((item) => (
                    <li key={item.key}>
                      <button
                        type="button"
                        onClick={() => flashBomHighlight(item.nodeIds, item.edgeIds)}
                        title="Click to highlight matching components on canvas"
                        className="w-full text-left p-sm flex items-start justify-between gap-sm hover:bg-primary-container/50 transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="font-body text-body-sm text-on-surface">
                            <span className="font-mono text-on-surface-variant mr-xs">
                              {item.itemNo}
                            </span>
                            {item.name}
                          </p>
                          <p className="font-mono text-mono-sm text-on-surface-variant">
                            {item.spec}
                          </p>
                        </div>
                        <span className="font-mono text-mono-sm text-on-surface bg-surface-container px-xs py-0.5 rounded-xs shrink-0 tabular-nums">
                          {item.qty} {item.unit}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>

                {canvasBom.boundaryCount > 0 && (
                  <p className="font-body text-[11px] text-on-surface-variant px-xs">
                    Excludes {canvasBom.boundaryCount} virtual boundary{' '}
                    {canvasBom.boundaryCount === 1 ? 'tag' : 'tags'} (Inlet/Outlet
                    Sources). Click any row to highlight on canvas.
                  </p>
                )}
              </>
            )}
          </div>

          {/* Live BOM Summary Footer + Quick Excel Export */}
          <div className="p-md border-t border-outline bg-surface-container-low flex flex-col gap-sm shrink-0">
            <div className="flex items-center justify-between font-mono text-mono-sm text-on-surface">
              <span>Unique Items: {canvasBom.uniqueCount}</span>
              <span>Total Qty: {canvasBom.totalQty} Nos.</span>
            </div>
            <button
              type="button"
              disabled={canvasBom.items.length === 0}
              onClick={() => exportCanvasBomToExcel(projectTitle, canvasBom.items)}
              className={`w-full inline-flex items-center justify-center gap-xs px-md py-xs rounded-sm font-label text-label-sm border transition-colors ${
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
      )}
    </aside>
  );
}

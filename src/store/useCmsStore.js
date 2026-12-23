import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { SAMPLE_PRESETS } from '../catalogs/cmsCatalog.js';
import { getBrandById, getModelById } from '../catalogs/regulatorCatalog.js';
import { runFullCalculation } from '../engine/calcEngine.js';
import { generateBom } from '../engine/bomGenerator.js';
import { getDefaultSelectedBomKeys } from '../engine/canvasBomAggregator.js';
import { buildAutoLayoutGraph } from '../simulator/autoLayout.js';
import { validateCircuit } from '../simulator/circuitValidator.js';
import { solvePidPhysics } from '../simulator/flowSolver.js';

const DEFAULT_PRESET = SAMPLE_PRESETS[0];
const MAX_HISTORY = 40;

function computeDerived(stateSlice, simNodes) {
  const calcResults = runFullCalculation({
    meterRuns: stateSlice.meterRuns,
    sourcePressure: stateSlice.sourcePressure,
    reqPressure: stateSlice.reqPressure,
    constants: stateSlice.constants,
    regulatorBrand: stateSlice.regulatorBrand,
    regulatorModelId: stateSlice.regulatorModelId,
    meterFamily: stateSlice.meterFamily,
  });
  const nodesForBom = simNodes !== undefined ? simNodes : stateSlice.sim?.nodes || [];
  const bom = generateBom(calcResults, nodesForBom);
  return { calcResults, bom };
}

function cloneGraph(nodes, edges) {
  return {
    nodes: nodes.map((n) => ({ ...n })),
    edges: edges.map((e) => ({
      ...e,
      waypoints: Array.isArray(e.waypoints) ? e.waypoints.map((w) => ({ ...w })) : [],
      sourceTap: e.sourceTap ? { ...e.sourceTap } : null,
    })),
  };
}

function incrementTagLabel(label, existingLabelsSet) {
  if (!label || typeof label !== 'string') return label;
  const match = label.match(/^(.*?)(\d+)$/);
  if (!match) return label;
  const prefix = match[1];
  let num = parseInt(match[2], 10) + 1;
  let candidate = `${prefix}${num}`;
  while (existingLabelsSet.has(candidate)) {
    num += 1;
    candidate = `${prefix}${num}`;
  }
  existingLabelsSet.add(candidate);
  return candidate;
}

function buildDuplicatedSubgraph(
  sourceNodes,
  sourceEdges,
  allExistingNodes,
  offset = { x: 40, y: 40 }
) {
  const dx = Math.round(offset?.x || 0);
  const dy = Math.round(offset?.y || 0);
  const existingLabels = new Set(allExistingNodes.map((n) => n.label).filter(Boolean));
  const stamp = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  const nodeIdMap = new Map();
  const clonedNodes = sourceNodes.map((n, idx) => {
    const newId = `${n.type}-${stamp}-${idx}`;
    nodeIdMap.set(n.id, newId);
    const nextLabel = incrementTagLabel(n.label, existingLabels);
    return {
      ...n,
      id: newId,
      label: nextLabel,
      x: Math.round((Number(n.x) || 0) + dx),
      y: Math.round((Number(n.y) || 0) + dy),
      tapX: n.tapX !== undefined ? Math.round(n.tapX + dx) : undefined,
      tapY: n.tapY !== undefined ? Math.round(n.tapY + dy) : undefined,
    };
  });

  // First clone regular node-to-node internal edges whose BOTH endpoints are in sourceNodes
  const edgeIdMap = new Map();
  const clonedEdges = [];

  sourceEdges.forEach((e, idx) => {
    if (e.sourceTap?.edgeId) return;
    const srcId = e.sourceNodeId || e.from;
    const dstId = e.targetNodeId || e.to;
    if (!nodeIdMap.has(srcId) || !nodeIdMap.has(dstId)) return;

    const newEdgeId = `${e.wireType === 'sensing' ? 's' : 'w'}-${stamp}-${idx}`;
    edgeIdMap.set(e.id, newEdgeId);
    const mappedSrc = nodeIdMap.get(srcId);
    const mappedDst = nodeIdMap.get(dstId);
    clonedEdges.push({
      ...e,
      id: newEdgeId,
      from: mappedSrc,
      to: mappedDst,
      sourceNodeId: mappedSrc,
      targetNodeId: mappedDst,
      sourceTap: null,
      waypoints: Array.isArray(e.waypoints)
        ? e.waypoints.map((w) => ({
            x: Math.round(w.x + dx),
            y: Math.round(w.y + dy),
          }))
        : [],
    });
  });

  // Next clone pipe-tap sensing edges whose host edge AND target node were both cloned
  sourceEdges.forEach((e, idx) => {
    if (!e.sourceTap?.edgeId) return;
    const dstId = e.targetNodeId || e.to;
    if (!edgeIdMap.has(e.sourceTap.edgeId) || !nodeIdMap.has(dstId)) return;

    const newEdgeId = `s-${stamp}-tap-${idx}`;
    edgeIdMap.set(e.id, newEdgeId);
    const mappedHostEdgeId = edgeIdMap.get(e.sourceTap.edgeId);
    const mappedDst = nodeIdMap.get(dstId);
    clonedEdges.push({
      ...e,
      id: newEdgeId,
      from: mappedHostEdgeId,
      to: mappedDst,
      sourceNodeId: null,
      targetNodeId: mappedDst,
      sourceTap: { ...e.sourceTap, edgeId: mappedHostEdgeId },
      waypoints: Array.isArray(e.waypoints)
        ? e.waypoints.map((w) => ({
            x: Math.round(w.x + dx),
            y: Math.round(w.y + dy),
          }))
        : [],
    });
  });

  return { clonedNodes, clonedEdges, nodeIdMap, edgeIdMap };
}

const initialBase = {
  projectTitle: DEFAULT_PRESET.projectTitle,
  sourcePressure: DEFAULT_PRESET.sourcePressure,
  reqPressure: DEFAULT_PRESET.reqPressure,
  meterRuns: DEFAULT_PRESET.meterRuns,
  constants: { ...DEFAULT_PRESET.constants },
  regulatorBrand: 'fisher',
  regulatorModelId: 'fisher-ezr',
  meterFamily: 'turbine',
};

const initialDerived = computeDerived(initialBase, []);

const defaultPdfMetadata = {
  stationTypeTitle: 'CUSTOMER METERING STATION',
  customerName: '',
  customerAddress: '',
  area: 'CMS / DRS',
  drawingNo: '',
  revDate: '',
  scale: 'Not to be Scaled',
  designedBy: '',
  checkedBy: '',
  approvedBy: '',
  paperSize: 'A4', // 'A4' | 'A3'
  pressureUnit: 'both', // 'barg' | 'psig' | 'both'
  capacityUnit: 'both', // 'm3hr' | 'mmscfd' | 'both'
  showCompanyLogo: true,
};

export const useCmsStore = create(
  persist(
    (set, get) => ({
      activeTab: 'calculation',
      theme: 'light',
      ...initialBase,
      pdfMetadata: { ...defaultPdfMetadata },
      pdfSelectedBomKeys: null, // null = smart default; string[] = explicit user selection
      includeFullBomPage: true,
      calcResults: initialDerived.calcResults,
      bom: [],

      // Transient UI state (not persisted)
      syncPromptOpen: false,
      pdfModalOpen: false,
      sensingDrawMode: false,
      defaultSensingSize: '1/2"',
      defaultSensingOlet: 'TOL',
      highlightedNodeIds: [],
      highlightedEdgeIds: [],
      history: { past: [], future: [] },

      sim: {
        nodes: [],
        edges: [],
        viewBox: { width: 1120, height: 460 },
        selectedNodeId: null,
        selectedNodeIds: [],
        selectedEdgeId: null,
        simMode: 'edit', // 'edit' | 'running' | 'paused'
        playing: false,
        isCanvasDirty: false,
        gridSnap: true,
        validationResult: null,
        inletPressure: initialBase.sourcePressure,
        demandLoad: 100,
        setpoint: initialBase.reqPressure,
        tripLimit: Math.max(22, initialBase.reqPressure + 7),
        rvSetPressure: Math.max(18, initialBase.reqPressure + 3),
        ssvTripped: false,
        zoom: 1,
        pan: { x: 0, y: 0 },
        activeRightTab: 'inspector',
        lastSyncedAt: Date.now(),
      },

      setTheme: (theme) => set({ theme }),
      toggleTheme: () =>
        set((state) => ({ theme: state.theme === 'dark' ? 'light' : 'dark' })),

      setActiveTab: (tab) => set({ activeTab: tab }),

      setProjectTitle: (projectTitle) => set({ projectTitle }),

      openPdfModal: () => set({ pdfModalOpen: true }),
      closePdfModal: () => set({ pdfModalOpen: false }),
      updatePdfMetadata: (patch) =>
        set((state) => ({
          pdfMetadata: {
            ...defaultPdfMetadata,
            ...(state.pdfMetadata || {}),
            ...patch,
          },
        })),

      togglePdfBomKey: (key, currentAllItems = []) =>
        set((state) => {
          const baseKeys =
            state.pdfSelectedBomKeys === null || state.pdfSelectedBomKeys === undefined
              ? getDefaultSelectedBomKeys(currentAllItems)
              : state.pdfSelectedBomKeys;
          const exists = baseKeys.includes(key);
          const next = exists
            ? baseKeys.filter((k) => k !== key)
            : [...baseKeys, key];
          return { pdfSelectedBomKeys: next };
        }),

      setPdfBomKeys: (keysArray) =>
        set({
          pdfSelectedBomKeys: Array.isArray(keysArray)
            ? Array.from(new Set(keysArray))
            : [],
        }),

      setIncludeFullBomPage: (bool) =>
        set({ includeFullBomPage: Boolean(bool) }),

      setDefaultSensingConfig: (patch) =>
        set((state) => ({
          defaultSensingSize: patch.sensingSize ?? state.defaultSensingSize,
          defaultSensingOlet: patch.oletType ?? state.defaultSensingOlet,
        })),

      setSourcePressure: (value) =>
        set((state) => {
          const sourcePressure = Math.max(1, Number(value) || 0);
          const next = { ...state, sourcePressure };
          return { sourcePressure, ...computeDerived(next) };
        }),

      setReqPressure: (value) =>
        set((state) => {
          const reqPressure = Math.max(0.5, Number(value) || 0);
          const constants = { ...state.constants };
          if (!constants.isP2Custom) {
            constants.regulatorP2Psig = reqPressure;
          }
          if (!constants.isMeterLinePCustom) {
            constants.meterLinePressurePsig = reqPressure;
          }
          const next = { ...state, reqPressure, constants };
          const derived = computeDerived(next);
          const meterRuns = state.meterRuns.map((r, idx) => {
            const calcRun = derived.calcResults.meterSizing.runs[idx];
            if (
              r.selectedMeterPipeSize != null &&
              calcRun &&
              !calcRun.availableSizes.includes(Number(r.selectedMeterPipeSize))
            ) {
              return { ...r, selectedMeterPipeSize: null };
            }
            return r;
          });
          return { reqPressure, constants, meterRuns, ...derived };
        }),

      addMeterRun: () =>
        set((state) => {
          const idx = state.meterRuns.length + 1;
          const newRun = {
            id: `run-${Date.now()}-${idx}`,
            label: `Run ${idx}`,
            flow: 100,
            customLinePressurePsig: null,
            customPressureFactor: null,
            selectedMeterPipeSize: null,
          };
          const meterRuns = [...state.meterRuns, newRun];
          const next = { ...state, meterRuns };
          return { meterRuns, ...computeDerived(next) };
        }),

      updateMeterRun: (id, patch) =>
        set((state) => {
          let meterRuns = state.meterRuns.map((r) =>
            r.id === id ? { ...r, ...patch } : r
          );
          const next = { ...state, meterRuns };
          const derived = computeDerived(next);
          // Auto-reset stale selectedMeterPipeSize if G-rating shifted and saved size is no longer valid
          meterRuns = meterRuns.map((r, idx) => {
            const calcRun = derived.calcResults.meterSizing.runs[idx];
            if (
              r.selectedMeterPipeSize != null &&
              calcRun &&
              !calcRun.availableSizes.includes(Number(r.selectedMeterPipeSize))
            ) {
              return { ...r, selectedMeterPipeSize: null };
            }
            return r;
          });
          return { meterRuns, ...derived };
        }),

      setRunMeterPipeSize: (runId, sizeInch) =>
        set((state) => {
          const parsed =
            sizeInch === null || sizeInch === undefined || sizeInch === ''
              ? null
              : Number(sizeInch);
          const meterRuns = state.meterRuns.map((r) =>
            r.id === runId ? { ...r, selectedMeterPipeSize: parsed } : r
          );
          const next = { ...state, meterRuns };
          return { meterRuns, ...computeDerived(next) };
        }),

      removeMeterRun: (id) =>
        set((state) => {
          if (state.meterRuns.length <= 1) return state;
          const meterRuns = state.meterRuns.filter((r) => r.id !== id);
          const next = { ...state, meterRuns };
          return { meterRuns, ...computeDerived(next) };
        }),

      updateConstant: (key, value) =>
        set((state) => {
          const nextConstants = { ...state.constants };

          if (key === 'minOperatingPressurePsig' || key === 'minOperatingPressure') {
            const num = Number(value);
            nextConstants.minOperatingPressurePsig = num;
            nextConstants.minOperatingPressure = num;
            if (!nextConstants.isP1Custom) {
              nextConstants.regulatorP1Psig = num;
            }
          } else if (key === 'regulatorP1Psig') {
            nextConstants.regulatorP1Psig = Number(value);
            nextConstants.isP1Custom = true;
          } else if (key === 'regulatorP2Psig') {
            nextConstants.regulatorP2Psig = Number(value);
            nextConstants.isP2Custom = true;
          } else if (key === 'isP1Custom') {
            nextConstants.isP1Custom = Boolean(value);
            if (!nextConstants.isP1Custom) {
              nextConstants.regulatorP1Psig =
                nextConstants.minOperatingPressurePsig ?? nextConstants.minOperatingPressure ?? 40;
            }
          } else if (key === 'isP2Custom') {
            nextConstants.isP2Custom = Boolean(value);
            if (!nextConstants.isP2Custom) {
              nextConstants.regulatorP2Psig = state.reqPressure;
            }
          } else if (key === 'sensingLineFactor') {
            const parsed = Number(value);
            nextConstants.sensingLineFactor = [4, 5, 7, 10].includes(parsed)
              ? parsed
              : 10;
          } else if (key === 'meterLinePressurePsig') {
            nextConstants.meterLinePressurePsig = Number(value);
            nextConstants.isMeterLinePCustom = true;
          } else if (key === 'isMeterLinePCustom') {
            nextConstants.isMeterLinePCustom = Boolean(value);
            if (!nextConstants.isMeterLinePCustom) {
              nextConstants.meterLinePressurePsig = state.reqPressure;
            }
          } else if (key === 'pressureFactorMode') {
            nextConstants.pressureFactorMode = value === 'custom' ? 'custom' : 'auto';
          } else if (key === 'customPressureFactor') {
            nextConstants.customPressureFactor = Number(value);
          } else {
            nextConstants[key] = Number(value);
          }

          const next = { ...state, constants: nextConstants };
          const derived = computeDerived(next);

          // Dynamically refresh auto-labeled sensing wire badges on the canvas
          let nextSim = state.sim;
          if (key === 'sensingLineFactor') {
            const factor = derived.calcResults.regulatorSizing.sensingLineFactor;
            const inches = derived.calcResults.regulatorSizing.sensingLineInches;
            const autoLabelRe = /^\d+D Sensing \(\d+"\)$/;
            nextSim = {
              ...state.sim,
              edges: state.sim.edges.map((e) => {
                if (
                  (e.wireType === 'sensing' || e.kind === 'sensing') &&
                  typeof e.label === 'string' &&
                  autoLabelRe.test(e.label)
                ) {
                  return { ...e, label: `${factor}D Sensing (${inches}")` };
                }
                return e;
              }),
            };
          }

          return {
            constants: nextConstants,
            ...derived,
            sim: nextSim,
          };
        }),

      resetP1ToAuto: () => get().updateConstant('isP1Custom', false),
      resetP2ToAuto: () => get().updateConstant('isP2Custom', false),
      resetMeterLinePToAuto: () => get().updateConstant('isMeterLinePCustom', false),

      setRegulatorBrand: (brandId) =>
        set((state) => {
          const brand = getBrandById(brandId);
          const firstModel = brand.models[0];
          const constants = { ...state.constants, valveC1: firstModel.defaultC1 };
          const next = {
            ...state,
            regulatorBrand: brand.id,
            regulatorModelId: firstModel.id,
            constants,
          };
          return {
            regulatorBrand: brand.id,
            regulatorModelId: firstModel.id,
            constants,
            ...computeDerived(next),
          };
        }),

      setRegulatorModel: (modelId) =>
        set((state) => {
          const model = getModelById(state.regulatorBrand, modelId);
          const constants = { ...state.constants, valveC1: model.defaultC1 };
          const next = { ...state, regulatorModelId: model.id, constants };
          return {
            regulatorModelId: model.id,
            constants,
            ...computeDerived(next),
          };
        }),

      setMeterFamily: (meterFamily) =>
        set((state) => {
          const next = { ...state, meterFamily };
          return { meterFamily, ...computeDerived(next) };
        }),

      loadSamplePreset: (presetId = 'iqbal-cng') =>
        set((state) => {
          const preset =
            SAMPLE_PRESETS.find((p) => p.id === presetId) || SAMPLE_PRESETS[0];
          const base = {
            ...state,
            projectTitle: preset.projectTitle,
            sourcePressure: preset.sourcePressure,
            reqPressure: preset.reqPressure,
            meterRuns: preset.meterRuns.map((r) => ({
              ...r,
              customLinePressurePsig: null,
              customPressureFactor: null,
              selectedMeterPipeSize: null,
            })),
            constants: {
              ...preset.constants,
              minOperatingPressurePsig:
                preset.constants.minOperatingPressurePsig ?? preset.constants.minOperatingPressure,
              regulatorP1Psig:
                preset.constants.minOperatingPressurePsig ?? preset.constants.minOperatingPressure,
              isP1Custom: false,
              regulatorP2Psig: preset.reqPressure,
              isP2Custom: false,
              sensingLineFactor: 10,
              meterLinePressurePsig: preset.reqPressure,
              isMeterLinePCustom: false,
              pressureFactorMode: 'auto',
              customPressureFactor: Number(((preset.reqPressure + 14.73) / 14.73).toFixed(4)),
            },
          };
          const derived = computeDerived(base, []);
          const graph = buildAutoLayoutGraph(
            derived.calcResults,
            preset.sourcePressure,
            preset.reqPressure
          );
          return {
            projectTitle: base.projectTitle,
            sourcePressure: base.sourcePressure,
            reqPressure: base.reqPressure,
            meterRuns: base.meterRuns,
            constants: base.constants,
            calcResults: derived.calcResults,
            bom: generateBom(derived.calcResults, graph.nodes),
            syncPromptOpen: false,
            history: { past: [], future: [] },
            sim: {
              ...state.sim,
              nodes: graph.nodes,
              edges: graph.edges,
              viewBox: graph.viewBox,
              selectedNodeId: 'reg-1',
              selectedNodeIds: ['reg-1'],
              selectedEdgeId: null,
              simMode: 'edit',
              playing: false,
              isCanvasDirty: false,
              validationResult: null,
              inletPressure: preset.sourcePressure,
              demandLoad: 100,
              setpoint: preset.reqPressure,
              tripLimit: Math.max(22, preset.reqPressure + 7),
              rvSetPressure: Math.max(18, preset.reqPressure + 3),
              ssvTripped: false,
              zoom: 1,
              pan: { x: 0, y: 0 },
              lastSyncedAt: Date.now(),
            },
          };
        }),

      resetInputs: () => get().loadSamplePreset('iqbal-cng'),

      // --- Undo / Redo Stack ---
      pushHistorySnapshot: () =>
        set((state) => {
          const snap = cloneGraph(state.sim.nodes, state.sim.edges);
          const past = [...state.history.past, snap].slice(-MAX_HISTORY);
          return { history: { past, future: [] } };
        }),

      undo: () =>
        set((state) => {
          if (state.history.past.length === 0) return state;
          const previous = state.history.past[state.history.past.length - 1];
          const past = state.history.past.slice(0, -1);
          const current = cloneGraph(state.sim.nodes, state.sim.edges);
          const future = [current, ...state.history.future].slice(0, MAX_HISTORY);
          return {
            bom: generateBom(state.calcResults, previous.nodes),
            history: { past, future },
            sim: {
              ...state.sim,
              nodes: previous.nodes,
              edges: previous.edges,
              selectedNodeId: null,
              selectedNodeIds: [],
              selectedEdgeId: null,
              isCanvasDirty: true,
              validationResult: null,
            },
          };
        }),

      redo: () =>
        set((state) => {
          if (state.history.future.length === 0) return state;
          const next = state.history.future[0];
          const future = state.history.future.slice(1);
          const current = cloneGraph(state.sim.nodes, state.sim.edges);
          const past = [...state.history.past, current].slice(-MAX_HISTORY);
          return {
            bom: generateBom(state.calcResults, next.nodes),
            history: { past, future },
            sim: {
              ...state.sim,
              nodes: next.nodes,
              edges: next.edges,
              selectedNodeId: null,
              selectedNodeIds: [],
              selectedEdgeId: null,
              isCanvasDirty: true,
              validationResult: null,
            },
          };
        }),

      // --- Safe Sync Lifecycle (Preserves Latest User Design) ---
      closeSyncPrompt: () => set({ syncPromptOpen: false }),

      setSensingDrawMode: (enabled) =>
        set((state) => ({
          sensingDrawMode:
            typeof enabled === 'boolean' ? enabled : !state.sensingDrawMode,
        })),

      flashBomHighlight: (nodeIds = [], edgeIds = []) => {
        set({ highlightedNodeIds: nodeIds, highlightedEdgeIds: edgeIds });
        if (nodeIds.length > 0) {
          get().selectNodes(nodeIds);
        } else if (edgeIds.length > 0) {
          get().selectEdge(edgeIds[0]);
        }
        setTimeout(() => {
          set({ highlightedNodeIds: [], highlightedEdgeIds: [] });
        }, 1800);
      },

      syncToSimulator: (switchTab = true) => {
        const state = get();
        if (state.sim.isCanvasDirty) {
          set({
            activeTab: switchTab ? 'simulator' : state.activeTab,
            syncPromptOpen: true,
          });
          return;
        }
        state.rebuildAutoLayout(switchTab);
      },

      // Option A from Sync Modal: Keep user's custom layout & wires, update calculation values in-place
      applySyncUpdateValuesOnly: () =>
        set((state) => {
          const calc = state.calcResults;
          const runs = calc.meterSizing.runs || [];
          let outletIdx = 0;
          let tmIdx = 0;

          const updatedNodes = state.sim.nodes.map((n) => {
            if (n.type === 'drs') {
              return {
                ...n,
                designPressure: state.sourcePressure,
                nominalSize: calc.pipeSizing.inletPipe.nominal,
                sublabel: `${calc.pipeSizing.inletPipe.nominal}" · 150#`,
              };
            }
            if (n.type === 'reg') {
              return {
                ...n,
                setpoint: state.reqPressure,
                nominalSize: calc.regulatorSizing.selectedRegulator.nominalSize,
                sublabel: calc.regulatorSizing.selectedRegulator.displayName,
                series: calc.regulatorSizing.selectedRegulator.series,
                brandName: calc.regulatorSizing.selectedRegulator.brandName,
              };
            }
            if (n.type === 'tm' && runs[tmIdx]) {
              const run = runs[tmIdx++];
              const mSize = run.selectedPipeSize ?? run.selectedMeter.nominalSize;
              const gSize = run.selectedMeter.gSize;
              return {
                ...n,
                nominalSize: mSize,
                sizeOption: `${mSize}"`,
                gSize,
                label: `${mSize}" ${gSize} + EVC`,
                designStdFlow: run.stdFlowM3Hr,
                designLineFlow: run.equivalentLineFlow,
                beforeInches: run.before3DInch ?? run.beforeInches,
                afterInches: run.after5DInch ?? run.afterInches,
              };
            }
            if (n.type === 'bv' && n.runId) {
              const matchedRun = runs.find((r) => r.id === n.runId);
              if (matchedRun) {
                const mSize =
                  matchedRun.selectedPipeSize ?? matchedRun.selectedMeter.nominalSize;
                const suffix = (n.label || '').match(/BV-\d+$/)?.[0] || 'BV';
                return {
                  ...n,
                  nominalSize: mSize,
                  sizeOption: `${mSize}"`,
                  label: `${mSize}" ${suffix}`,
                };
              }
            }
            if (n.type === 'outlet' && runs[outletIdx]) {
              const run = runs[outletIdx++];
              const mSize = run.selectedPipeSize ?? run.selectedMeter.nominalSize;
              return {
                ...n,
                nominalSize: mSize,
                sizeOption: `${mSize}"`,
                sublabel: `${mSize}" ANSI 150#`,
                designStdFlow: run.stdFlowM3Hr,
              };
            }
            return n;
          });

          const updatedEdges = state.sim.edges.map((e) => {
            if (!e.runId || e.wireType === 'sensing' || e.kind === 'sensing') return e;
            const matchedRun = runs.find((r) => r.id === e.runId);
            if (!matchedRun) return e;
            const mSize =
              matchedRun.selectedPipeSize ?? matchedRun.selectedMeter.nominalSize;
            return { ...e, nominalSize: mSize, pipeSizeInch: mSize };
          });

          return {
            syncPromptOpen: false,
            bom: generateBom(calc, updatedNodes),
            sim: {
              ...state.sim,
              nodes: updatedNodes,
              edges: updatedEdges,
              inletPressure: state.sourcePressure,
              setpoint: state.reqPressure,
              tripLimit: Math.max(22, state.reqPressure + 7),
              rvSetPressure: Math.max(18, state.reqPressure + 3),
              validationResult: null,
            },
          };
        }),

      // Option B (or explicit Rebuild Auto-Layout): Always reads latest calculation results
      rebuildAutoLayout: (switchTab = false) =>
        set((state) => {
          const snap = cloneGraph(state.sim.nodes, state.sim.edges);
          const past = [...state.history.past, snap].slice(-MAX_HISTORY);
          const graph = buildAutoLayoutGraph(
            state.calcResults,
            state.sourcePressure,
            state.reqPressure
          );
          return {
            activeTab: switchTab ? 'simulator' : state.activeTab,
            syncPromptOpen: false,
            bom: generateBom(state.calcResults, graph.nodes),
            history: { past, future: [] },
            sim: {
              ...state.sim,
              nodes: graph.nodes,
              edges: graph.edges,
              viewBox: graph.viewBox,
              selectedNodeId: 'reg-1',
              selectedNodeIds: ['reg-1'],
              selectedEdgeId: null,
              simMode: 'edit',
              playing: false,
              isCanvasDirty: false,
              validationResult: null,
              inletPressure: state.sourcePressure,
              demandLoad: 100,
              setpoint: state.reqPressure,
              tripLimit: Math.max(22, state.reqPressure + 7),
              rvSetPressure: Math.max(18, state.reqPressure + 3),
              ssvTripped: false,
              zoom: 1,
              pan: { x: 0, y: 0 },
              lastSyncedAt: Date.now(),
            },
          };
        }),

      clearCanvas: () =>
        set((state) => {
          const snap = cloneGraph(state.sim.nodes, state.sim.edges);
          const past = [...state.history.past, snap].slice(-MAX_HISTORY);
          return {
            bom: generateBom(state.calcResults, []),
            history: { past, future: [] },
            sim: {
              ...state.sim,
              nodes: [],
              edges: [],
              selectedNodeId: null,
              selectedNodeIds: [],
              selectedEdgeId: null,
              simMode: 'edit',
              playing: false,
              isCanvasDirty: true,
              validationResult: null,
            },
          };
        }),

      // --- Build Mode vs. Simulation Mode Lifecycle ---
      startSimulation: () =>
        set((state) => {
          // Run dry physics preview to evaluate velocities alongside structural checks
          const dryPhysics = solvePidPhysics({
            nodes: state.sim.nodes,
            edges: state.sim.edges,
            simMode: 'running',
            playing: true,
            inletPressure: state.sim.inletPressure,
            demandLoad: state.sim.demandLoad,
            setpoint: state.sim.setpoint,
            tripLimit: state.sim.tripLimit,
            rvSetPressure: state.sim.rvSetPressure,
            ssvTripped: state.sim.ssvTripped,
            safetyMargin: state.constants.safetyMargin,
          });

          const validation = validateCircuit(state.sim.nodes, state.sim.edges, {
            inletPressure: state.sim.inletPressure,
            reqPressure: state.reqPressure,
            limitingVelocity: state.constants.limitingVelocity,
            physics: dryPhysics,
          });

          if (!validation.valid) {
            return {
              sim: {
                ...state.sim,
                simMode: 'edit',
                playing: false,
                validationResult: validation,
              },
            };
          }

          return {
            sim: {
              ...state.sim,
              simMode: 'running',
              playing: true,
              validationResult: validation,
            },
          };
        }),

      stopSimulation: () =>
        set((state) => ({
          sim: {
            ...state.sim,
            simMode: 'edit',
            playing: false,
            ssvTripped: false,
          },
        })),

      togglePauseSimulation: () =>
        set((state) => {
          if (state.sim.simMode === 'edit') return state;
          const nextMode = state.sim.simMode === 'running' ? 'paused' : 'running';
          return {
            sim: {
              ...state.sim,
              simMode: nextMode,
              playing: nextMode === 'running',
            },
          };
        }),

      dismissValidation: () =>
        set((state) => ({
          sim: { ...state.sim, validationResult: null },
        })),

      // --- Simulator Selection & Node Editing ---
      setSimField: (patch) =>
        set((state) => ({
          sim: { ...state.sim, ...patch },
        })),

      selectNode: (nodeId, additive = false) =>
        set((state) => {
          if (!nodeId) {
            return {
              sim: {
                ...state.sim,
                selectedNodeId: null,
                selectedNodeIds: [],
                selectedEdgeId: null,
              },
            };
          }
          const current = Array.isArray(state.sim.selectedNodeIds)
            ? state.sim.selectedNodeIds
            : state.sim.selectedNodeId
            ? [state.sim.selectedNodeId]
            : [];

          if (additive) {
            const exists = current.includes(nodeId);
            const nextIds = exists
              ? current.filter((id) => id !== nodeId)
              : [...current, nodeId];
            return {
              sim: {
                ...state.sim,
                selectedNodeIds: nextIds,
                selectedNodeId: nextIds[nextIds.length - 1] || null,
                selectedEdgeId: null,
              },
            };
          }

          return {
            sim: {
              ...state.sim,
              selectedNodeId: nodeId,
              selectedNodeIds: [nodeId],
              selectedEdgeId: null,
            },
          };
        }),

      selectNodes: (nodeIds) =>
        set((state) => {
          const unique = Array.from(new Set(nodeIds || []));
          return {
            sim: {
              ...state.sim,
              selectedNodeIds: unique,
              selectedNodeId: unique[unique.length - 1] || null,
              selectedEdgeId: unique.length > 0 ? null : state.sim.selectedEdgeId,
            },
          };
        }),

      selectEdge: (edgeId) =>
        set((state) => ({
          sim: {
            ...state.sim,
            selectedEdgeId: edgeId || null,
            selectedNodeId: edgeId ? null : state.sim.selectedNodeId,
            selectedNodeIds: edgeId ? [] : state.sim.selectedNodeIds,
            activeRightTab: edgeId ? 'inspector' : state.sim.activeRightTab,
          },
        })),

      toggleValve: (nodeId) =>
        set((state) => ({
          sim: {
            ...state.sim,
            nodes: state.sim.nodes.map((n) =>
              n.id === nodeId &&
              (n.type === 'bv' ||
                n.type === 'purging_point' ||
                n.type === 'offtake_point')
                ? { ...n, isOpen: !n.isOpen }
                : n
            ),
          },
        })),

      toggleSsv: () =>
        set((state) => {
          const { ssvTripped, setpoint, tripLimit } = state.sim;
          const anyRegSsvTripped = state.sim.nodes.some(
            (n) => n.type === 'reg_ssv' && n.ssvTripped
          );
          const currentlyTripped = ssvTripped || anyRegSsvTripped;
          const nextTripped = !currentlyTripped;
          const nextSetpoint =
            !nextTripped && setpoint >= tripLimit
              ? state.reqPressure
              : setpoint;
          return {
            sim: {
              ...state.sim,
              ssvTripped: nextTripped,
              setpoint: nextSetpoint,
              nodes: state.sim.nodes.map((n) =>
                n.type === 'reg_ssv' ? { ...n, ssvTripped: nextTripped } : n
              ),
            },
          };
        }),

      moveNodes: (positionsById, edgeWaypointsById = null) =>
        set((state) => ({
          sim: {
            ...state.sim,
            isCanvasDirty: true,
            nodes: state.sim.nodes.map((n) => {
              const pos = positionsById[n.id];
              if (!pos) return n;
              return {
                ...n,
                x: Math.round(pos.x),
                y: Math.round(pos.y),
                tapX: n.tapX !== undefined ? Math.round(pos.x) : undefined,
              };
            }),
            edges: edgeWaypointsById
              ? state.sim.edges.map((e) =>
                  edgeWaypointsById[e.id]
                    ? { ...e, waypoints: edgeWaypointsById[e.id] }
                    : e
                )
              : state.sim.edges,
          },
        })),

      duplicateSelection: (
        nodeIds,
        offset = { x: 40, y: 40 },
        options = { pushHistory: true }
      ) => {
        const state = get();
        const idSet = new Set(nodeIds || []);
        if (idSet.size === 0) return { clonedNodes: [], clonedEdges: [] };

        const sourceNodes = state.sim.nodes.filter((n) => idSet.has(n.id));
        if (sourceNodes.length === 0) return { clonedNodes: [], clonedEdges: [] };

        const { clonedNodes, clonedEdges } = buildDuplicatedSubgraph(
          sourceNodes,
          state.sim.edges,
          state.sim.nodes,
          offset
        );

        const nextNodes = [...state.sim.nodes, ...clonedNodes];
        const nextEdges = [...state.sim.edges, ...clonedEdges];
        const clonedIds = clonedNodes.map((n) => n.id);

        const snap = cloneGraph(state.sim.nodes, state.sim.edges);
        const nextHistory =
          options?.pushHistory !== false
            ? { past: [...state.history.past, snap].slice(-MAX_HISTORY), future: [] }
            : state.history;

        set({
          bom: generateBom(state.calcResults, nextNodes),
          history: nextHistory,
          sim: {
            ...state.sim,
            isCanvasDirty: true,
            validationResult: null,
            nodes: nextNodes,
            edges: nextEdges,
            selectedNodeIds: clonedIds,
            selectedNodeId: clonedIds[clonedIds.length - 1] || null,
            selectedEdgeId: null,
          },
        });

        return { clonedNodes, clonedEdges };
      },

      pasteFromSnapshot: (
        snapshotNodes = [],
        snapshotEdges = [],
        offset = { x: 40, y: 40 }
      ) => {
        const state = get();
        if (!Array.isArray(snapshotNodes) || snapshotNodes.length === 0) {
          return { clonedNodes: [], clonedEdges: [] };
        }

        const { clonedNodes, clonedEdges } = buildDuplicatedSubgraph(
          snapshotNodes,
          snapshotEdges,
          state.sim.nodes,
          offset
        );

        const nextNodes = [...state.sim.nodes, ...clonedNodes];
        const nextEdges = [...state.sim.edges, ...clonedEdges];
        const clonedIds = clonedNodes.map((n) => n.id);

        const snap = cloneGraph(state.sim.nodes, state.sim.edges);
        set({
          bom: generateBom(state.calcResults, nextNodes),
          history: {
            past: [...state.history.past, snap].slice(-MAX_HISTORY),
            future: [],
          },
          sim: {
            ...state.sim,
            isCanvasDirty: true,
            validationResult: null,
            nodes: nextNodes,
            edges: nextEdges,
            selectedNodeIds: clonedIds,
            selectedNodeId: clonedIds[clonedIds.length - 1] || null,
            selectedEdgeId: null,
          },
        });

        return { clonedNodes, clonedEdges };
      },

      updateNodeProps: (nodeId, patch) =>
        set((state) => {
          const nextNodes = state.sim.nodes.map((n) =>
            n.id === nodeId ? { ...n, ...patch } : n
          );
          return {
            bom: generateBom(state.calcResults, nextNodes),
            sim: {
              ...state.sim,
              isCanvasDirty: true,
              nodes: nextNodes,
            },
          };
        }),

      rotateNode: (nodeId, deltaDeg = 90) =>
        set((state) => {
          const snap = cloneGraph(state.sim.nodes, state.sim.edges);
          const past = [...state.history.past, snap].slice(-MAX_HISTORY);
          return {
            history: { past, future: [] },
            sim: {
              ...state.sim,
              isCanvasDirty: true,
              nodes: state.sim.nodes.map((n) => {
                if (n.id !== nodeId) return n;
                const current = Number(n.rotation) || 0;
                const next = (((current + deltaDeg) % 360) + 360) % 360;
                return { ...n, rotation: next };
              }),
            },
          };
        }),

      setNodeRotation: (nodeId, angleDeg) =>
        set((state) => ({
          sim: {
            ...state.sim,
            isCanvasDirty: true,
            nodes: state.sim.nodes.map((n) => {
              if (n.id !== nodeId) return n;
              const normalized = ((Math.round(angleDeg) % 360) + 360) % 360;
              return { ...n, rotation: normalized };
            }),
          },
        })),

      rotateSelectedNodes: (deltaDeg = 90) =>
        set((state) => {
          const ids = new Set(
            state.sim.selectedNodeIds?.length
              ? state.sim.selectedNodeIds
              : state.sim.selectedNodeId
              ? [state.sim.selectedNodeId]
              : []
          );
          if (ids.size === 0) return state;
          const snap = cloneGraph(state.sim.nodes, state.sim.edges);
          const past = [...state.history.past, snap].slice(-MAX_HISTORY);
          return {
            history: { past, future: [] },
            sim: {
              ...state.sim,
              isCanvasDirty: true,
              nodes: state.sim.nodes.map((n) => {
                if (!ids.has(n.id)) return n;
                const current = Number(n.rotation) || 0;
                const next = (((current + deltaDeg) % 360) + 360) % 360;
                return { ...n, rotation: next };
              }),
            },
          };
        }),

      addNodeFromPalette: (paletteItem, x, y) =>
        set((state) => {
          const snap = cloneGraph(state.sim.nodes, state.sim.edges);
          const past = [...state.history.past, snap].slice(-MAX_HISTORY);

          const id = `${paletteItem.type}-${Date.now().toString().slice(-4)}`;
          const chosenSize = paletteItem.selectedSize || paletteItem.defaultSize || 4;
          const sizeSpec = paletteItem.selectedSizeSpec || null;

          let label = paletteItem.defaultLabel || paletteItem.name;
          let sublabel = paletteItem.defaultSublabel || 'Custom Component';
          let nominalSize = typeof chosenSize === 'number' ? chosenSize : 4;
          let gSize = paletteItem.type === 'tm' ? 'G-250' : undefined;
          let maxScale = paletteItem.type === 'pg' ? 100 : undefined;

          if (sizeSpec) {
            nominalSize = sizeSpec.nominalSize ?? nominalSize;
            if (sizeSpec.label) label = sizeSpec.label;
            if (sizeSpec.sublabel) sublabel = sizeSpec.sublabel;
            if (sizeSpec.gSize) gSize = sizeSpec.gSize;
            if (sizeSpec.maxScale) maxScale = sizeSpec.maxScale;
          }

          const isPurge = paletteItem.type === 'purging_point';
          const isOfftake = paletteItem.type === 'offtake_point';
          const isPg = paletteItem.type === 'pg';
          const isRv = paletteItem.type === 'rv';
          const isRegSsv = paletteItem.type === 'reg_ssv';
          const isFlangeable = [
            'bv',
            'fs',
            'dgf',
            'tm',
            'meter',
            'reg_ssv',
            'ssv',
            'reg',
          ].includes(paletteItem.type);

          const p2Default =
            state.constants?.regulatorP2Psig ?? state.reqPressure ?? 15;
          const tripDefault =
            state.sim?.tripLimit || Math.max(22, p2Default + 7);

          const newNode = {
            id,
            type: paletteItem.type,
            x: Math.round(x),
            y: Math.round(y),
            rotation: paletteItem.rotation || 0,
            label,
            sublabel,
            nominalSize,
            sizeOption: sizeSpec?.value || `${nominalSize}"`,
            ansiClass: '150#',
            zone: paletteItem.defaultZone || 'regulated',
            withFlange: isFlangeable ? true : undefined,
            pgSize: isPg ? sizeSpec?.pgSize || '1/2"' : undefined,
            oletType: isPg || isPurge || isRv ? 'TOL' : undefined,
            hostPipeDia: isPg ? null : undefined,
            isOpen:
              paletteItem.type === 'bv'
                ? true
                : isPurge || isOfftake
                ? false
                : undefined,
            branchFlow: isOfftake ? 0 : undefined,
            designStdFlow: paletteItem.type === 'outlet' ? 150 : undefined,
            designPressure: paletteItem.type === 'drs' ? state.sourcePressure : undefined,
            setpoint: paletteItem.type === 'reg' ? p2Default : undefined,
            setpointPsig: isRegSsv ? p2Default : undefined,
            tripLimitPsig: isRegSsv ? tripDefault : undefined,
            ssvTripped: isRegSsv ? false : undefined,
            maxScale,
            gSize,
          };
          const nextNodes = [...state.sim.nodes, newNode];
          return {
            bom: generateBom(state.calcResults, nextNodes),
            history: { past, future: [] },
            sim: {
              ...state.sim,
              isCanvasDirty: true,
              validationResult: null,
              nodes: nextNodes,
              selectedNodeId: id,
              selectedNodeIds: [id],
              selectedEdgeId: null,
            },
          };
        }),

      deleteNode: (nodeId) =>
        set((state) => {
          if (!nodeId) return state;
          const snap = cloneGraph(state.sim.nodes, state.sim.edges);
          const past = [...state.history.past, snap].slice(-MAX_HISTORY);
          const nodes = state.sim.nodes.filter((n) => n.id !== nodeId);
          const edges = state.sim.edges.filter(
            (e) =>
              e.from !== nodeId &&
              e.to !== nodeId &&
              e.sourceNodeId !== nodeId &&
              e.targetNodeId !== nodeId
          );
          const nextSelected = nodes[0]?.id || null;
          return {
            bom: generateBom(state.calcResults, nodes),
            history: { past, future: [] },
            sim: {
              ...state.sim,
              isCanvasDirty: true,
              validationResult: null,
              nodes,
              edges,
              selectedNodeId: nextSelected,
              selectedNodeIds: nextSelected ? [nextSelected] : [],
              selectedEdgeId: null,
            },
          };
        }),

      deleteNodes: (nodeIds) =>
        set((state) => {
          const idSet = new Set(nodeIds || []);
          if (idSet.size === 0) return state;
          const snap = cloneGraph(state.sim.nodes, state.sim.edges);
          const past = [...state.history.past, snap].slice(-MAX_HISTORY);
          const nodes = state.sim.nodes.filter((n) => !idSet.has(n.id));
          const edges = state.sim.edges.filter(
            (e) =>
              !idSet.has(e.from) &&
              !idSet.has(e.to) &&
              !idSet.has(e.sourceNodeId) &&
              !idSet.has(e.targetNodeId)
          );
          const nextSelected = nodes[0]?.id || null;
          return {
            bom: generateBom(state.calcResults, nodes),
            history: { past, future: [] },
            sim: {
              ...state.sim,
              isCanvasDirty: true,
              validationResult: null,
              nodes,
              edges,
              selectedNodeId: nextSelected,
              selectedNodeIds: nextSelected ? [nextSelected] : [],
              selectedEdgeId: null,
            },
          };
        }),

      // --- Miro-Style Wire / Edge Management ---
      addWire: ({
        sourceNodeId = null,
        sourcePort = 'right',
        sourceTap = null,
        targetNodeId,
        targetPort = 'left',
        wireType = 'pipe',
        waypoints = [],
        label = null,
        showLabel = false,
      }) =>
        set((state) => {
          if (!targetNodeId) return state;
          if (!sourceTap && (!sourceNodeId || sourceNodeId === targetNodeId)) {
            return state;
          }

          if (!sourceTap) {
            const exists = state.sim.edges.some(
              (e) =>
                !e.sourceTap &&
                (((e.sourceNodeId || e.from) === sourceNodeId &&
                  (e.targetNodeId || e.to) === targetNodeId &&
                  (e.sourcePort || '') === sourcePort &&
                  (e.targetPort || '') === targetPort) ||
                  ((e.sourceNodeId || e.from) === targetNodeId &&
                    (e.targetNodeId || e.to) === sourceNodeId &&
                    (e.sourcePort || '') === targetPort &&
                    (e.targetPort || '') === sourcePort))
            );
            if (exists) return state;
          }

          const snap = cloneGraph(state.sim.nodes, state.sim.edges);
          const past = [...state.history.past, snap].slice(-MAX_HISTORY);

          const srcNode = sourceNodeId
            ? state.sim.nodes.find((n) => n.id === sourceNodeId)
            : null;
          const dstNode = state.sim.nodes.find((n) => n.id === targetNodeId);
          const isInst = dstNode?.type === 'pg' || dstNode?.type === 'rv';
          const isBranch =
            dstNode?.type === 'purging_point' ||
            dstNode?.type === 'offtake_point' ||
            srcNode?.type === 'purging_point' ||
            srcNode?.type === 'offtake_point';

          const pipeSize =
            wireType === 'sensing'
              ? 0.5
              : (isBranch
                  ? dstNode?.type === 'purging_point' || dstNode?.type === 'offtake_point'
                    ? dstNode.nominalSize
                    : srcNode?.nominalSize
                  : srcNode?.nominalSize) || 4;

          const sensingFactor =
            state.calcResults?.regulatorSizing?.sensingLineFactor || 10;
          const sensingInches =
            state.calcResults?.regulatorSizing?.sensingLineInches || 60;
          const defaultSensingLabel =
            label ||
            (dstNode?.type === 'ssv'
              ? `${sensingFactor}D Sensing (${sensingInches}")`
              : dstNode?.type === 'reg'
              ? 'Regulator Impulse'
              : `${sensingFactor}D Sensing (${sensingInches}")`);

          const id = `${wireType === 'sensing' ? 's' : 'w'}-${Date.now()
            .toString()
            .slice(-5)}`;
          const newEdge = {
            id,
            from: sourceNodeId || sourceTap?.edgeId || '',
            to: targetNodeId,
            sourceNodeId: sourceNodeId || null,
            sourcePort: sourceTap ? 'tap' : sourcePort,
            sourceTap: sourceTap ? { edgeId: sourceTap.edgeId, t: sourceTap.t } : null,
            targetNodeId,
            targetPort,
            kind:
              wireType === 'sensing'
                ? 'sensing'
                : isBranch
                ? 'branch'
                : isInst
                ? 'instrument'
                : 'process',
            wireType,
            zone: wireType === 'sensing' ? 'sensing' : srcNode?.zone || 'regulated',
            nominalSize: pipeSize,
            pipeSizeInch: pipeSize,
            sensingSize:
              wireType === 'sensing' ? state.defaultSensingSize || '1/2"' : undefined,
            oletType:
              wireType === 'sensing' ? state.defaultSensingOlet || 'TOL' : undefined,
            hostPipeDia: wireType === 'sensing' ? null : undefined,
            waypoints: Array.isArray(waypoints) ? waypoints : [],
            label: wireType === 'sensing' ? defaultSensingLabel : label || '',
            showLabel: wireType === 'sensing' ? showLabel !== false : false,
            labelT: 0.5,
          };

          return {
            history: { past, future: [] },
            sim: {
              ...state.sim,
              isCanvasDirty: true,
              validationResult: null,
              edges: [...state.sim.edges, newEdge],
              selectedEdgeId: id,
              selectedNodeId: null,
              selectedNodeIds: [],
            },
          };
        }),

      updateEdge: (edgeId, patch) =>
        set((state) => ({
          sim: {
            ...state.sim,
            isCanvasDirty: true,
            edges: state.sim.edges.map((e) => {
              if (e.id !== edgeId) return e;
              const next = { ...e, ...patch };
              if (patch.pipeSizeInch !== undefined) {
                next.nominalSize = patch.pipeSizeInch;
              }
              if (patch.wireType !== undefined) {
                next.kind =
                  patch.wireType === 'sensing'
                    ? 'sensing'
                    : e.kind === 'sensing'
                    ? 'process'
                    : e.kind;
              }
              return next;
            }),
          },
        })),

      resetEdgeRoute: (edgeId) =>
        set((state) => {
          const snap = cloneGraph(state.sim.nodes, state.sim.edges);
          const past = [...state.history.past, snap].slice(-MAX_HISTORY);
          return {
            history: { past, future: [] },
            sim: {
              ...state.sim,
              isCanvasDirty: true,
              edges: state.sim.edges.map((e) =>
                e.id === edgeId ? { ...e, waypoints: [] } : e
              ),
            },
          };
        }),

      deleteEdge: (edgeId) =>
        set((state) => {
          if (!edgeId) return state;
          const snap = cloneGraph(state.sim.nodes, state.sim.edges);
          const past = [...state.history.past, snap].slice(-MAX_HISTORY);
          // Also remove any child sensing T-branches anchored solely to the deleted edge
          const remaining = state.sim.edges.filter(
            (e) => e.id !== edgeId && e.sourceTap?.edgeId !== edgeId
          );
          return {
            history: { past, future: [] },
            sim: {
              ...state.sim,
              isCanvasDirty: true,
              validationResult: null,
              edges: remaining,
              selectedEdgeId:
                state.sim.selectedEdgeId === edgeId
                  ? null
                  : state.sim.selectedEdgeId,
            },
          };
        }),

      // --- Runtime-Only Reset (NEVER overwrites custom nodes, edges, or waypoints!) ---
      resetSimulation: () =>
        set((state) => ({
          sim: {
            ...state.sim,
            inletPressure: state.sourcePressure,
            demandLoad: 100,
            setpoint: state.reqPressure,
            tripLimit: Math.max(22, state.reqPressure + 7),
            rvSetPressure: Math.max(18, state.reqPressure + 3),
            ssvTripped: false,
            nodes: state.sim.nodes.map((n) =>
              n.type === 'bv'
                ? { ...n, isOpen: true }
                : n.type === 'reg_ssv'
                ? { ...n, ssvTripped: false }
                : n.type === 'purging_point' || n.type === 'offtake_point'
                ? { ...n, isOpen: false }
                : n
            ),
          },
        })),

      applyScenarioPreset: (preset) => {
        const state = get();
        state.resetSimulation();
        if (state.sim.simMode === 'edit') {
          state.startSimulation();
        }
        if (preset === 'closed') {
          set((s) => ({
            sim: {
              ...s.sim,
              nodes: s.sim.nodes.map((n) =>
                n.id === 'bv-1' || (n.type === 'bv' && n.zone === 'inlet')
                  ? { ...n, isOpen: false }
                  : n
              ),
            },
          }));
        } else if (preset === 'overpressure') {
          set((s) => ({
            sim: {
              ...s.sim,
              setpoint: Math.max(24, s.sim.tripLimit + 2),
              ssvTripped: true,
            },
          }));
        }
      },
    }),
    {
      name: 'cms-auto-designer-v3',
      version: 3,
      merge: (persistedState, currentState) => {
        if (!persistedState || typeof persistedState !== 'object') return currentState;
        const pConst = persistedState.constants || {};
        const minOp =
          pConst.minOperatingPressurePsig ??
          pConst.minOperatingPressure ??
          currentState.constants.minOperatingPressurePsig;
        const reqP = persistedState.reqPressure ?? currentState.reqPressure;
        const mergedConstants = {
          ...currentState.constants,
          ...pConst,
          minOperatingPressure: minOp,
          minOperatingPressurePsig: minOp,
          regulatorP1Psig: pConst.isP1Custom
            ? pConst.regulatorP1Psig ?? minOp
            : minOp,
          isP1Custom: Boolean(pConst.isP1Custom),
          regulatorP2Psig: pConst.isP2Custom
            ? pConst.regulatorP2Psig ?? reqP
            : reqP,
          isP2Custom: Boolean(pConst.isP2Custom),
          sensingLineFactor: [4, 5, 7, 10].includes(Number(pConst.sensingLineFactor))
            ? Number(pConst.sensingLineFactor)
            : 10,
          meterLinePressurePsig: pConst.isMeterLinePCustom
            ? pConst.meterLinePressurePsig ?? reqP
            : reqP,
          isMeterLinePCustom: Boolean(pConst.isMeterLinePCustom),
          pressureFactorMode: pConst.pressureFactorMode === 'custom' ? 'custom' : 'auto',
          customPressureFactor:
            Number(pConst.customPressureFactor) > 0
              ? Number(pConst.customPressureFactor)
              : Number(((reqP + 14.73) / 14.73).toFixed(4)),
        };
        const mergedRuns = Array.isArray(persistedState.meterRuns)
          ? persistedState.meterRuns.map((r) => ({
              customLinePressurePsig: null,
              customPressureFactor: null,
              selectedMeterPipeSize: r.selectedMeterPipeSize ?? r.selectedMeterSize ?? null,
              ...r,
            }))
          : currentState.meterRuns;
        const mergedState = {
          ...currentState,
          ...persistedState,
          pdfMetadata: {
            ...defaultPdfMetadata,
            ...(persistedState.pdfMetadata || {}),
          },
          pdfSelectedBomKeys: Array.isArray(persistedState.pdfSelectedBomKeys)
            ? persistedState.pdfSelectedBomKeys
            : null,
          includeFullBomPage:
            persistedState.includeFullBomPage === undefined
              ? true
              : Boolean(persistedState.includeFullBomPage),
          meterRuns: mergedRuns,
          constants: mergedConstants,
        };
        const derived = computeDerived(mergedState, mergedState.sim?.nodes || []);
        return {
          ...mergedState,
          calcResults: derived.calcResults,
        };
      },
      partialize: (state) => ({
        activeTab: state.activeTab,
        theme: state.theme,
        projectTitle: state.projectTitle,
        pdfMetadata: state.pdfMetadata,
        pdfSelectedBomKeys: state.pdfSelectedBomKeys,
        includeFullBomPage: state.includeFullBomPage,
        sourcePressure: state.sourcePressure,
        reqPressure: state.reqPressure,
        meterRuns: state.meterRuns,
        constants: state.constants,
        regulatorBrand: state.regulatorBrand,
        regulatorModelId: state.regulatorModelId,
        meterFamily: state.meterFamily,
        calcResults: state.calcResults,
        bom: state.bom,
        sim: {
          ...state.sim,
          validationResult: null,
        },
      }),
    }
  )
);

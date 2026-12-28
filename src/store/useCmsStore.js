import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { SAMPLE_PRESETS } from '../catalogs/cmsCatalog.js';
import {
  getBrandById,
  getModelById,
  normalizeRegulatorBrandId,
} from '../engine/regulatorCatalog.js';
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

function pruneOrphanedTapEdges(edges) {
  let curr = edges;
  while (true) {
    const validIds = new Set(curr.map((e) => e.id));
    const next = curr.filter((e) => !e.sourceTap?.edgeId || validIds.has(e.sourceTap.edgeId));
    if (next.length === curr.length) return curr;
    curr = next;
  }
}

function buildPipeTapEdge(targetNode, hostEdge, t) {
  const isPurgeOrOfftake =
    targetNode.type === 'purging_point' || targetNode.type === 'offtake_point';
  const targetPort = targetNode.type === 'offtake_point' ? 'top' : 'bottom';
  const clampedT = Math.min(0.95, Math.max(0.05, Number(t) || 0.5));
  const pipeSize = Number(targetNode.nominalSize) || (targetNode.type === 'pg' ? 0.5 : 1);
  return {
    id: `w-${Date.now().toString().slice(-5)}-${Math.random().toString(36).slice(2, 5)}`,
    from: hostEdge.id,
    to: targetNode.id,
    sourceNodeId: null,
    sourcePort: 'tap',
    sourceTap: { edgeId: hostEdge.id, t: Number(clampedT.toFixed(4)) },
    targetNodeId: targetNode.id,
    targetPort,
    kind: isPurgeOrOfftake ? 'branch' : 'instrument',
    wireType: 'pipe',
    zone: hostEdge.zone || targetNode.zone || 'regulated',
    nominalSize: pipeSize,
    pipeSizeInch: pipeSize,
    waypoints: [],
    label: '',
    showLabel: false,
    labelT: 0.5,
  };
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

    const newEdgeId = `${e.wireType === 'sensing' ? 's' : 'w'}-${stamp}-tap-${idx}`;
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
  constants: {
    ...DEFAULT_PRESET.constants,
    regulatorBrand: 'fisher_ezr',
    c1Mode: 'fixed',
    valveC1: DEFAULT_PRESET.constants.valveC1 ?? 35,
    valveCoeffC1: DEFAULT_PRESET.constants.valveC1 ?? 35,
  },
  regulatorBrand: 'fisher_ezr',
  regulatorModelId: 'fisher_ezr',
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
      bomExtraQtyByKey: {}, // additive safety/spare deltas keyed by normalized BOM key
      customBomItems: [], // manually entered custom BOM items (pipe lengths, gasket sets, etc.)
      showSpareTagOnPdf: true, // show "(12 NOS, +2 spare)" on Page 1 BOM
      calcResults: initialDerived.calcResults,
      bom: [],

      // Transient UI state (not persisted)
      syncPromptOpen: false,
      pdfModalOpen: false,
      sensingDrawMode: false,
      draggingPaletteType: null,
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

      // --- BOM Safety / Spare Extra Quantity (additive delta map, never overwrites canvas counts) ---
      incrementBomExtraQty: (key, delta = 1) =>
        set((state) => {
          if (!key) return state;
          const current = Math.floor(Number(state.bomExtraQtyByKey?.[key]) || 0);
          const nextVal = Math.max(0, current + Math.floor(Number(delta) || 0));
          const next = { ...(state.bomExtraQtyByKey || {}) };
          if (nextVal > 0) next[key] = nextVal;
          else delete next[key];
          return { bomExtraQtyByKey: next };
        }),

      setBomExtraQty: (key, extraQty) =>
        set((state) => {
          if (!key) return state;
          const nextVal = Math.max(0, Math.floor(Number(extraQty) || 0));
          const next = { ...(state.bomExtraQtyByKey || {}) };
          if (nextVal > 0) next[key] = nextVal;
          else delete next[key];
          return { bomExtraQtyByKey: next };
        }),

      resetBomExtraQty: (key) =>
        set((state) => {
          if (!key || !(key in (state.bomExtraQtyByKey || {}))) return state;
          const next = { ...state.bomExtraQtyByKey };
          delete next[key];
          return { bomExtraQtyByKey: next };
        }),

      resetAllBomExtraQtys: () => set({ bomExtraQtyByKey: {} }),

      // --- Manual / Custom BOM Items (Line Pipe lengths, Gasket/Bolt Sets, Field Additions) ---
      addCustomBomItem: ({ description, category = 'Line Pipe', qty = 1, unit = 'METER' }) => {
        const trimmed = String(description || '').trim();
        if (!trimmed) return null;
        const parsedQty = Math.max(0.01, Number(qty) || 1);
        const cleanQty = Number.isInteger(parsedQty)
          ? parsedQty
          : Number(parsedQty.toFixed(2));
        const id = `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const newItem = {
          id,
          description: trimmed,
          category: String(category || 'Line Pipe').trim(),
          qty: cleanQty,
          unit: String(unit || 'METER').trim().toUpperCase(),
        };
        set((state) => {
          const nextCustom = [...(state.customBomItems || []), newItem];
          // Auto-select in Page 1 PDF BOM if user already has an explicit selection array
          const nextSelected = Array.isArray(state.pdfSelectedBomKeys)
            ? Array.from(new Set([...state.pdfSelectedBomKeys, id]))
            : state.pdfSelectedBomKeys;
          return {
            customBomItems: nextCustom,
            pdfSelectedBomKeys: nextSelected,
          };
        });
        return newItem;
      },

      updateCustomBomItem: (id, patch = {}) =>
        set((state) => ({
          customBomItems: (state.customBomItems || []).map((item) => {
            if (item.id !== id) return item;
            const nextQty =
              patch.qty !== undefined
                ? Math.max(0.01, Number(patch.qty) || 1)
                : item.qty;
            return {
              ...item,
              ...(patch.description !== undefined
                ? { description: String(patch.description).trim() || item.description }
                : {}),
              ...(patch.category !== undefined ? { category: patch.category } : {}),
              ...(patch.unit !== undefined
                ? { unit: String(patch.unit).trim().toUpperCase() }
                : {}),
              qty: Number.isInteger(nextQty) ? nextQty : Number(nextQty.toFixed(2)),
            };
          }),
        })),

      removeCustomBomItem: (id) =>
        set((state) => {
          const nextCustom = (state.customBomItems || []).filter((item) => item.id !== id);
          const nextExtras = { ...(state.bomExtraQtyByKey || {}) };
          delete nextExtras[id];
          const nextSelected = Array.isArray(state.pdfSelectedBomKeys)
            ? state.pdfSelectedBomKeys.filter((k) => k !== id)
            : state.pdfSelectedBomKeys;
          return {
            customBomItems: nextCustom,
            bomExtraQtyByKey: nextExtras,
            pdfSelectedBomKeys: nextSelected,
          };
        }),

      setShowSpareTagOnPdf: (bool) => set({ showSpareTagOnPdf: Boolean(bool) }),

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
            meterType: 'turbine',
            customLinePressurePsig: null,
            customPressureFactor: null,
            selectedMeterPipeSize: null,
          };
          const meterRuns = [...state.meterRuns, newRun];
          const next = { ...state, meterRuns };
          return { meterRuns, ...computeDerived(next) };
        }),

      setRunMeterType: (runId, meterType) =>
        set((state) => {
          const normalized =
            meterType === 'diaphragm' || meterType === 'rotary' ? meterType : 'turbine';
          const meterRuns = state.meterRuns.map((r) =>
            r.id === runId
              ? { ...r, meterType: normalized, selectedMeterPipeSize: null }
              : r
          );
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
          } else if (key === 'c1Mode') {
            nextConstants.c1Mode = value === 'table' ? 'table' : 'fixed';
          } else if (key === 'valveC1' || key === 'valveCoeffC1') {
            const num = Number(value);
            nextConstants.valveC1 = num;
            nextConstants.valveCoeffC1 = num;
          } else if (key === 'regulatorBrand') {
            const brand = getBrandById(value);
            nextConstants.regulatorBrand = brand.id;
            const next = {
              ...state,
              regulatorBrand: brand.id,
              regulatorModelId: brand.id,
              constants: nextConstants,
            };
            const derived = computeDerived(next);
            return {
              regulatorBrand: brand.id,
              regulatorModelId: brand.id,
              constants: nextConstants,
              ...derived,
            };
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
          const nextConstants = {
            ...state.constants,
            regulatorBrand: brand.id,
          };
          const next = {
            ...state,
            regulatorBrand: brand.id,
            regulatorModelId: brand.id,
            constants: nextConstants,
          };
          return {
            regulatorBrand: brand.id,
            regulatorModelId: brand.id,
            constants: nextConstants,
            ...computeDerived(next),
          };
        }),

      setRegulatorModel: (modelId) =>
        set((state) => {
          const brand = getBrandById(modelId || state.regulatorBrand);
          const nextConstants = {
            ...state.constants,
            regulatorBrand: brand.id,
          };
          const next = {
            ...state,
            regulatorBrand: brand.id,
            regulatorModelId: brand.id,
            constants: nextConstants,
          };
          return {
            regulatorBrand: brand.id,
            regulatorModelId: brand.id,
            constants: nextConstants,
            ...computeDerived(next),
          };
        }),

      setMeterFamily: (meterFamily) =>
        set((state) => {
          const normalized =
            meterFamily === 'diaphragm' || meterFamily === 'rotary' ? meterFamily : 'turbine';
          const meterRuns = state.meterRuns.map((r) => ({
            ...r,
            meterType: normalized,
            selectedMeterPipeSize: null,
          }));
          const next = { ...state, meterFamily: normalized, meterRuns };
          return { meterFamily: normalized, meterRuns, ...computeDerived(next) };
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
              meterType: r.meterType || 'turbine',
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
              regulatorBrand: 'fisher_ezr',
              c1Mode: 'fixed',
              valveC1: preset.constants.valveC1 ?? 35,
              valveCoeffC1: preset.constants.valveC1 ?? 35,
              meterLinePressurePsig: preset.reqPressure,
              isMeterLinePCustom: false,
              pressureFactorMode: 'auto',
              customPressureFactor: Number(((preset.reqPressure + 14.73) / 14.73).toFixed(4)),
            },
            regulatorBrand: 'fisher_ezr',
            regulatorModelId: 'fisher_ezr',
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
            regulatorBrand: 'fisher_ezr',
            regulatorModelId: 'fisher_ezr',
            bomExtraQtyByKey: {},
            customBomItems: [],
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

      setDraggingPaletteType: (paletteType) =>
        set({ draggingPaletteType: paletteType || null }),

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
            if (n.type === 'reg' || n.type === 'reg_ssv') {
              const selReg = calc.regulatorSizing.selectedRegulator;
              const sizeStr = `${selReg.nominalSize}"`;
              return {
                ...n,
                setpoint: state.reqPressure,
                setpointPsig: n.type === 'reg_ssv' ? state.reqPressure : n.setpointPsig,
                nominalSize: selReg.nominalSize,
                sizeOption: sizeStr,
                label:
                  n.type === 'reg_ssv'
                    ? `${sizeStr} Reg + SSV`
                    : `${sizeStr} Regulator`,
                sublabel:
                  n.type === 'reg_ssv'
                    ? `${sizeStr} ${n.ansiClass || '150#'} ${selReg.brandName} Reg + SSV`
                    : selReg.displayName,
                series: selReg.series,
                brandId: selReg.brandId,
                brandName: selReg.brandName,
                maxCg: selReg.ratedCg,
                ratedCg: selReg.ratedCg,
                modelC1: selReg.tableC1,
              };
            }
            if (
              (n.type === 'tm' ||
                n.type === 'diaphragm_meter' ||
                n.type === 'rotary_meter') &&
              runs[tmIdx]
            ) {
              const run = runs[tmIdx++];
              const mSize = run.selectedPipeSize ?? run.selectedMeter.nominalSize;
              const sizeStr = run.selectedSizeLabel || `${mSize}"`;
              const gSize = run.selectedMeter.gSize;
              const nextType =
                run.meterType === 'diaphragm'
                  ? 'diaphragm_meter'
                  : run.meterType === 'rotary'
                  ? 'rotary_meter'
                  : 'tm';
              const nextLabel =
                nextType === 'diaphragm_meter'
                  ? `${sizeStr} ${gSize} Diaphragm`
                  : nextType === 'rotary_meter'
                  ? `${sizeStr} ${gSize} Rotary`
                  : `${sizeStr} ${gSize} + EVC`;
              return {
                ...n,
                type: nextType,
                nominalSize: mSize,
                sizeOption: sizeStr,
                gSize,
                rating: gSize,
                withFlange:
                  nextType === 'diaphragm_meter' ? mSize >= 2 : n.withFlange ?? true,
                label: nextLabel,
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
                const sizeStr = matchedRun.selectedSizeLabel || `${mSize}"`;
                const suffix = (n.label || '').match(/BV-\d+$/)?.[0] || 'BV';
                return {
                  ...n,
                  nominalSize: mSize,
                  sizeOption: sizeStr,
                  label: `${sizeStr} ${suffix}`,
                };
              }
            }
            if (n.type === 'outlet' && runs[outletIdx]) {
              const run = runs[outletIdx++];
              const mSize = run.selectedPipeSize ?? run.selectedMeter.nominalSize;
              const sizeStr = run.selectedSizeLabel || `${mSize}"`;
              return {
                ...n,
                nominalSize: mSize,
                sizeOption: sizeStr,
                sublabel: `${sizeStr} ANSI 150#`,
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
            nodes: state.sim.nodes.map((n) => {
              if (
                n.id !== nodeId ||
                !(
                  n.type === 'bv' ||
                  n.type === 'globe_valve' ||
                  n.type === 'butterfly_valve' ||
                  n.type === 'purging_point' ||
                  n.type === 'offtake_point'
                )
              ) {
                return n;
              }
              const currentlyOpen =
                n.type === 'purging_point' || n.type === 'offtake_point'
                  ? Boolean(n.isOpen)
                  : n.isOpen !== false;
              return { ...n, isOpen: !currentlyOpen };
            }),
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

      moveNodes: (
        positionsById,
        edgeWaypointsById = null,
        edgePatchesById = null,
        nodePatchesById = null
      ) =>
        set((state) => ({
          sim: {
            ...state.sim,
            isCanvasDirty: true,
            nodes: state.sim.nodes.map((n) => {
              const pos = positionsById[n.id];
              const extraPatch = nodePatchesById?.[n.id];
              if (!pos && !extraPatch) return n;
              return {
                ...n,
                ...(extraPatch || {}),
                ...(pos
                  ? {
                      x: Math.round(pos.x),
                      y: Math.round(pos.y),
                      tapX: n.tapX !== undefined ? Math.round(pos.x) : undefined,
                    }
                  : {}),
              };
            }),
            edges:
              edgeWaypointsById || edgePatchesById
                ? state.sim.edges.map((e) => {
                    const wp = edgeWaypointsById?.[e.id];
                    const ep = edgePatchesById?.[e.id];
                    if (!wp && !ep) return e;
                    return {
                      ...e,
                      ...(ep || {}),
                      ...(wp ? { waypoints: wp } : {}),
                    };
                  })
                : state.sim.edges,
          },
        })),

      attachNodeToPipe: (nodeId, hostEdgeId, t = 0.5, nextPos = null, pushHistory = false) =>
        set((state) => {
          const targetNode = state.sim.nodes.find((n) => n.id === nodeId);
          const hostEdge = state.sim.edges.find((e) => e.id === hostEdgeId);
          if (!targetNode || !hostEdge) return state;

          const snap = pushHistory ? cloneGraph(state.sim.nodes, state.sim.edges) : null;
          const nextHistory = snap
            ? { past: [...state.history.past, snap].slice(-MAX_HISTORY), future: [] }
            : state.history;

          const nextZone = hostEdge.zone || targetNode.zone || 'regulated';
          const updatedNode = {
            ...targetNode,
            ...(nextPos ? { x: Math.round(nextPos.x), y: Math.round(nextPos.y) } : {}),
            zone: nextZone,
            tapX: undefined,
            tapY: undefined,
          };

          const targetPort = targetNode.type === 'offtake_point' ? 'top' : 'bottom';
          const cleanedEdges = state.sim.edges.filter(
            (e) =>
              !(
                e.wireType !== 'sensing' &&
                e.kind !== 'sensing' &&
                ((e.targetNodeId || e.to) === nodeId ||
                  (e.sourceNodeId || e.from) === nodeId) &&
                (!e.targetPort || e.targetPort === targetPort || e.sourcePort === targetPort)
              )
          );
          const tapEdge = buildPipeTapEdge(updatedNode, hostEdge, t);

          const nextNodes = state.sim.nodes.map((n) => (n.id === nodeId ? updatedNode : n));
          return {
            bom: generateBom(state.calcResults, nextNodes),
            history: nextHistory,
            sim: {
              ...state.sim,
              isCanvasDirty: true,
              validationResult: null,
              nodes: nextNodes,
              edges: [...cleanedEdges, tapEdge],
              selectedNodeId: nodeId,
              selectedNodeIds: [nodeId],
              selectedEdgeId: null,
            },
          };
        }),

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
          const targetNode = state.sim.nodes.find((n) => n.id === nodeId);
          const shouldFlipCheckPorts =
            targetNode?.type === 'check_valve' && Math.abs(deltaDeg) === 180;
          const swapLR = (portId) =>
            portId === 'left' ? 'right' : portId === 'right' ? 'left' : portId;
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
              edges: shouldFlipCheckPorts
                ? state.sim.edges.map((e) => {
                    const srcId = e.sourceNodeId || e.from;
                    const dstId = e.targetNodeId || e.to;
                    if (srcId !== nodeId && dstId !== nodeId) return e;
                    return {
                      ...e,
                      sourcePort: srcId === nodeId ? swapLR(e.sourcePort) : e.sourcePort,
                      targetPort: dstId === nodeId ? swapLR(e.targetPort) : e.targetPort,
                    };
                  })
                : state.sim.edges,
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

      addNodeFromPalette: (paletteItem, x, y, tapAttach = null) =>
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
          const isDiaphragm = paletteItem.type === 'diaphragm_meter';
          const isRotary = paletteItem.type === 'rotary_meter';
          const isToggleValve =
            paletteItem.type === 'bv' ||
            paletteItem.type === 'globe_valve' ||
            paletteItem.type === 'butterfly_valve';
          const isFlangeable = [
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
          ].includes(paletteItem.type);
          const defaultWithFlange = isFlangeable
            ? isDiaphragm
              ? Number(nominalSize) >= 2
              : true
            : undefined;
          if (!gSize && isDiaphragm) {
            gSize =
              paletteItem.selectedRating ||
              (Number(nominalSize) < 1 ? 'G-4' : Number(nominalSize) < 2 ? 'G-10' : 'G-40');
          }
          if (!gSize && isRotary) {
            gSize = paletteItem.selectedRating || (Number(nominalSize) < 2 ? 'G-25' : 'G-40');
          }
          if (paletteItem.selectedRating && (isDiaphragm || isRotary)) {
            gSize = paletteItem.selectedRating;
            const szText = sizeSpec?.value || `${nominalSize}"`;
            label = `${szText} ${gSize} ${isDiaphragm ? 'Diaphragm' : 'Rotary'}`;
            sublabel = `${szText} ${gSize} ${isDiaphragm ? 'Diaphragm' : 'Rotary'} Meter`;
          }

          const p2Default =
            state.constants?.regulatorP2Psig ?? state.reqPressure ?? 15;
          const tripDefault =
            state.sim?.tripLimit || Math.max(22, p2Default + 7);
          const isRegLike = paletteItem.type === 'reg' || isRegSsv;
          const activeBrand = isRegLike
            ? getBrandById(state.constants?.regulatorBrand || state.regulatorBrand)
            : null;
          const matchedRegModel = activeBrand
            ? activeBrand.models.find((m) => m.size === Number(nominalSize)) ||
              activeBrand.models[activeBrand.models.length - 1]
            : null;

          const hostEdge = tapAttach?.edgeId
            ? state.sim.edges.find((e) => e.id === tapAttach.edgeId) || null
            : null;

          const newNode = {
            id,
            type: paletteItem.type,
            x: Math.round(x),
            y: Math.round(y),
            rotation: paletteItem.rotation || 0,
            label,
            sublabel: isRegLike
              ? `${sizeSpec?.value || `${nominalSize}"`} 150# ${activeBrand.name}${
                  isRegSsv ? ' Reg + SSV' : ''
                }`
              : sublabel,
            nominalSize,
            sizeOption: sizeSpec?.value || `${nominalSize}"`,
            ansiClass: '150#',
            schedule:
              paletteItem.type === 'elbow' || paletteItem.type === 'tee'
                ? 'Sch-40'
                : undefined,
            zone: hostEdge?.zone || paletteItem.defaultZone || 'regulated',
            withFlange: defaultWithFlange,
            brandId: isRegLike ? activeBrand.id : undefined,
            brandName: isRegLike ? activeBrand.name : undefined,
            series: isRegLike ? `${activeBrand.name} (Pilot Operated)` : undefined,
            maxCg: isRegLike ? matchedRegModel?.maxCg : undefined,
            ratedCg: isRegLike ? matchedRegModel?.maxCg : undefined,
            modelC1: isRegLike ? matchedRegModel?.c1 : undefined,
            pgSize: isPg ? sizeSpec?.pgSize || '1/2"' : undefined,
            oletType: isPg || isPurge || isRv ? 'TOL' : undefined,
            hostPipeDia: isPg ? null : undefined,
            isOpen: isToggleValve
              ? true
              : isPurge || isOfftake
              ? false
              : undefined,
            rating: gSize,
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
          const nextEdges = hostEdge
            ? [...state.sim.edges, buildPipeTapEdge(newNode, hostEdge, tapAttach.t)]
            : state.sim.edges;
          return {
            bom: generateBom(state.calcResults, nextNodes),
            history: { past, future: [] },
            sim: {
              ...state.sim,
              isCanvasDirty: true,
              validationResult: null,
              nodes: nextNodes,
              edges: nextEdges,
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
          const edges = pruneOrphanedTapEdges(
            state.sim.edges.filter(
              (e) =>
                e.from !== nodeId &&
                e.to !== nodeId &&
                e.sourceNodeId !== nodeId &&
                e.targetNodeId !== nodeId
            )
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
          const edges = pruneOrphanedTapEdges(
            state.sim.edges.filter(
              (e) =>
                !idSet.has(e.from) &&
                !idSet.has(e.to) &&
                !idSet.has(e.sourceNodeId) &&
                !idSet.has(e.targetNodeId)
            )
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
          const hostEdge = sourceTap?.edgeId
            ? state.sim.edges.find((e) => e.id === sourceTap.edgeId) || null
            : null;
          const isInst = dstNode?.type === 'pg' || dstNode?.type === 'rv';
          const isBranch =
            dstNode?.type === 'purging_point' ||
            dstNode?.type === 'offtake_point' ||
            srcNode?.type === 'purging_point' ||
            srcNode?.type === 'offtake_point';
          const isPipeMountTarget =
            wireType !== 'sensing' &&
            Boolean(sourceTap?.edgeId) &&
            (isInst ||
              dstNode?.type === 'purging_point' ||
              dstNode?.type === 'offtake_point');

          const pipeSize =
            wireType === 'sensing'
              ? 0.5
              : isPipeMountTarget
              ? Number(dstNode?.nominalSize) || (dstNode?.type === 'pg' ? 0.5 : 1)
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

          const clampedTapT = sourceTap
            ? Number(Math.min(0.95, Math.max(0.05, Number(sourceTap.t) || 0.5)).toFixed(4))
            : null;

          const id = `${wireType === 'sensing' ? 's' : 'w'}-${Date.now()
            .toString()
            .slice(-5)}`;
          const newEdge = {
            id,
            from: sourceNodeId || sourceTap?.edgeId || '',
            to: targetNodeId,
            sourceNodeId: sourceNodeId || null,
            sourcePort: sourceTap ? 'tap' : sourcePort,
            sourceTap: sourceTap ? { edgeId: sourceTap.edgeId, t: clampedTapT } : null,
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
            zone:
              wireType === 'sensing'
                ? 'sensing'
                : hostEdge?.zone || srcNode?.zone || 'regulated',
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

          // For single-port pipe-mounted components (PG, RV, Purging Point, Offtake),
          // replace any prior mount stem on that port and inherit the host pipe's zone.
          const baseEdges = isPipeMountTarget
            ? state.sim.edges.filter(
                (e) =>
                  !(
                    e.wireType !== 'sensing' &&
                    e.kind !== 'sensing' &&
                    ((e.targetNodeId || e.to) === targetNodeId ||
                      (e.sourceNodeId || e.from) === targetNodeId)
                  )
              )
            : state.sim.edges;

          const nextNodes =
            isPipeMountTarget && hostEdge?.zone
              ? state.sim.nodes.map((n) =>
                  n.id === targetNodeId
                    ? { ...n, zone: hostEdge.zone, tapX: undefined, tapY: undefined }
                    : n
                )
              : state.sim.nodes;

          return {
            history: { past, future: [] },
            sim: {
              ...state.sim,
              isCanvasDirty: true,
              validationResult: null,
              nodes: nextNodes,
              edges: [...baseEdges, newEdge],
              selectedEdgeId: isPipeMountTarget ? null : id,
              selectedNodeId: isPipeMountTarget ? targetNodeId : null,
              selectedNodeIds: isPipeMountTarget ? [targetNodeId] : [],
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
          // Also remove any child sensing / pipe-mounted edges anchored to the deleted edge (cascading)
          const remaining = pruneOrphanedTapEdges(
            state.sim.edges.filter((e) => e.id !== edgeId)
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
              n.type === 'bv' || n.type === 'globe_valve' || n.type === 'butterfly_valve'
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
          c1Mode: pConst.c1Mode === 'table' ? 'table' : 'fixed',
          valveC1: Number(pConst.valveCoeffC1 ?? pConst.valveC1) || 35,
          valveCoeffC1: Number(pConst.valveCoeffC1 ?? pConst.valveC1) || 35,
          regulatorBrand: normalizeRegulatorBrandId(
            pConst.regulatorBrand || persistedState.regulatorBrand
          ),
          customPressureFactor:
            Number(pConst.customPressureFactor) > 0
              ? Number(pConst.customPressureFactor)
              : Number(((reqP + 14.73) / 14.73).toFixed(4)),
        };
        const mergedRuns = Array.isArray(persistedState.meterRuns)
          ? persistedState.meterRuns.map((r) => ({
              meterType: r.meterType || persistedState.meterFamily || 'turbine',
              customLinePressurePsig: null,
              customPressureFactor: null,
              selectedMeterPipeSize: r.selectedMeterPipeSize ?? r.selectedMeterSize ?? null,
              ...r,
            }))
          : currentState.meterRuns;
        const normalizedBrand = normalizeRegulatorBrandId(
          mergedConstants.regulatorBrand || persistedState.regulatorBrand
        );
        const mergedState = {
          ...currentState,
          ...persistedState,
          regulatorBrand: normalizedBrand,
          regulatorModelId: normalizedBrand,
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
          bomExtraQtyByKey: Object.fromEntries(
            Object.entries(
              persistedState.bomExtraQtyByKey &&
                typeof persistedState.bomExtraQtyByKey === 'object'
                ? persistedState.bomExtraQtyByKey
                : {}
            )
              .map(([k, v]) => [k, Math.max(0, Math.floor(Number(v) || 0))])
              .filter(([, v]) => v > 0)
          ),
          customBomItems: Array.isArray(persistedState.customBomItems)
            ? persistedState.customBomItems
                .filter((c) => c && c.id && String(c.description || '').trim())
                .map((c) => ({
                  id: String(c.id),
                  description: String(c.description).trim(),
                  category: String(c.category || 'Line Pipe').trim(),
                  qty: Math.max(0.01, Number(c.qty) || 1),
                  unit: String(c.unit || 'NOS').trim().toUpperCase(),
                }))
            : [],
          showSpareTagOnPdf: persistedState.showSpareTagOnPdf !== false,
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
        bomExtraQtyByKey: state.bomExtraQtyByKey,
        customBomItems: state.customBomItems,
        showSpareTagOnPdf: state.showSpareTagOnPdf,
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

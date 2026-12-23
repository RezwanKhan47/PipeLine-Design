import React, { useState } from 'react';
import { useCmsStore } from '../../store/useCmsStore';

const STANDARD_PIPE_SIZES = [1, 1.5, 2, 3, 4, 6, 8, 10, 12];

const TURBINE_G_BY_SIZE = {
  2: 'G-65',
  3: 'G-160',
  4: 'G-250',
  6: 'G-650',
  8: 'G-1600',
  10: 'G-2500',
  12: 'G-4000',
};

export const COMPONENT_SIZE_OPTIONS = {
  drs: STANDARD_PIPE_SIZES.filter((s) => s >= 2).map((s) => ({
    value: `${s}"`,
    nominalSize: s,
    label: 'INLET SOURCE',
    sublabel: `${s}" · 150#`,
  })),
  outlet: STANDARD_PIPE_SIZES.map((s) => ({
    value: `${s}"`,
    nominalSize: s,
    label: 'OUTLET SOURCE',
    sublabel: `${s}" ANSI 150#`,
  })),
  tee: STANDARD_PIPE_SIZES.map((s) => ({
    value: `${s}"`,
    nominalSize: s,
    label: `${s}" Tee`,
    sublabel: `${s}" Sch-40`,
  })),
  reducer: STANDARD_PIPE_SIZES.map((s) => ({
    value: `${s}"`,
    nominalSize: s,
    label: `${s}"`,
    sublabel: 'Reducer / Expander',
  })),
  expander: STANDARD_PIPE_SIZES.map((s) => ({
    value: `${s}"`,
    nominalSize: s,
    label: `${s}"`,
    sublabel: 'Reducer / Expander',
  })),
  ij: STANDARD_PIPE_SIZES.map((s) => ({
    value: `${s}"`,
    nominalSize: s,
    label: `${s}" IJ`,
    sublabel: `${s}" ANSI 150#`,
  })),
  bv: STANDARD_PIPE_SIZES.map((s) => ({
    value: `${s}"`,
    nominalSize: s,
    label: `${s}" BV`,
    sublabel: `${s}" Full-Bore Ball Valve`,
  })),
  fs: [2, 3, 4, 6, 8, 10].map((s) => ({
    value: `${s}"`,
    nominalSize: s,
    label: `${s}" FS`,
    sublabel: `${s}" Filter Separator`,
  })),
  dgf: [2, 3, 4, 6, 8, 10].map((s) => ({
    value: `${s}"`,
    nominalSize: s,
    label: `${s}" Filter`,
    sublabel: `${s}" 5µm Dry Gas Filter`,
  })),
  ssv: [2, 3, 4, 6].map((s) => ({
    value: `${s}"`,
    nominalSize: s,
    label: `${s}" SSV`,
    sublabel: `${s}" Slam-Shut Valve`,
  })),
  reg: [1, 2, 3, 4, 6].map((s) => ({
    value: `${s}"`,
    nominalSize: s,
    label: `${s}" Regulator`,
    sublabel: `${s}" 150# Pilot Regulator`,
  })),
  reg_ssv: [1, 2, 3, 4, 6].map((s) => ({
    value: `${s}"`,
    nominalSize: s,
    label: `${s}" Reg + SSV`,
    sublabel: `${s}" 150# Regulator with SSV`,
  })),
  rv: [1, 1.5, 2].map((s) => ({
    value: `${s}"`,
    nominalSize: s,
    label: `${s}" RV`,
    sublabel: `${s}" Relief Valve`,
  })),
  pg: [
    { value: '1/2"', pgSize: '1/2"', nominalSize: 0.5, maxScale: 100, label: 'PG (1/2")', sublabel: '1/2" 0–100 psig Gauge' },
    { value: '3/4"', pgSize: '3/4"', nominalSize: 0.75, maxScale: 100, label: 'PG (3/4")', sublabel: '3/4" 0–100 psig Gauge' },
    { value: '1"', pgSize: '1"', nominalSize: 1, maxScale: 100, label: 'PG (1")', sublabel: '1" 0–100 psig Gauge' },
  ],
  tm: [2, 3, 4, 6, 8, 10, 12].map((s) => ({
    value: `${s}"`,
    nominalSize: s,
    gSize: TURBINE_G_BY_SIZE[s] || 'G-250',
    label: `${s}" ${TURBINE_G_BY_SIZE[s] || 'G-250'} + EVC`,
    sublabel: `${s}" Turbine Meter`,
  })),
  purging_point: [
    { value: '1/2"', nominalSize: 0.5, label: '1/2" PURGE', sublabel: '1/2" 150# Purging Point' },
    { value: '1"', nominalSize: 1, label: '1" PURGE', sublabel: '1" 150# Purging Point' },
    { value: '2"', nominalSize: 2, label: '2" PURGE', sublabel: '2" 150# Purging Point' },
  ],
  offtake_point: [2, 3, 4, 6].map((s) => ({
    value: `${s}"`,
    nominalSize: s,
    label: `${s}" OFFTAKE`,
    sublabel: `${s}" 150# Offtake Point`,
  })),
};

export const PALETTE_GROUPS = [
  {
    title: 'Sources & Outlets',
    items: [
      {
        type: 'drs',
        name: 'Inlet Source',
        defaultLabel: 'INLET SOURCE',
        defaultSublabel: '4" · 150#',
        defaultSize: '4"',
        defaultZone: 'inlet',
        icon: (
          <svg width="24" height="24" viewBox="0 0 24 24" className="shrink-0">
            <rect x="2" y="6" width="14" height="12" rx="2" fill="#EFF6FF" stroke="#2563EB" strokeWidth="1.5" />
            <path d="M16 12H22M19 9L22 12L19 15" stroke="#2563EB" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        ),
      },
      {
        type: 'outlet',
        name: 'Outlet Source',
        defaultLabel: 'OUTLET SOURCE',
        defaultSublabel: '4" ANSI 150#',
        defaultSize: '4"',
        defaultZone: 'regulated',
        icon: (
          <svg width="24" height="24" viewBox="0 0 24 24" className="shrink-0">
            <path d="M2 12H10M10 7L16 12L10 17V7Z" fill="#ECFDF5" stroke="#059669" strokeWidth="1.5" />
            <circle cx="19" cy="12" r="3" fill="#059669" />
          </svg>
        ),
      },
      {
        type: 'offtake_point',
        name: 'Offtake Point',
        defaultLabel: '4" OFFTAKE',
        defaultSublabel: '4" 150# Offtake Point',
        defaultSize: '4"',
        defaultZone: 'regulated',
        icon: (
          <svg width="24" height="24" viewBox="0 0 24 24" className="shrink-0">
            <line x1="12" y1="2" x2="12" y2="7" stroke="#475569" strokeWidth="1.75" />
            <polygon points="7,7 12,11 17,7" fill="#FFFFFF" stroke="#475569" strokeWidth="1.4" />
            <polygon points="7,15 12,11 17,15" fill="#FFFFFF" stroke="#475569" strokeWidth="1.4" />
            <line x1="12" y1="15" x2="12" y2="19" stroke="#475569" strokeWidth="1.75" />
            <line x1="7" y1="19" x2="17" y2="19" stroke="#475569" strokeWidth="2.2" strokeLinecap="round" />
            <line x1="9" y1="22" x2="15" y2="22" stroke="#475569" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        ),
      },
    ],
  },
  {
    title: 'Piping & Fittings',
    items: [
      {
        type: 'tee',
        name: 'Pipe / 90° Elbow / Tee',
        defaultLabel: '6" Tee',
        defaultSublabel: '6" Sch-40',
        defaultSize: '6"',
        defaultZone: 'regulated',
        icon: (
          <svg width="24" height="24" viewBox="0 0 24 24" className="shrink-0">
            <line x1="2" y1="12" x2="22" y2="12" stroke="#475569" strokeWidth="3" strokeLinecap="round" />
          </svg>
        ),
      },
      {
        type: 'reducer',
        name: 'Reducer / Expander',
        defaultLabel: '4"',
        defaultSublabel: 'Reducer / Expander',
        defaultSize: '4"',
        defaultZone: 'inlet',
        icon: (
          <svg width="24" height="24" viewBox="0 0 24 24" className="shrink-0">
            <polygon points="4,6 20,9 20,15 4,18" fill="#F1F5F9" stroke="#475569" strokeWidth="1.5" />
          </svg>
        ),
      },
      {
        type: 'ij',
        name: 'Insulating Joint (IJ)',
        defaultLabel: '4" IJ',
        defaultSublabel: '4" ANSI 150#',
        defaultSize: '4"',
        defaultZone: 'inlet',
        icon: (
          <svg width="24" height="24" viewBox="0 0 24 24" className="shrink-0">
            <line x1="2" y1="12" x2="9" y2="12" stroke="#475569" strokeWidth="2" />
            <rect x="9" y="7" width="6" height="10" rx="1" fill="#FFFBEB" stroke="#D97706" strokeWidth="1.5" />
            <line x1="15" y1="12" x2="22" y2="12" stroke="#475569" strokeWidth="2" />
          </svg>
        ),
      },
    ],
  },
  {
    title: 'Valves & Filtration',
    items: [
      {
        type: 'bv',
        name: 'Ball Valve',
        defaultLabel: '4" BV',
        defaultSublabel: '4" Full-Bore Ball Valve',
        defaultSize: '4"',
        defaultZone: 'regulated',
        icon: (
          <svg width="24" height="24" viewBox="0 0 24 24" className="shrink-0">
            <polygon points="4,7 12,12 4,17" fill="#EFF6FF" stroke="#2563EB" strokeWidth="1.5" />
            <polygon points="20,7 12,12 20,17" fill="#EFF6FF" stroke="#2563EB" strokeWidth="1.5" />
            <circle cx="12" cy="12" r="2.5" fill="#2563EB" />
          </svg>
        ),
      },
      {
        type: 'fs',
        name: 'Filter Separator (FS)',
        defaultLabel: '4" FS',
        defaultSublabel: '4" Filter Separator',
        defaultSize: '4"',
        defaultZone: 'inlet',
        icon: (
          <svg width="24" height="24" viewBox="0 0 24 24" className="shrink-0">
            <polygon points="12,3 20,11 12,19 4,11" fill="#F1F5F9" stroke="#475569" strokeWidth="1.5" />
            <line x1="12" y1="4" x2="12" y2="18" stroke="#2563EB" strokeDasharray="2 2" strokeWidth="1.4" />
            <line x1="12" y1="19" x2="12" y2="22" stroke="#475569" strokeWidth="1.5" />
          </svg>
        ),
      },
      {
        type: 'dgf',
        name: '5-Micron Dry Gas Filter',
        defaultLabel: '4" Filter',
        defaultSublabel: '4" 5µm Dry Gas Filter',
        defaultSize: '4"',
        defaultZone: 'inlet',
        icon: (
          <svg width="24" height="24" viewBox="0 0 24 24" className="shrink-0">
            <rect x="6" y="4" width="12" height="16" rx="2" fill="#F1F5F9" stroke="#475569" strokeWidth="1.5" />
            <line x1="6" y1="9" x2="18" y2="9" stroke="#2563EB" strokeDasharray="2 2" strokeWidth="1.5" />
            <line x1="6" y1="15" x2="18" y2="15" stroke="#2563EB" strokeDasharray="2 2" strokeWidth="1.5" />
          </svg>
        ),
      },
      {
        type: 'ssv',
        name: 'Slam-Shut Valve (SSV)',
        defaultLabel: '3" SSV',
        defaultSublabel: '3" Slam-Shut Valve',
        defaultSize: '3"',
        defaultZone: 'inlet',
        icon: (
          <svg width="24" height="24" viewBox="0 0 24 24" className="shrink-0">
            <polygon points="4,10 12,14 4,18" fill="#FEF2F2" stroke="#DC2626" strokeWidth="1.5" />
            <polygon points="20,10 12,14 20,18" fill="#FEF2F2" stroke="#DC2626" strokeWidth="1.5" />
            <line x1="12" y1="14" x2="12" y2="6" stroke="#DC2626" strokeWidth="1.5" />
            <rect x="8" y="4" width="8" height="4" rx="1" fill="#DC2626" />
          </svg>
        ),
      },
      {
        type: 'reg',
        name: 'Pilot Regulator',
        defaultLabel: '2" Regulator',
        defaultSublabel: '2" 150# Pilot Regulator',
        defaultSize: '2"',
        defaultZone: 'regulated',
        icon: (
          <svg width="24" height="24" viewBox="0 0 24 24" className="shrink-0">
            <polygon points="4,10 12,14 4,18" fill="#ECFDF5" stroke="#059669" strokeWidth="1.5" />
            <polygon points="20,10 12,14 20,18" fill="#ECFDF5" stroke="#059669" strokeWidth="1.5" />
            <path d="M7 9C7 5.5 17 5.5 17 9Z" fill="#059669" />
          </svg>
        ),
      },
      {
        type: 'reg_ssv',
        name: 'Regulator with SSV',
        defaultLabel: '2" Reg + SSV',
        defaultSublabel: '2" 150# Regulator with SSV',
        defaultSize: '2"',
        defaultZone: 'regulated',
        icon: (
          <svg width="24" height="24" viewBox="0 0 24 24" className="shrink-0">
            <polygon points="2,12 7,15 2,18" fill="#FEF2F2" stroke="#DC2626" strokeWidth="1.2" />
            <polygon points="12,12 7,15 12,18" fill="#FEF2F2" stroke="#DC2626" strokeWidth="1.2" />
            <line x1="7" y1="15" x2="7" y2="7" stroke="#DC2626" strokeWidth="1.3" />
            <rect x="4" y="4.5" width="6" height="3" rx="0.7" fill="#DC2626" />
            <polygon points="12,12 17,15 12,18" fill="#ECFDF5" stroke="#059669" strokeWidth="1.2" />
            <polygon points="22,12 17,15 22,18" fill="#ECFDF5" stroke="#059669" strokeWidth="1.2" />
            <line x1="17" y1="15" x2="17" y2="9" stroke="#059669" strokeWidth="1.3" />
            <path d="M13 9C13 5.5 21 5.5 21 9Z" fill="#059669" />
          </svg>
        ),
      },
      {
        type: 'rv',
        name: 'Relief Valve (RV)',
        defaultLabel: '1" RV',
        defaultSublabel: '1" Relief Valve',
        defaultSize: '1"',
        defaultZone: 'regulated',
        icon: (
          <svg width="24" height="24" viewBox="0 0 24 24" className="shrink-0">
            <path d="M12 20V12M12 12L7 7H17L12 12Z" fill="#FFFBEB" stroke="#D97706" strokeWidth="1.5" />
            <path d="M12 4V7" stroke="#D97706" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        ),
      },
      {
        type: 'purging_point',
        name: 'Purging Point',
        defaultLabel: '1" PURGE',
        defaultSublabel: '1" 150# Purging Point',
        defaultSize: '1"',
        defaultZone: 'regulated',
        icon: (
          <svg width="24" height="24" viewBox="0 0 24 24" className="shrink-0">
            <circle cx="12" cy="5" r="2.8" fill="#FFFFFF" stroke="#475569" strokeWidth="1.5" />
            <line x1="12" y1="8" x2="12" y2="10.5" stroke="#475569" strokeWidth="1.5" />
            <polygon points="7.5,10.5 12,14 16.5,10.5" fill="#FFFFFF" stroke="#475569" strokeWidth="1.4" />
            <polygon points="7.5,17.5 12,14 16.5,17.5" fill="#FFFFFF" stroke="#475569" strokeWidth="1.4" />
            <line x1="12" y1="17.5" x2="12" y2="22" stroke="#475569" strokeWidth="1.75" />
          </svg>
        ),
      },
    ],
  },
  {
    title: 'Instrumentation',
    items: [
      {
        type: 'pg',
        name: 'Pressure Gauge (PG)',
        defaultLabel: 'PG (1/2")',
        defaultSublabel: '1/2" 0–100 psig Gauge',
        defaultSize: '1/2"',
        defaultZone: 'regulated',
        icon: (
          <svg width="24" height="24" viewBox="0 0 24 24" className="shrink-0">
            <circle cx="12" cy="10" r="6" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.5" />
            <line x1="12" y1="10" x2="15" y2="7" stroke="#2563EB" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="12" y1="16" x2="12" y2="21" stroke="#475569" strokeWidth="1.5" />
          </svg>
        ),
      },
      {
        type: 'tm',
        name: 'Turbine Meter + EVC',
        defaultLabel: '6" G-650 + EVC',
        defaultSublabel: '6" Turbine Meter',
        defaultSize: '6"',
        defaultZone: 'regulated',
        icon: (
          <svg width="24" height="24" viewBox="0 0 24 24" className="shrink-0">
            <circle cx="12" cy="13" r="6" fill="#FFFFFF" stroke="#059669" strokeWidth="1.5" />
            <path d="M12 9V17M8 13H16" stroke="#059669" strokeWidth="1.5" />
            <rect x="8" y="3" width="8" height="4" rx="1" fill="#0F172A" />
          </svg>
        ),
      },
      {
        type: 'sensing_tool',
        name: '10D Sensing Line',
        isTool: true,
        shortcut: 'S',
        icon: (
          <svg width="24" height="24" viewBox="0 0 24 24" className="shrink-0">
            <path
              d="M4 18V8H20"
              fill="none"
              stroke="#D97706"
              strokeWidth="2"
              strokeDasharray="3 3"
              strokeLinecap="round"
            />
            <circle cx="4" cy="18" r="2.5" fill="#D97706" />
            <circle cx="20" cy="8" r="2.5" fill="#D97706" />
          </svg>
        ),
      },
    ],
  },
];

export default function ComponentPalette() {
  const [query, setQuery] = useState('');
  const [selectedSizes, setSelectedSizes] = useState({});
  const addNodeFromPalette = useCmsStore((s) => s.addNodeFromPalette);
  const sensingDrawMode = useCmsStore((s) => s.sensingDrawMode);
  const setSensingDrawMode = useCmsStore((s) => s.setSensingDrawMode);
  const defaultSensingSize = useCmsStore((s) => s.defaultSensingSize || '1/2"');
  const defaultSensingOlet = useCmsStore((s) => s.defaultSensingOlet || 'TOL');
  const setDefaultSensingConfig = useCmsStore((s) => s.setDefaultSensingConfig);
  const sensingLineFactor = useCmsStore(
    (s) => s.calcResults?.regulatorSizing?.sensingLineFactor || 10
  );

  const q = query.trim().toLowerCase();

  const getSizeSpec = (item) => {
    const options = COMPONENT_SIZE_OPTIONS[item.type] || [];
    const chosenVal = selectedSizes[item.type] || item.defaultSize;
    return options.find((o) => o.value === chosenVal) || options[0] || null;
  };

  const buildPayload = (item) => {
    const sizeSpec = getSizeSpec(item);
    return {
      type: item.type,
      name: item.name,
      defaultLabel: item.defaultLabel,
      defaultSublabel: item.defaultSublabel,
      defaultSize: sizeSpec?.nominalSize ?? 4,
      defaultZone: item.defaultZone,
      selectedSizeSpec: sizeSpec,
    };
  };

  const handleDragStart = (e, item) => {
    e.dataTransfer.setData('application/cms-node', JSON.stringify(buildPayload(item)));
    e.dataTransfer.effectAllowed = 'copy';
  };

  const handleQuickAdd = (item) => {
    const offset = Math.round(Math.random() * 60 - 30);
    addNodeFromPalette(buildPayload(item), 560 + offset, 330 + offset);
  };

  return (
    <aside
      style={{ width: '264px' }}
      className="h-full shrink-0 bg-surface border-r border-outline flex flex-col overflow-hidden"
    >
      <div className="p-md border-b border-outline shrink-0">
        <label className="flex flex-col">
          <span className="sr-only">Search valves, meters</span>
          <div className="flex items-center gap-sm bg-surface-container-low border border-outline rounded-sm px-sm py-xs focus-within:border-primary focus-within:bg-surface">
            <span
              className="material-symbols-outlined text-headline-md text-on-surface-variant"
              aria-hidden="true"
            >
              search
            </span>
            <input
              id="palette-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search valves, meters..."
              className="w-full border-0 bg-transparent p-0 font-body text-body-sm text-on-surface placeholder:text-muted focus:ring-0"
            />
          </div>
        </label>
      </div>

      <div
        id="palette-list"
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain thin-scrollbar p-md flex flex-col gap-lg"
      >
        {PALETTE_GROUPS.map((group) => {
          const visibleItems = group.items.filter(
            (item) => !q || item.name.toLowerCase().includes(q)
          );
          if (visibleItems.length === 0) return null;

          return (
            <div key={group.title} className="flex flex-col gap-xs">
              <h2 className="font-label text-label-sm uppercase text-on-surface-variant px-xs">
                {group.title}
              </h2>
              {visibleItems.map((item) => {
                if (item.isTool) {
                  return (
                    <div
                      key={item.name}
                      className={`w-full border rounded-sm p-sm flex flex-col gap-xs transition-colors ${
                        sensingDrawMode
                          ? 'bg-tertiary-container border-tertiary text-on-tertiary-container'
                          : 'bg-surface border-outline hover:border-tertiary hover:bg-tertiary-container/40 text-on-surface'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSensingDrawMode(!sensingDrawMode)}
                        title="Click any pipe to tap, click to add bends, then click an SSV or Regulator sensing port (Shortcut: S)"
                        className="w-full text-left flex items-center justify-between gap-sm"
                      >
                        <div className="flex items-center gap-sm min-w-0">
                          {item.icon}
                          <div className="flex flex-col min-w-0">
                            <span className="font-label text-label-md truncate">
                              {`${sensingLineFactor}D Sensing Line`}
                            </span>
                            <span className="font-body text-[11px] text-on-surface-variant truncate">
                              {sensingDrawMode ? 'Drawing — Click Pipe' : 'Tap pipe → SSV / Reg'}
                            </span>
                          </div>
                        </div>
                        <kbd className="px-1.5 py-0.5 rounded-xs border border-outline bg-surface-container font-mono text-[10px] text-on-surface-variant shrink-0">
                          {item.shortcut}
                        </kbd>
                      </button>
                      <div
                        className="flex items-center justify-between gap-xs pl-8 pt-xs border-t border-outline/60"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <select
                          aria-label="Default sensing line size"
                          value={defaultSensingSize}
                          onChange={(e) =>
                            setDefaultSensingConfig({ sensingSize: e.target.value })
                          }
                          className="bg-surface-container-low border border-outline rounded-xs pl-2 pr-7 py-0.5 font-mono text-[11px] text-on-surface focus:border-primary focus:ring-0"
                        >
                          {['1/2"', '3/4"', '1"'].map((sz) => (
                            <option key={sz} value={sz}>
                              {sz}
                            </option>
                          ))}
                        </select>
                        <select
                          aria-label="Default sensing line OLET"
                          value={defaultSensingOlet}
                          onChange={(e) =>
                            setDefaultSensingConfig({ oletType: e.target.value })
                          }
                          className="bg-surface-container-low border border-outline rounded-xs pl-2 pr-7 py-0.5 font-mono text-[11px] text-on-surface focus:border-primary focus:ring-0"
                        >
                          {['TOL', 'WOL', 'SOL'].map((ol) => (
                            <option key={ol} value={ol}>
                              {ol}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  );
                }

                const options = COMPONENT_SIZE_OPTIONS[item.type] || [];
                const activeVal = selectedSizes[item.type] || item.defaultSize;

                return (
                  <div
                    key={item.name}
                    draggable
                    onDragStart={(e) => handleDragStart(e, item)}
                    onDoubleClick={() => handleQuickAdd(item)}
                    title="Select size, then drag onto canvas or click + to add"
                    className="bg-surface border border-outline rounded-sm p-sm flex flex-col gap-xs hover:border-primary hover:bg-primary-container/40 cursor-grab active:cursor-grabbing transition-colors"
                  >
                    <div className="flex items-center justify-between gap-sm">
                      <div className="flex items-center gap-sm min-w-0">
                        {item.icon}
                        <span className="font-label text-label-md text-on-surface truncate">
                          {item.name}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleQuickAdd(item);
                        }}
                        title={`Add ${activeVal} ${item.name} to canvas`}
                        className="w-6 h-6 rounded-xs bg-surface-container hover:bg-primary hover:text-on-primary text-on-surface-variant flex items-center justify-center shrink-0 transition-colors"
                      >
                        <span className="material-symbols-outlined text-body-md">
                          add
                        </span>
                      </button>
                    </div>

                    {options.length > 0 && (
                      <div
                        className="flex items-center justify-between gap-sm pl-8"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span className="font-label text-label-sm text-on-surface-variant">
                          Size
                        </span>
                        <select
                          aria-label={`${item.name} size`}
                          value={activeVal}
                          onChange={(e) =>
                            setSelectedSizes((prev) => ({
                              ...prev,
                              [item.type]: e.target.value,
                            }))
                          }
                          className="bg-surface-container-low border border-outline rounded-xs pl-2.5 pr-8 py-0.5 min-w-[74px] font-mono text-mono-sm text-on-surface focus:border-primary focus:ring-0"
                        >
                          {options.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.value}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}

        <div className="mt-auto pt-md border-t border-outline">
          <p className="font-body text-body-sm text-on-surface-variant">
            Drag empty space to box-select multiple components, or hold{' '}
            <kbd className="px-1 py-0.5 bg-surface-container border border-outline rounded-xs font-mono text-mono-sm">
              Shift
            </kbd>{' '}
            + click. Press{' '}
            <kbd className="px-1 py-0.5 bg-surface-container border border-outline rounded-xs font-mono text-mono-sm">
              R
            </kbd>{' '}
            to rotate.
          </p>
        </div>
      </div>
    </aside>
  );
}

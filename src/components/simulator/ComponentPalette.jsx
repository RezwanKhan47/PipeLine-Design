import React, { useState, useRef, useEffect } from 'react';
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

export const METER_RATING_OPTIONS = {
  diaphragm_meter: {
    all: ['G-1.6', 'G-2.5', 'G-4', 'G-6', 'G-10', 'G-16', 'G-25', 'G-40', 'G-65'],
    bySize: {
      '3/4"': ['G-1.6', 'G-2.5', 'G-4'],
      '1"': ['G-6', 'G-10', 'G-16'],
      '2"': ['G-25', 'G-40', 'G-65'],
    },
  },
  rotary_meter: {
    all: ['G-10', 'G-16', 'G-25', 'G-40', 'G-65'],
    bySize: {
      '3/4"': ['G-10', 'G-16', 'G-25'],
      '2"': ['G-40', 'G-65'],
    },
  },
};

const VALVE_SIZES_WITH_FRAC = [
  { value: '3/4"', nominalSize: 0.75 },
  { value: '1"', nominalSize: 1 },
  { value: '2"', nominalSize: 2 },
  { value: '3"', nominalSize: 3 },
  { value: '4"', nominalSize: 4 },
  { value: '6"', nominalSize: 6 },
  { value: '8"', nominalSize: 8 },
  { value: '10"', nominalSize: 10 },
  { value: '12"', nominalSize: 12 },
];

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
  elbow: [1, 2, 3, 4, 6, 8, 10, 12].map((s) => ({
    value: `${s}"`,
    nominalSize: s,
    label: `${s}" Elbow`,
    sublabel: `${s}" 90° Elbow (Sch-40)`,
  })),
  tee: [1, 2, 3, 4, 6, 8, 10, 12].map((s) => ({
    value: `${s}"`,
    nominalSize: s,
    label: `${s}" Tee`,
    sublabel: `${s}" Equal Tee (Sch-40)`,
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
  bv: [
    { value: '3/4"', nominalSize: 0.75, label: '3/4" BV', sublabel: '3/4" Full-Bore Ball Valve' },
    ...STANDARD_PIPE_SIZES.map((s) => ({
      value: `${s}"`,
      nominalSize: s,
      label: `${s}" BV`,
      sublabel: `${s}" Full-Bore Ball Valve`,
    })),
  ],
  check_valve: VALVE_SIZES_WITH_FRAC.map((s) => ({
    value: s.value,
    nominalSize: s.nominalSize,
    label: `${s.value} CV`,
    sublabel: `${s.value} 150# Check Valve`,
  })),
  globe_valve: VALVE_SIZES_WITH_FRAC.map((s) => ({
    value: s.value,
    nominalSize: s.nominalSize,
    label: `${s.value} GV`,
    sublabel: `${s.value} 150# Globe Valve`,
  })),
  butterfly_valve: [2, 3, 4, 6, 8, 10, 12].map((s) => ({
    value: `${s}"`,
    nominalSize: s,
    label: `${s}" BFV`,
    sublabel: `${s}" 150# Butterfly Valve`,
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
  ssv: [2, 3, 4, 6, 8, 10, 12].map((s) => ({
    value: `${s}"`,
    nominalSize: s,
    label: `${s}" SSV`,
    sublabel: `${s}" Slam-Shut Valve`,
  })),
  reg: [1, 2, 3, 4, 6, 8, 10, 12].map((s) => ({
    value: `${s}"`,
    nominalSize: s,
    label: `${s}" Regulator`,
    sublabel: `${s}" 150# Pilot Regulator`,
  })),
  reg_ssv: [1, 2, 3, 4, 6, 8, 10, 12].map((s) => ({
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
  diaphragm_meter: [
    { value: '3/4"', nominalSize: 0.75, gSize: 'G-4', label: '3/4" G-4 Diaphragm', sublabel: '3/4" G-4 Diaphragm Meter' },
    { value: '1"', nominalSize: 1, gSize: 'G-10', label: '1" G-10 Diaphragm', sublabel: '1" G-10 Diaphragm Meter' },
    { value: '2"', nominalSize: 2, gSize: 'G-40', label: '2" G-40 Diaphragm', sublabel: '2" G-40 Diaphragm Meter' },
  ],
  rotary_meter: [
    { value: '3/4"', nominalSize: 0.75, gSize: 'G-25', label: '3/4" G-25 Rotary', sublabel: '3/4" G-25 Rotary Meter' },
    { value: '2"', nominalSize: 2, gSize: 'G-40', label: '2" G-40 Rotary', sublabel: '2" G-40 Rotary Meter' },
  ],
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
        type: 'elbow',
        name: '90° Elbow',
        defaultLabel: '6" Elbow',
        defaultSublabel: '6" 90° Elbow (Sch-40)',
        defaultSize: '6"',
        defaultZone: 'regulated',
        icon: (
          <svg width="24" height="24" viewBox="0 0 24 24" className="shrink-0">
            <path
              d="M4 9H12C14.2 9 15 9.8 15 12V20"
              fill="none"
              stroke="#475569"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            <line x1="4" y1="6" x2="4" y2="12" stroke="#2563EB" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="12" y1="20" x2="18" y2="20" stroke="#2563EB" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        ),
      },
      {
        type: 'tee',
        name: 'Tee (Equal Tee)',
        defaultLabel: '6" Tee',
        defaultSublabel: '6" Equal Tee (Sch-40)',
        defaultSize: '6"',
        defaultZone: 'regulated',
        icon: (
          <svg width="24" height="24" viewBox="0 0 24 24" className="shrink-0">
            <line x1="3" y1="9" x2="21" y2="9" stroke="#475569" strokeWidth="2.8" strokeLinecap="round" />
            <line x1="12" y1="9" x2="12" y2="20" stroke="#475569" strokeWidth="2.8" strokeLinecap="round" />
            <circle cx="12" cy="9" r="2.2" fill="#2563EB" />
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
        type: 'check_valve',
        name: 'Check Valve',
        defaultLabel: '4" CV',
        defaultSublabel: '4" 150# Check Valve',
        defaultSize: '4"',
        defaultZone: 'regulated',
        icon: (
          <svg width="24" height="24" viewBox="0 0 24 24" className="shrink-0">
            <line x1="6" y1="8" x2="6" y2="19" stroke="#475569" strokeWidth="1.7" />
            <line x1="18" y1="8" x2="18" y2="19" stroke="#475569" strokeWidth="1.7" />
            <circle cx="8" cy="10" r="1.8" fill="#FFFFFF" stroke="#2563EB" strokeWidth="1.3" />
            <line x1="9.3" y1="11.2" x2="18" y2="19" stroke="#2563EB" strokeWidth="1.7" />
            <path d="M8 4.5H16M13.5 2.5L16.5 4.5L13.5 6.5" fill="none" stroke="#2563EB" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ),
      },
      {
        type: 'globe_valve',
        name: 'Globe Valve',
        defaultLabel: '4" GV',
        defaultSublabel: '4" 150# Globe Valve',
        defaultSize: '4"',
        defaultZone: 'regulated',
        icon: (
          <svg width="24" height="24" viewBox="0 0 24 24" className="shrink-0">
            <polygon points="4,9 12,14 4,19" fill="#ECFDF5" stroke="#059669" strokeWidth="1.5" />
            <polygon points="20,9 12,14 20,19" fill="#ECFDF5" stroke="#059669" strokeWidth="1.5" />
            <circle cx="12" cy="14" r="3" fill="#059669" />
            <line x1="12" y1="11" x2="12" y2="5.5" stroke="#059669" strokeWidth="1.5" />
            <line x1="8" y1="5.5" x2="16" y2="5.5" stroke="#059669" strokeWidth="2" strokeLinecap="round" />
          </svg>
        ),
      },
      {
        type: 'butterfly_valve',
        name: 'Butterfly Valve',
        defaultLabel: '6" BFV',
        defaultSublabel: '6" 150# Butterfly Valve',
        defaultSize: '6"',
        defaultZone: 'regulated',
        icon: (
          <svg width="24" height="24" viewBox="0 0 24 24" className="shrink-0">
            <line x1="6" y1="6" x2="6" y2="18" stroke="#475569" strokeWidth="1.7" />
            <line x1="18" y1="6" x2="18" y2="18" stroke="#475569" strokeWidth="1.7" />
            <line x1="6.5" y1="17.5" x2="17.5" y2="6.5" stroke="#059669" strokeWidth="2.6" strokeLinecap="round" />
            <circle cx="12" cy="12" r="2.8" fill="#059669" stroke="#FFFFFF" strokeWidth="1" />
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
        type: 'diaphragm_meter',
        name: 'Diaphragm Meter',
        defaultLabel: '1" G-10 Diaphragm',
        defaultSublabel: '1" G-10 Diaphragm Meter',
        defaultSize: '1"',
        defaultRating: 'G-10',
        defaultZone: 'regulated',
        icon: (
          <svg width="24" height="24" viewBox="0 0 24 24" className="shrink-0">
            <rect x="4" y="5" width="16" height="14" rx="2" fill="#EEF2FF" stroke="#4F46E5" strokeWidth="1.6" />
            <text x="12" y="15.5" textAnchor="middle" fontFamily="Inter, sans-serif" fontSize="10.5" fontWeight="700" fill="#4F46E5">
              D
            </text>
          </svg>
        ),
      },
      {
        type: 'rotary_meter',
        name: 'Rotary Meter',
        defaultLabel: '2" G-40 Rotary',
        defaultSublabel: '2" G-40 Rotary Meter',
        defaultSize: '2"',
        defaultRating: 'G-40',
        defaultZone: 'regulated',
        icon: (
          <svg width="24" height="24" viewBox="0 0 24 24" className="shrink-0">
            <rect x="4" y="5" width="16" height="14" rx="2" fill="#ECFEFF" stroke="#0891B2" strokeWidth="1.6" />
            <text x="12" y="15.5" textAnchor="middle" fontFamily="Inter, sans-serif" fontSize="10.5" fontWeight="700" fill="#0891B2">
              R
            </text>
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
  const [selectedRatings, setSelectedRatings] = useState({
    diaphragm_meter: 'G-10',
    rotary_meter: 'G-40',
  });
  // Custom pointer-event drag preview (avoids Windows HTML5 native drag reverting to invisible white cursor)
  const [dragGhost, setDragGhost] = useState(null); // { item, sizeLabel, x, y }
  const dragGhostRef = useRef(null);
  const dragCleanupRef = useRef(null);

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
      document.body.classList.remove('pid-dragging-copy');
    };
  }, []);
  const addNodeFromPalette = useCmsStore((s) => s.addNodeFromPalette);
  const setDraggingPaletteType = useCmsStore((s) => s.setDraggingPaletteType);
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
    const ratingCfg = METER_RATING_OPTIONS[item.type];
    const activeVal = sizeSpec?.value || item.defaultSize;
    const allowedRatings = ratingCfg?.bySize?.[activeVal] || ratingCfg?.all || null;
    const savedRating = selectedRatings[item.type] || item.defaultRating;
    const resolvedRating = allowedRatings
      ? allowedRatings.includes(savedRating)
        ? savedRating
        : allowedRatings[0]
      : undefined;
    return {
      type: item.type,
      name: item.name,
      defaultLabel: item.defaultLabel,
      defaultSublabel: item.defaultSublabel,
      defaultSize: sizeSpec?.nominalSize ?? 4,
      defaultZone: item.defaultZone,
      selectedSizeSpec: sizeSpec,
      selectedRating: resolvedRating,
    };
  };

  const handleCardPointerDown = (e, item) => {
    if (e.button !== 0) return;
    if (e.target.closest('button, select, option, input')) return;

    const payload = buildPayload(item);
    const sizeLabel =
      payload.selectedSizeSpec?.value ||
      selectedSizes[item.type] ||
      item.defaultSize ||
      '';
    const startX = e.clientX;
    const startY = e.clientY;
    let active = false;

    const finishDrag = (dropEvent = null) => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      window.removeEventListener('keydown', onKeyDown);
      dragCleanupRef.current = null;
      document.body.classList.remove('pid-dragging-copy');

      if (active) {
        setDraggingPaletteType(null);
        setDragGhost(null);
        if (dropEvent) {
          window.dispatchEvent(
            new CustomEvent('cms-palette-drag-drop', {
              detail: {
                clientX: dropEvent.clientX,
                clientY: dropEvent.clientY,
                payload,
              },
            })
          );
        } else {
          window.dispatchEvent(new CustomEvent('cms-palette-drag-end'));
        }
      }
    };

    const onPointerMove = (moveEvt) => {
      const dist = Math.hypot(moveEvt.clientX - startX, moveEvt.clientY - startY);
      if (!active) {
        if (dist < 5) return;
        active = true;
        setDraggingPaletteType(item.type);
        document.body.classList.add('pid-dragging-copy');
        setDragGhost({
          item,
          sizeLabel,
          x: moveEvt.clientX,
          y: moveEvt.clientY,
        });
      }
      moveEvt.preventDefault();
      if (dragGhostRef.current) {
        dragGhostRef.current.style.transform = `translate3d(${moveEvt.clientX + 16}px, ${
          moveEvt.clientY + 16
        }px, 0)`;
      }
      window.dispatchEvent(
        new CustomEvent('cms-palette-drag-move', {
          detail: {
            clientX: moveEvt.clientX,
            clientY: moveEvt.clientY,
            payload,
          },
        })
      );
    };

    const onPointerUp = (upEvt) => finishDrag(upEvt);
    const onPointerCancel = () => finishDrag(null);
    const onKeyDown = (keyEvt) => {
      if (keyEvt.key === 'Escape') finishDrag(null);
    };

    dragCleanupRef.current = () => finishDrag(null);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    window.addEventListener('keydown', onKeyDown);
  };

  const handleQuickAdd = (item) => {
    const offset = Math.round(Math.random() * 60 - 30);
    addNodeFromPalette(buildPayload(item), 560 + offset, 330 + offset);
  };

  return (
    <aside
      style={{ width: '264px' }}
      className="h-full shrink-0 bg-surface border-r border-outline flex flex-col overflow-hidden cursor-default select-none"
    >
      <div className="p-md border-b border-outline shrink-0">
        <label className="flex flex-col cursor-default">
          <span className="sr-only">Search valves, meters</span>
          <div className="flex items-center gap-sm bg-surface-container-low border border-outline rounded-sm px-sm py-xs focus-within:border-primary focus-within:bg-surface">
            <span
              className="material-symbols-outlined text-headline-md text-on-surface-variant cursor-default"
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
              className="w-full border-0 bg-transparent p-0 font-body text-body-sm text-on-surface placeholder:text-muted focus:ring-0 cursor-text select-text"
            />
          </div>
        </label>
      </div>

      <div
        id="palette-list"
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain thin-scrollbar p-md flex flex-col gap-lg cursor-default select-none"
      >
        {PALETTE_GROUPS.map((group) => {
          const visibleItems = group.items.filter(
            (item) => !q || item.name.toLowerCase().includes(q)
          );
          if (visibleItems.length === 0) return null;

          return (
            <div key={group.title} className="flex flex-col gap-xs">
              <h2 className="font-label text-label-sm uppercase text-on-surface-variant px-xs cursor-default select-none">
                {group.title}
              </h2>
              {visibleItems.map((item) => {
                if (item.isTool) {
                  return (
                    <div
                      key={item.name}
                      className={`w-full border rounded-sm p-sm flex flex-col gap-xs transition-colors select-none ${
                        sensingDrawMode
                          ? 'bg-tertiary-container border-tertiary text-on-tertiary-container'
                          : 'bg-surface border-outline hover:border-blue-400 hover:bg-slate-50 dark:hover:bg-surface-container text-on-surface'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSensingDrawMode(!sensingDrawMode)}
                        title="Click any pipe to tap, click to add bends, then click an SSV or Regulator sensing port (Shortcut: S)"
                        className="w-full text-left flex items-center justify-between gap-sm cursor-pointer"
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
                          className="bg-surface-container-low border border-outline rounded-xs pl-2 pr-7 py-0.5 font-mono text-[11px] text-on-surface focus:border-primary focus:ring-0 cursor-pointer"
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
                          className="bg-surface-container-low border border-outline rounded-xs pl-2 pr-7 py-0.5 font-mono text-[11px] text-on-surface focus:border-primary focus:ring-0 cursor-pointer"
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
                const isPipeMounted =
                  item.type === 'pg' ||
                  item.type === 'rv' ||
                  item.type === 'purging_point';

                return (
                  <div
                    key={item.name}
                    onPointerDown={(e) => handleCardPointerDown(e, item)}
                    onDoubleClick={() => handleQuickAdd(item)}
                    title={
                      isPipeMounted
                        ? 'Drag directly onto any pipeline to mount, or click + to add'
                        : 'Select size, then drag onto canvas or click + to add'
                    }
                    className="bg-surface border border-outline rounded-sm p-sm flex flex-col gap-xs hover:bg-slate-50 dark:hover:bg-surface-container hover:border-blue-400 cursor-grab active:cursor-grabbing select-none transition-colors"
                  >
                    <div className="flex items-center justify-between gap-sm">
                      <div className="flex items-center gap-sm min-w-0">
                        {item.icon}
                        <div className="flex flex-col min-w-0">
                          <span className="font-label text-label-md text-on-surface truncate">
                            {item.name}
                          </span>
                          {isPipeMounted && (
                            <span className="font-body text-[10px] text-on-surface-variant truncate">
                              Drag onto pipe to mount
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleQuickAdd(item);
                        }}
                        title={`Add ${activeVal} ${item.name} to canvas`}
                        className="w-6 h-6 rounded-xs bg-surface-container hover:bg-primary hover:text-on-primary text-on-surface-variant flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-body-md">
                          add
                        </span>
                      </button>
                    </div>

                    {options.length > 0 && (
                      <div
                        className="flex flex-col gap-1 pl-8"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-between gap-sm">
                          <span className="font-label text-label-sm text-on-surface-variant">
                            Size
                          </span>
                          <select
                            aria-label={`${item.name} size`}
                            value={activeVal}
                            onChange={(e) => {
                              const nextSize = e.target.value;
                              setSelectedSizes((prev) => ({
                                ...prev,
                                [item.type]: nextSize,
                              }));
                              const ratingCfg = METER_RATING_OPTIONS[item.type];
                              const nextAllowed = ratingCfg?.bySize?.[nextSize];
                              if (nextAllowed && !nextAllowed.includes(selectedRatings[item.type])) {
                                setSelectedRatings((prev) => ({
                                  ...prev,
                                  [item.type]: nextAllowed[0],
                                }));
                              }
                            }}
                            className="bg-surface-container-low border border-outline rounded-xs pl-2.5 pr-8 py-0.5 min-w-[74px] font-mono text-mono-sm text-on-surface focus:border-primary focus:ring-0 cursor-pointer"
                          >
                            {options.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.value}
                              </option>
                            ))}
                          </select>
                        </div>

                        {METER_RATING_OPTIONS[item.type] && (() => {
                          const rList =
                            METER_RATING_OPTIONS[item.type].bySize?.[activeVal] ||
                            METER_RATING_OPTIONS[item.type].all;
                          const currR = rList.includes(selectedRatings[item.type])
                            ? selectedRatings[item.type]
                            : rList[0];
                          return (
                            <div className="flex items-center justify-between gap-sm">
                              <span className="font-label text-label-sm text-on-surface-variant">
                                Rating
                              </span>
                              <select
                                aria-label={`${item.name} G-rating`}
                                value={currR}
                                onChange={(e) =>
                                  setSelectedRatings((prev) => ({
                                    ...prev,
                                    [item.type]: e.target.value,
                                  }))
                                }
                                className="bg-surface-container-low border border-outline rounded-xs pl-2.5 pr-8 py-0.5 min-w-[74px] font-mono text-mono-sm text-on-surface focus:border-primary focus:ring-0 cursor-pointer"
                              >
                                {rList.map((r) => (
                                  <option key={r} value={r}>
                                    {r}
                                  </option>
                                ))}
                              </select>
                            </div>
                          );
                        })()}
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

      {/* High-Contrast Floating Drag Ghost (follows pointer smoothly without OS HTML5 white cursor takeover) */}
      {dragGhost && (
        <div
          ref={dragGhostRef}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            transform: `translate3d(${dragGhost.x + 16}px, ${dragGhost.y + 16}px, 0)`,
            pointerEvents: 'none',
            zIndex: 9999,
          }}
          className="bg-surface border-2 border-primary rounded-sm px-sm py-xs shadow-lg flex items-center gap-sm text-on-surface"
        >
          {dragGhost.item.icon}
          <span className="font-label text-label-sm font-semibold whitespace-nowrap">
            {dragGhost.item.name}
          </span>
          {dragGhost.sizeLabel && (
            <span className="px-1.5 py-0.5 rounded-xs bg-primary-container text-on-primary-container font-mono text-[10px] font-semibold">
              {dragGhost.sizeLabel}
            </span>
          )}
        </div>
      )}
    </aside>
  );
}

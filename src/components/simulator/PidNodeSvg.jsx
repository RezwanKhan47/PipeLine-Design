import React, { useState } from 'react';
import { getNodePortsWorld } from '../../simulator/portUtils';
import { psigToBargLabel } from '../../simulator/cadSvgRenderer';

const CAD_FONT = "'Arial', 'Helvetica Neue', 'Inter', sans-serif";

function getCadSizeLabel(node) {
  if (node.sizeOption && !/psig/i.test(node.sizeOption)) {
    return node.sizeOption;
  }
  if (node.nominalSize !== undefined && node.nominalSize !== null) {
    return `${node.nominalSize}"`;
  }
  return '4"';
}

/**
 * Pure monochrome Draw.io-matched CAD symbol renderer for `renderMode="cad-print"`.
 * Pure #000000 strokes, #FFFFFF fills (or #000000 for arrowheads/dots), zero CSS animations,
 * zero interactive overlays or LCD displays, crisp 1px–1.35px technical line weights.
 */
function renderCadPrintNode(node, cadContext = {}) {
  const {
    inletPressurePsig = 60,
    outletPressurePsig = 15,
    isPairedSsv = false,
    pairedSsv = null,
    connectedPorts = new Set(),
  } = cadContext;

  const rotation = Number(node.rotation) || 0;
  const rotTransform = rotation ? `rotate(${rotation})` : undefined;
  const size = getCadSizeLabel(node);
  const tx = `translate(${Number(node.x || 0).toFixed(1)}, ${Number(node.y || 0).toFixed(1)})`;

  switch (node.type) {
    case 'drs': {
      const topLine =
        !node.label || /^(drs inlet|inlet source|cms inlet source)$/i.test(node.label.trim())
          ? 'GTCL'
          : node.label.trim();
      const bargText = `${size} ${psigToBargLabel(inletPressurePsig)}`;
      return (
        <g transform={tx} data-render-mode="cad-print" data-cad-type="drs">
          <g transform={rotTransform}>
            <line x1="-42" y1="0" x2="36" y2="0" stroke="#000000" strokeWidth="1.25" />
            <polygon points="44,0 34,-4 36.5,0 34,4" fill="#000000" />
            <line x1="42" y1="0" x2="46" y2="0" stroke="#000000" strokeWidth="1.25" />
          </g>
          <text x="0" y="-7" textAnchor="middle" fontFamily={CAD_FONT} fontSize="9.5" fontWeight="600" fill="#000000">
            {topLine}
          </text>
          <text x="0" y="13" textAnchor="middle" fontFamily={CAD_FONT} fontSize="9" fontWeight="500" fill="#000000">
            {bargText}
          </text>
        </g>
      );
    }

    case 'outlet': {
      const topLine =
        !node.label || /^outlet source$/i.test(node.label.trim())
          ? 'Customer Outlet'
          : node.label.trim();
      const bargText = `${size} ${psigToBargLabel(outletPressurePsig)}`;
      return (
        <g transform={tx} data-render-mode="cad-print" data-cad-type="outlet">
          <g transform={rotTransform}>
            <line x1="-57" y1="0" x2="22" y2="0" stroke="#000000" strokeWidth="1.25" />
            <polygon points="30,0 20,-4 22.5,0 20,4" fill="#000000" />
          </g>
          <text x="-14" y="-7" textAnchor="middle" fontFamily={CAD_FONT} fontSize="9.5" fontWeight="600" fill="#000000">
            {topLine}
          </text>
          <text x="-14" y="13" textAnchor="middle" fontFamily={CAD_FONT} fontSize="9" fontWeight="500" fill="#000000">
            {bargText}
          </text>
        </g>
      );
    }

    case 'bv':
      return (
        <g transform={tx} data-render-mode="cad-print" data-cad-type="bv">
          <g transform={rotTransform}>
            <line x1="-20" y1="0" x2="-17" y2="0" stroke="#000000" strokeWidth="1.25" />
            <line x1="17" y1="0" x2="20" y2="0" stroke="#000000" strokeWidth="1.25" />
            <line x1="-17" y1="-10" x2="-17" y2="10" stroke="#000000" strokeWidth="1.35" />
            <line x1="17" y1="-10" x2="17" y2="10" stroke="#000000" strokeWidth="1.35" />
            <polygon points="-15,-9 0,0 -15,9" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" strokeLinejoin="miter" />
            <polygon points="15,-9 0,0 15,9" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" strokeLinejoin="miter" />
            <circle cx="0" cy="0" r="3.8" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" />
          </g>
          <text x="0" y="-14" textAnchor="middle" fontFamily={CAD_FONT} fontSize="9" fontWeight="500" fill="#000000">
            {`${size} BV`}
          </text>
        </g>
      );

    case 'ij':
      return (
        <g transform={tx} data-render-mode="cad-print" data-cad-type="ij">
          <g transform={rotTransform}>
            <line x1="-16" y1="0" x2="-5" y2="0" stroke="#000000" strokeWidth="1.25" />
            <line x1="5" y1="0" x2="16" y2="0" stroke="#000000" strokeWidth="1.25" />
            <rect x="-5" y="-11" width="10" height="22" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" />
            <line x1="0" y1="-11" x2="0" y2="11" stroke="#000000" strokeWidth="1.1" />
          </g>
          <text x="0" y="23" textAnchor="middle" fontFamily={CAD_FONT} fontSize="9" fontWeight="500" fill="#000000">
            {`${size} IJ`}
          </text>
        </g>
      );

    case 'fs':
      return (
        <g transform={tx} data-render-mode="cad-print" data-cad-type="fs">
          <g transform={rotTransform}>
            <line x1="-22" y1="0" x2="-14" y2="0" stroke="#000000" strokeWidth="1.25" />
            <line x1="14" y1="0" x2="22" y2="0" stroke="#000000" strokeWidth="1.25" />
            <line x1="-20" y1="-10" x2="-20" y2="10" stroke="#000000" strokeWidth="1.35" />
            <line x1="20" y1="-10" x2="20" y2="10" stroke="#000000" strokeWidth="1.35" />
            <polygon points="0,-14 14,0 0,14 -14,0" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" />
            <line x1="0" y1="-13" x2="0" y2="13" stroke="#000000" strokeWidth="0.95" strokeDasharray="2.5 2" />
            <line x1="0" y1="14" x2="0" y2="21" stroke="#000000" strokeWidth="1.1" />
            <line x1="-4" y1="21" x2="4" y2="21" stroke="#000000" strokeWidth="1.1" />
          </g>
          <text x="0" y="-18" textAnchor="middle" fontFamily={CAD_FONT} fontSize="9" fontWeight="500" fill="#000000">
            {`${size} FS`}
          </text>
        </g>
      );

    case 'dgf':
      return (
        <g transform={tx} data-render-mode="cad-print" data-cad-type="dgf">
          <g transform={rotTransform}>
            <line x1="-22" y1="0" x2="-14" y2="0" stroke="#000000" strokeWidth="1.25" />
            <line x1="14" y1="0" x2="22" y2="0" stroke="#000000" strokeWidth="1.25" />
            <line x1="-18" y1="-10" x2="-18" y2="10" stroke="#000000" strokeWidth="1.35" />
            <line x1="18" y1="-10" x2="18" y2="10" stroke="#000000" strokeWidth="1.35" />
            <rect x="-13" y="-17" width="26" height="34" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" />
            <line x1="-5" y1="-14" x2="-5" y2="14" stroke="#000000" strokeWidth="0.9" strokeDasharray="3 2" />
            <line x1="5" y1="-14" x2="5" y2="14" stroke="#000000" strokeWidth="0.9" strokeDasharray="3 2" />
          </g>
          <text x="0" y="-21" textAnchor="middle" fontFamily={CAD_FONT} fontSize="9" fontWeight="500" fill="#000000">
            {`${size} DGF`}
          </text>
        </g>
      );

    case 'reducer':
      return (
        <g transform={tx} data-render-mode="cad-print" data-cad-type="reducer">
          <g transform={rotTransform}>
            <line x1="-18" y1="0" x2="-11" y2="0" stroke="#000000" strokeWidth="1.25" />
            <line x1="11" y1="0" x2="18" y2="0" stroke="#000000" strokeWidth="1.25" />
            <polygon points="-11,-10 11,-5.5 11,5.5 -11,10" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" strokeLinejoin="miter" />
          </g>
        </g>
      );

    case 'expander':
      return (
        <g transform={tx} data-render-mode="cad-print" data-cad-type="expander">
          <g transform={rotTransform}>
            <line x1="-18" y1="0" x2="-11" y2="0" stroke="#000000" strokeWidth="1.25" />
            <line x1="11" y1="0" x2="18" y2="0" stroke="#000000" strokeWidth="1.25" />
            <polygon points="-11,-5.5 11,-10 11,10 -11,5.5" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" strokeLinejoin="miter" />
          </g>
        </g>
      );

    case 'ssv': {
      const hasTop = connectedPorts.has('sensingTop');
      const hasBottom = connectedPorts.has('sensingBottom');
      const withFlange = node.withFlange !== false;
      return (
        <g transform={tx} data-render-mode="cad-print" data-cad-type="ssv">
          <g transform={rotTransform}>
            <line x1="-18" y1="0" x2="-15" y2="0" stroke="#000000" strokeWidth="1.25" />
            <line x1="15" y1="0" x2="18" y2="0" stroke="#000000" strokeWidth="1.25" />
            {withFlange && (
              <line x1="-16" y1="-10" x2="-16" y2="10" stroke="#000000" strokeWidth="1.35" />
            )}
            {withFlange && !isPairedSsv && (
              <line x1="16" y1="-10" x2="16" y2="10" stroke="#000000" strokeWidth="1.35" />
            )}
            <polygon points="-14,-8.5 0,0 -14,8.5" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" strokeLinejoin="miter" />
            <polygon points="14,-8.5 0,0 14,8.5" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" strokeLinejoin="miter" />
            <line x1="0" y1="0" x2="0" y2="-28" stroke="#000000" strokeWidth="1.1" />
            <line x1="-4" y1="-10" x2="4" y2="-13" stroke="#000000" strokeWidth="0.95" />
            <line x1="-4" y1="-14.5" x2="4" y2="-17.5" stroke="#000000" strokeWidth="0.95" />
            <line x1="-4" y1="-19" x2="4" y2="-22" stroke="#000000" strokeWidth="0.95" />
            <rect x="-8" y="-33" width="16" height="5" fill="#FFFFFF" stroke="#000000" strokeWidth="1.1" />
            {hasTop && <line x1="0" y1="-33" x2="0" y2="-44" stroke="#000000" strokeWidth="0.9" />}
            {hasBottom && <line x1="0" y1="0" x2="0" y2="16" stroke="#000000" strokeWidth="0.9" />}
          </g>
          {!isPairedSsv && (
            <text x="0" y="-38" textAnchor="middle" fontFamily={CAD_FONT} fontSize="9" fontWeight="500" fill="#000000">
              {`${size} SSV`}
            </text>
          )}
        </g>
      );
    }

    case 'reg': {
      const hasTop = connectedPorts.has('sensingTop');
      const hasBottom = connectedPorts.has('sensingBottom');
      const withFlange = node.withFlange !== false;
      const midX = pairedSsv ? ((pairedSsv.x - node.x) / 2).toFixed(1) : '0';
      return (
        <g transform={tx} data-render-mode="cad-print" data-cad-type="reg">
          <g transform={rotTransform}>
            <line x1="-22" y1="0" x2="-17" y2="0" stroke="#000000" strokeWidth="1.25" />
            <line x1="17" y1="0" x2="22" y2="0" stroke="#000000" strokeWidth="1.25" />
            {withFlange && !pairedSsv && (
              <line x1="-18" y1="-10" x2="-18" y2="10" stroke="#000000" strokeWidth="1.35" />
            )}
            {withFlange && (
              <line x1="18" y1="-10" x2="18" y2="10" stroke="#000000" strokeWidth="1.35" />
            )}
            <polygon points="-16,-8.5 0,0 -16,8.5" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" strokeLinejoin="miter" />
            <polygon points="16,-8.5 0,0 16,8.5" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" strokeLinejoin="miter" />
            <line x1="0" y1="0" x2="0" y2="-18" stroke="#000000" strokeWidth="1.1" />
            <path d="M -11 -18 A 11 11 0 0 1 11 -18 Z" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" />
            {hasTop && <line x1="0" y1="-29" x2="0" y2="-37" stroke="#000000" strokeWidth="0.9" />}
            {hasBottom && <line x1="0" y1="0" x2="0" y2="16" stroke="#000000" strokeWidth="0.9" />}
          </g>
          {pairedSsv ? (
            <>
              <text x={midX} y="-47" textAnchor="middle" fontFamily={CAD_FONT} fontSize="9" fontWeight="500" fill="#000000">
                {`${size} Regulator`}
              </text>
              <text x={midX} y="-37" textAnchor="middle" fontFamily={CAD_FONT} fontSize="9" fontWeight="500" fill="#000000">
                with SSV
              </text>
            </>
          ) : (
            <text x="0" y="-34" textAnchor="middle" fontFamily={CAD_FONT} fontSize="9" fontWeight="500" fill="#000000">
              {`${size} Regulator`}
            </text>
          )}
        </g>
      );
    }

    case 'reg_ssv': {
      const hasTop = connectedPorts.has('sensingTop');
      const hasBottom = connectedPorts.has('sensingBottom');
      const withFlange = node.withFlange !== false;
      return (
        <g transform={tx} data-render-mode="cad-print" data-cad-type="reg_ssv">
          <g transform={rotTransform}>
            <line x1="-34" y1="0" x2="-30" y2="0" stroke="#000000" strokeWidth="1.25" />
            <line x1="30" y1="0" x2="34" y2="0" stroke="#000000" strokeWidth="1.25" />
            {withFlange && (
              <>
                <line x1="-31" y1="-10" x2="-31" y2="10" stroke="#000000" strokeWidth="1.35" />
                <line x1="31" y1="-10" x2="31" y2="10" stroke="#000000" strokeWidth="1.35" />
              </>
            )}
            <polygon points="-29,-8.5 -15,0 -29,8.5" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" strokeLinejoin="miter" />
            <polygon points="-1,-8.5 -15,0 -1,8.5" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" strokeLinejoin="miter" />
            <line x1="-15" y1="0" x2="-15" y2="-28" stroke="#000000" strokeWidth="1.1" />
            <line x1="-19" y1="-10" x2="-11" y2="-13" stroke="#000000" strokeWidth="0.95" />
            <line x1="-19" y1="-14.5" x2="-11" y2="-17.5" stroke="#000000" strokeWidth="0.95" />
            <line x1="-19" y1="-19" x2="-11" y2="-22" stroke="#000000" strokeWidth="0.95" />
            <rect x="-23" y="-33" width="16" height="5" fill="#FFFFFF" stroke="#000000" strokeWidth="1.1" />
            <polygon points="1,-8.5 15,0 1,8.5" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" strokeLinejoin="miter" />
            <polygon points="29,-8.5 15,0 29,8.5" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" strokeLinejoin="miter" />
            <line x1="15" y1="0" x2="15" y2="-18" stroke="#000000" strokeWidth="1.1" />
            <path d="M 4 -18 A 11 11 0 0 1 26 -18 Z" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" />
            {hasTop && (
              <>
                <line x1="-15" y1="-33" x2="-15" y2="-42" stroke="#000000" strokeWidth="0.9" />
                <line x1="15" y1="-29" x2="15" y2="-42" stroke="#000000" strokeWidth="0.9" />
                <line x1="-15" y1="-42" x2="15" y2="-42" stroke="#000000" strokeWidth="0.9" />
              </>
            )}
            {hasBottom && (
              <>
                <line x1="-15" y1="0" x2="-15" y2="16" stroke="#000000" strokeWidth="0.9" />
                <line x1="15" y1="0" x2="15" y2="16" stroke="#000000" strokeWidth="0.9" />
                <line x1="-15" y1="16" x2="15" y2="16" stroke="#000000" strokeWidth="0.9" />
              </>
            )}
          </g>
          <text x="0" y="-47" textAnchor="middle" fontFamily={CAD_FONT} fontSize="9" fontWeight="500" fill="#000000">
            {`${size} Regulator`}
          </text>
          <text x="0" y="-37" textAnchor="middle" fontFamily={CAD_FONT} fontSize="9" fontWeight="500" fill="#000000">
            with SSV
          </text>
        </g>
      );
    }

    case 'rv':
      return (
        <g transform={tx} data-render-mode="cad-print" data-cad-type="rv">
          <g transform={rotTransform}>
            <line x1="0" y1="4" x2="0" y2="-3" stroke="#000000" strokeWidth="1.1" />
            <line x1="-5" y1="-3" x2="5" y2="-3" stroke="#000000" strokeWidth="1.15" />
            <polygon points="-4,-3 4,-3 0,-8" fill="#FFFFFF" stroke="#000000" strokeWidth="1" />
            <polygon points="-4,-13 4,-13 0,-8" fill="#FFFFFF" stroke="#000000" strokeWidth="1" />
            <circle cx="0" cy="-8" r="1.8" fill="#FFFFFF" stroke="#000000" strokeWidth="0.9" />
            <line x1="-5" y1="-13" x2="5" y2="-13" stroke="#000000" strokeWidth="1.15" />
            <line x1="0" y1="-13" x2="0" y2="-26" stroke="#000000" strokeWidth="1.1" />
            <polygon points="0,-27 -2.6,-22 2.6,-22" fill="#000000" />
            <line x1="0" y1="-27" x2="11" y2="-27" stroke="#000000" strokeWidth="1.1" />
            <polygon points="1,-27 5.5,-29.4 5.5,-24.6" fill="#000000" />
            <line x1="11" y1="-31" x2="11" y2="-23" stroke="#000000" strokeWidth="1.1" />
            <path d="M 11 -27 L 11 -40 C 11 -48, 21 -48, 21 -40 L 21 -35" fill="none" stroke="#000000" strokeWidth="1.15" />
          </g>
          <text x="16" y="-12" textAnchor="start" fontFamily={CAD_FONT} fontSize="8.5" fontWeight="500" fill="#000000">
            {`${size} Relief Valve`}
          </text>
        </g>
      );

    case 'pg':
      return (
        <g transform={tx} data-render-mode="cad-print" data-cad-type="pg">
          <g transform={rotTransform}>
            <line x1="0" y1="20" x2="0" y2="6" stroke="#000000" strokeWidth="1.15" />
            <circle cx="0" cy="-4" r="10" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" />
            <line x1="-5" y1="1" x2="4.5" y2="-8.5" stroke="#000000" strokeWidth="1.05" />
            <polygon points="6,-10 1.8,-8.8 4.8,-5.8" fill="#000000" />
          </g>
          <text x="0" y="-18" textAnchor="middle" fontFamily={CAD_FONT} fontSize="9" fontWeight="600" fill="#000000">
            PG
          </text>
        </g>
      );

    case 'tm': {
      const portSpan = (Number(node.nominalSize) || 4) < 4 ? 22 : 26;
      const gSize = node.gSize || 'G-250';
      return (
        <g transform={tx} data-render-mode="cad-print" data-cad-type="tm">
          <g transform={rotTransform}>
            <line x1={-portSpan} y1="0" x2="-18" y2="0" stroke="#000000" strokeWidth="1.25" />
            <line x1="18" y1="0" x2={portSpan} y2="0" stroke="#000000" strokeWidth="1.25" />
            <line x1="-18" y1="-11" x2="-18" y2="11" stroke="#000000" strokeWidth="1.35" />
            <line x1="18" y1="-11" x2="18" y2="11" stroke="#000000" strokeWidth="1.35" />
            <rect x="-15" y="-13" width="30" height="26" rx="2" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" />
            <path
              d="M 0 -9.5 C 4.5 -9.5, 4.5 -2, 0 0 C -4.5 2, -4.5 9.5, 0 9.5 C 4.5 9.5, 4.5 2, 0 0 C -4.5 -2, -4.5 -9.5, 0 -9.5 Z"
              fill="none"
              stroke="#000000"
              strokeWidth="1.05"
            />
            <circle cx="0" cy="0" r="1.5" fill="#000000" />
          </g>
          <text x="0" y="25" textAnchor="middle" fontFamily={CAD_FONT} fontSize="8.5" fontWeight="500" fill="#000000">
            {`${size} ${gSize}`}
          </text>
          <text x="0" y="35" textAnchor="middle" fontFamily={CAD_FONT} fontSize="8.5" fontWeight="500" fill="#000000">
            Turbine Meter
          </text>
        </g>
      );
    }

    case 'purging_point':
      return (
        <g transform={tx} data-render-mode="cad-print" data-cad-type="purging_point">
          <g transform={rotTransform}>
            <line x1="0" y1="26" x2="0" y2="14" stroke="#000000" strokeWidth="1.15" />
            <line x1="-6" y1="14" x2="6" y2="14" stroke="#000000" strokeWidth="1.2" />
            <polygon points="-5,14 5,14 0,6" fill="#FFFFFF" stroke="#000000" strokeWidth="1.05" />
            <polygon points="-5,-2 5,-2 0,6" fill="#FFFFFF" stroke="#000000" strokeWidth="1.05" />
            <circle cx="0" cy="6" r="2" fill="#FFFFFF" stroke="#000000" strokeWidth="0.95" />
            <line x1="-6" y1="-2" x2="6" y2="-2" stroke="#000000" strokeWidth="1.2" />
            <line x1="0" y1="-2" x2="0" y2="-11" stroke="#000000" strokeWidth="1.15" />
            <circle cx="0" cy="-16" r="5" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" />
          </g>
          <text x="0" y="-25" textAnchor="middle" fontFamily={CAD_FONT} fontSize="8.5" fontWeight="500" fill="#000000">
            {`${size} Purge`}
          </text>
        </g>
      );

    case 'offtake_point':
      return (
        <g transform={tx} data-render-mode="cad-print" data-cad-type="offtake_point">
          <g transform={rotTransform}>
            <line x1="0" y1="-26" x2="0" y2="-14" stroke="#000000" strokeWidth="1.15" />
            <line x1="-6.5" y1="-14" x2="6.5" y2="-14" stroke="#000000" strokeWidth="1.2" />
            <polygon points="-6,-14 6,-14 0,-4" fill="#FFFFFF" stroke="#000000" strokeWidth="1.05" />
            <polygon points="-6,6 6,6 0,-4" fill="#FFFFFF" stroke="#000000" strokeWidth="1.05" />
            <circle cx="0" cy="-4" r="2.2" fill="#FFFFFF" stroke="#000000" strokeWidth="0.95" />
            <line x1="-6.5" y1="6" x2="6.5" y2="6" stroke="#000000" strokeWidth="1.2" />
            <line x1="0" y1="6" x2="0" y2="16" stroke="#000000" strokeWidth="1.15" />
            <line x1="-10" y1="16" x2="10" y2="16" stroke="#000000" strokeWidth="2" />
            <line x1="-7" y1="20" x2="7" y2="20" stroke="#000000" strokeWidth="1.1" />
          </g>
          <text x="0" y="32" textAnchor="middle" fontFamily={CAD_FONT} fontSize="8.5" fontWeight="500" fill="#000000">
            {`${size} Offtake`}
          </text>
        </g>
      );

    case 'tee': {
      const dirs = {
        left: [-16, 0],
        right: [16, 0],
        top: [0, -16],
        bottom: [0, 16],
      };
      const arms =
        connectedPorts.size === 0
          ? [['default', -16, 0, 16, 0]]
          : Array.from(connectedPorts)
              .filter((pid) => dirs[pid])
              .map((pid) => [pid, 0, 0, dirs[pid][0], dirs[pid][1]]);
      return (
        <g transform={tx} data-render-mode="cad-print" data-cad-type="tee">
          <g transform={rotTransform}>
            {arms.map(([k, x1, y1, x2, y2]) => (
              <line
                key={k}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="#000000"
                strokeWidth="1.25"
                strokeLinecap="square"
              />
            ))}
            {connectedPorts.size >= 3 && <circle cx="0" cy="0" r="2.4" fill="#000000" />}
          </g>
        </g>
      );
    }

    default:
      return (
        <g transform={tx} data-render-mode="cad-print" data-cad-type={node.type || 'generic'}>
          <g transform={rotTransform}>
            <rect x="-20" y="-12" width="40" height="24" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" />
          </g>
          <text x="0" y="3" textAnchor="middle" fontFamily={CAD_FONT} fontSize="8.5" fill="#000000">
            {node.label || node.type}
          </text>
        </g>
      );
  }
}

/**
 * Industrial SVG Renderer for all P&ID Equipment Nodes.
 * Supports dual `renderMode`:
 * - 'interactive' (default): full colorful animated live simulator with rotation, ports, and telemetry.
 * - 'cad-print': crisp monochrome #000000/#FFFFFF Draw.io CAD symbols with zero animations or UI chrome.
 */
export default function PidNodeSvg({
  node,
  state,
  renderMode = 'interactive',
  cadContext,
  selected,
  showRotateHandle = true,
  isWiringActive = false,
  sensingDrawMode = false,
  bomHighlighted = false,
  snappedPortKey = null,
  validationTone = null, // 'error' | 'warning' | null
  playing,
  isDark = false,
  onPointerDown,
  onClick,
  onDoubleClick,
  onRotatePointerDown,
  onPortPointerDown,
}) {
  const [hovered, setHovered] = useState(false);
  const [hoveredPortId, setHoveredPortId] = useState(null);

  if (renderMode === 'cad-print') {
    return renderCadPrintNode(node, cadContext);
  }
  const st = state || {
    pressurized: false,
    pressureIn: 0,
    pressureOut: 0,
    flowStd: 0,
    flowLine: 0,
    status: 'isolated',
    venting: false,
    tripped: false,
  };

  const hasFlow = playing && st.flowStd > 0;
  const rotation = Number(node.rotation) || 0;
  const rotTransform = rotation ? `rotate(${rotation})` : undefined;

  const palette = isDark
    ? {
        surface: '#111827',
        surfaceSoft: '#1E293B',
        ink: '#F8FAFC',
        inkMuted: '#94A3B8',
        strokeNeutral: '#94A3B8',
        outline: '#334155',
        inletBg: '#172554',
        inletText: '#93C5FD',
        inletStroke: '#60A5FA',
        regBg: '#064E3B',
        regText: '#6EE7B7',
        regStroke: '#34D399',
        warnBg: '#451A03',
        warnText: '#FCD34D',
        warnStroke: '#F59E0B',
        errBg: '#450A0A',
        errText: '#FCA5A5',
        errStroke: '#EF4444',
        closedStroke: '#64748B',
      }
    : {
        surface: '#FFFFFF',
        surfaceSoft: '#F1F5F9',
        ink: '#0F172A',
        inkMuted: '#475569',
        strokeNeutral: '#475569',
        outline: '#E2E8F0',
        inletBg: '#EFF6FF',
        inletText: '#1E40AF',
        inletStroke: '#2563EB',
        regBg: '#ECFDF5',
        regText: '#065F46',
        regStroke: '#059669',
        warnBg: '#FFFBEB',
        warnText: '#92400E',
        warnStroke: '#D97706',
        errBg: '#FEF2F2',
        errText: '#991B1B',
        errStroke: '#DC2626',
        closedStroke: '#94A3B8',
      };

  // Local port offsets (world coordinates converted back to node-local space)
  const localPorts =
    hovered || selected || isWiringActive || sensingDrawMode
      ? getNodePortsWorld(node)
          .filter((p) => {
            // In Sensing Draw Mode, highlight sensing ports cleanly (only show pipe ports on hover)
            if (sensingDrawMode && !hovered && !selected) {
              return p.kind === 'sensing';
            }
            return true;
          })
          .map((p) => ({
            ...p,
            lx: p.x - node.x,
            ly: p.y - node.y,
          }))
      : [];

  // Rendered LAST inside each node so port handles & rotate button always sit on top
  const renderSelectionOverlay = (w, h, offsetY = 0) => {
    const x = -w / 2 - 6;
    const y = -h / 2 - 6 + offsetY;
    const boxW = w + 12;
    const boxH = h + 12;

    return (
      <g>
        {/* BOM Row Click Highlight Ring */}
        {bomHighlighted && (
          <rect
            x={x - 4}
            y={y - 4}
            width={boxW + 8}
            height={boxH + 8}
            rx="10"
            fill="rgba(37, 99, 235, 0.12)"
            stroke="#2563EB"
            strokeWidth="2.5"
            className="node-alert-pulse"
            pointerEvents="none"
          />
        )}

        {/* Validation Error / Warning Pulse Ring */}
        {validationTone && (
          <rect
            x={x - 3}
            y={y - 3}
            width={boxW + 6}
            height={boxH + 6}
            rx="10"
            fill="none"
            stroke={validationTone === 'error' ? palette.errStroke : palette.warnStroke}
            strokeWidth="2.5"
            className="node-alert-pulse"
            pointerEvents="none"
          />
        )}

        {selected && (
          <rect
            x={x}
            y={y}
            width={boxW}
            height={boxH}
            rx="8"
            fill="none"
            stroke={palette.inletStroke}
            strokeWidth="2"
            strokeDasharray="4 3"
            pointerEvents="none"
          />
        )}

        {/* On-Canvas Rotate Handle */}
        {selected && showRotateHandle && !isWiringActive && !sensingDrawMode && onRotatePointerDown && (
          <g
            transform={`translate(${x + boxW}, ${y})`}
            className="pid-node-interactive"
            style={{ pointerEvents: 'all' }}
            onPointerDown={(e) => {
              e.stopPropagation();
              onRotatePointerDown(e, node);
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <title>Click to rotate +90°, or drag to rotate freely (Shortcut: R)</title>
            <circle cx="0" cy="0" r="15" fill="transparent" />
            <circle
              cx="0"
              cy="0"
              r="10"
              fill={palette.inletStroke}
              stroke={palette.surface}
              strokeWidth="1.5"
            />
            <path
              d="M 3.8 -1.5 A 4.2 4.2 0 1 0 3.2 2.8 M 3.8 -4.2 L 3.8 -1.1 L 0.8 -1.3"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              pointerEvents="none"
            />
          </g>
        )}

        {/* Miro-Style Magnetic Port Handles (Blue = Pipe, Amber = Sensing) */}
        {localPorts.map((port) => {
          const portKey = `${node.id}:${port.id}`;
          const isSnapped = snappedPortKey === portKey;
          const isPortHover = hoveredPortId === port.id;
          const isSensingPort = port.kind === 'sensing';
          const isSmallFitting = node.type === 'tee';
          const baseR = isSensingPort ? 3.8 : isSmallFitting ? 3.5 : 4.5;
          const r = isSnapped ? 6 : isPortHover ? baseR + 1.5 : baseR;
          const hitR = isSmallFitting ? 6.5 : 8.5;
          const fillCol = isSnapped
            ? '#059669'
            : isSensingPort
            ? '#D97706'
            : '#2563EB';

          return (
            <g
              key={portKey}
              transform={`translate(${port.lx.toFixed(1)}, ${port.ly.toFixed(1)})`}
              style={{ cursor: 'crosshair', pointerEvents: 'all' }}
              onPointerEnter={() => setHoveredPortId(port.id)}
              onPointerLeave={() => setHoveredPortId(null)}
              onPointerDown={(e) => {
                e.stopPropagation();
                onPortPointerDown?.(e, node, port);
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <title>
                {isSensingPort
                  ? `${port.id === 'sensingTop' ? 'Top' : 'Bottom'} Sensing Port (Impulse Line)`
                  : 'Drag from port to wire pipe'}
              </title>
              <circle cx="0" cy="0" r={hitR} fill="transparent" />
              {isSnapped && (
                <circle
                  cx="0"
                  cy="0"
                  r="10"
                  fill="none"
                  stroke="#059669"
                  strokeWidth="2.2"
                  className="port-snap-pulse"
                />
              )}
              <circle
                cx="0"
                cy="0"
                r={r}
                fill={fillCol}
                stroke="#FFFFFF"
                strokeWidth="1.6"
              />
            </g>
          );
        })}
      </g>
    );
  };

  const commonProps = {
    transform: `translate(${node.x}, ${node.y})`,
    className: 'pid-node-interactive',
    onPointerEnter: () => setHovered(true),
    onPointerLeave: () => setHovered(false),
    onPointerDown: (e) => onPointerDown?.(e, node),
    onClick: (e) => onClick?.(e, node),
    onDoubleClick: (e) => onDoubleClick?.(e, node),
  };

  switch (node.type) {
    case 'drs':
      return (
        <g {...commonProps}>
          <g transform={rotTransform}>
            <rect
              x="-46"
              y="-32"
              width="92"
              height="64"
              rx="6"
              fill={palette.surface}
              stroke={palette.inletStroke}
              strokeWidth="2"
            />
          </g>
          <text
            x="0"
            y="-10"
            textAnchor="middle"
            fontFamily="Inter"
            fontSize="10.5"
            fontWeight="600"
            fill={palette.ink}
          >
            {node.label}
          </text>
          <text
            x="0"
            y="6"
            textAnchor="middle"
            fontFamily="JetBrains Mono"
            fontSize="10.5"
            fontWeight="600"
            fill={palette.inletStroke}
          >
            {node.sublabel}
          </text>
          <rect x="-32" y="12" width="64" height="14" rx="3" fill={palette.inletBg} />
          <text
            x="0"
            y="22"
            textAnchor="middle"
            fontFamily="JetBrains Mono"
            fontSize="10"
            fill={palette.inletText}
          >
            {st.pressureIn.toFixed(1)} psig
          </text>
          {renderSelectionOverlay(92, 64)}
        </g>
      );

    case 'ij':
      return (
        <g {...commonProps}>
          <g transform={rotTransform}>
            <rect
              x="-10"
              y="-16"
              width="20"
              height="32"
              rx="3"
              fill={palette.warnBg}
              stroke={palette.warnStroke}
              strokeWidth="1.5"
            />
            <line
              x1="0"
              y1="-16"
              x2="0"
              y2="16"
              stroke={palette.warnStroke}
              strokeWidth="1.5"
            />
          </g>
          <text
            x="0"
            y="34"
            textAnchor="middle"
            fontFamily="Inter"
            fontSize="10"
            fontWeight="600"
            fill={palette.inkMuted}
          >
            {node.label}
          </text>
          {renderSelectionOverlay(36, 38)}
        </g>
      );

    case 'pg': {
      const maxScale = node.maxScale || 100;
      const ratio = Math.min(1, Math.max(0, st.pressureOut / maxScale));
      const angleDeg = -135 + ratio * 270;
      const rad = ((angleDeg - 90) * Math.PI) / 180;
      const nx = Math.cos(rad) * 12;
      const ny = Math.sin(rad) * 12;
      const isInlet = node.zone === 'inlet';
      const strokeAccent = isInlet ? palette.inletStroke : palette.regStroke;
      const pillBg = isInlet ? palette.inletBg : palette.regBg;
      const pillText = isInlet ? palette.inletText : palette.regText;

      return (
        <g {...commonProps}>
          <g transform={rotTransform}>
            <circle
              cx="0"
              cy="0"
              r="20"
              fill={palette.surface}
              stroke={palette.ink}
              strokeWidth="2"
            />
            <circle
              cx="0"
              cy="0"
              r="16"
              fill={palette.surfaceSoft}
              stroke={palette.outline}
              strokeWidth="1"
            />
            <line
              x1="0"
              y1="0"
              x2={nx.toFixed(1)}
              y2={ny.toFixed(1)}
              stroke={strokeAccent}
              strokeWidth="2"
              strokeLinecap="round"
            />
            <circle cx="0" cy="0" r="2.5" fill={palette.ink} />
          </g>
          <rect
            x="-32"
            y="-38"
            width="64"
            height="16"
            rx="8"
            fill={pillBg}
            stroke={strokeAccent}
            strokeWidth="1"
          />
          <text
            x="0"
            y="-27"
            textAnchor="middle"
            fontFamily="JetBrains Mono"
            fontSize="10"
            fontWeight="600"
            fill={pillText}
          >
            {st.pressureOut.toFixed(1)} psig
          </text>
          {renderSelectionOverlay(44, 48)}
        </g>
      );
    }

    case 'bv': {
      const isOpen = node.isOpen !== false;
      const accent = !isOpen
        ? palette.closedStroke
        : node.zone === 'inlet'
        ? palette.inletStroke
        : palette.regStroke;
      return (
        <g {...commonProps}>
          <g transform={rotTransform}>
            <polygon
              points="-18,-12 0,0 -18,12"
              fill={palette.surface}
              stroke={accent}
              strokeWidth="2"
            />
            <polygon
              points="18,-12 0,0 18,12"
              fill={palette.surface}
              stroke={accent}
              strokeWidth="2"
            />
            <circle cx="0" cy="0" r="4.5" fill={accent} />
            <line
              x1="0"
              y1="-14"
              x2="0"
              y2="-5"
              stroke={palette.ink}
              strokeWidth="2"
            />
            {isOpen ? (
              <line
                x1="-12"
                y1="-14"
                x2="12"
                y2="-14"
                stroke={palette.ink}
                strokeWidth="3"
                strokeLinecap="round"
              />
            ) : (
              <line
                x1="0"
                y1="-22"
                x2="0"
                y2="-6"
                stroke={palette.errStroke}
                strokeWidth="3"
                strokeLinecap="round"
              />
            )}
          </g>
          <text
            x="0"
            y="34"
            textAnchor="middle"
            fontFamily="Inter"
            fontSize="10"
            fontWeight="600"
            fill={isOpen ? palette.inkMuted : palette.errStroke}
          >
            {node.label}
          </text>
          {renderSelectionOverlay(44, 46)}
        </g>
      );
    }

    case 'fs':
      return (
        <g {...commonProps}>
          <g transform={rotTransform}>
            {/* Left & right flanges */}
            <line x1="-22" y1="-12" x2="-22" y2="12" stroke={palette.strokeNeutral} strokeWidth="2" />
            <line x1="22" y1="-12" x2="22" y2="12" stroke={palette.strokeNeutral} strokeWidth="2" />
            {/* Separator diamond vessel */}
            <polygon
              points="0,-20 18,0 0,20 -18,0"
              fill={palette.surface}
              stroke={palette.strokeNeutral}
              strokeWidth="2"
            />
            <line
              x1="0"
              y1="-18"
              x2="0"
              y2="18"
              stroke={palette.inletStroke}
              strokeWidth="1.5"
              strokeDasharray="3 2"
            />
            {/* Bottom drain stub */}
            <line x1="0" y1="20" x2="0" y2="26" stroke={palette.strokeNeutral} strokeWidth="1.75" />
            <line x1="-5" y1="26" x2="5" y2="26" stroke={palette.strokeNeutral} strokeWidth="1.75" />
          </g>
          <text
            x="0"
            y="42"
            textAnchor="middle"
            fontFamily="Inter"
            fontSize="10"
            fontWeight="600"
            fill={palette.inkMuted}
          >
            {node.label}
          </text>
          {renderSelectionOverlay(48, 52)}
        </g>
      );

    case 'dgf':
      return (
        <g {...commonProps}>
          <g transform={rotTransform}>
            <rect
              x="-22"
              y="-34"
              width="44"
              height="68"
              rx="4"
              fill={palette.surface}
              stroke={palette.strokeNeutral}
              strokeWidth="2"
            />
            <line
              x1="-16"
              y1="-16"
              x2="16"
              y2="-16"
              stroke={palette.inletStroke}
              strokeWidth="1.5"
              strokeDasharray="3 2"
            />
            <line
              x1="-16"
              y1="16"
              x2="16"
              y2="16"
              stroke={palette.inletStroke}
              strokeWidth="1.5"
              strokeDasharray="3 2"
            />
          </g>
          <text
            x="0"
            y="4"
            textAnchor="middle"
            fontFamily="JetBrains Mono"
            fontSize="10"
            fontWeight="600"
            fill={palette.ink}
          >
            DGF
          </text>
          <text
            x="0"
            y="50"
            textAnchor="middle"
            fontFamily="Inter"
            fontSize="10"
            fontWeight="600"
            fill={palette.inkMuted}
          >
            {node.label}
          </text>
          {renderSelectionOverlay(48, 68)}
        </g>
      );

    case 'reducer':
      return (
        <g {...commonProps}>
          <g transform={rotTransform}>
            <polygon
              points="-13,-16 13,-9 13,9 -13,16"
              fill={palette.surfaceSoft}
              stroke={palette.strokeNeutral}
              strokeWidth="1.75"
            />
          </g>
          {node.label && (
            <text
              x="0"
              y="36"
              textAnchor="middle"
              fontFamily="JetBrains Mono"
              fontSize="10"
              fontWeight="600"
              fill={palette.inkMuted}
            >
              {node.label}
            </text>
          )}
          {renderSelectionOverlay(38, 38)}
        </g>
      );

    case 'expander':
      return (
        <g {...commonProps}>
          <g transform={rotTransform}>
            <polygon
              points="-13,-10 13,-20 13,20 -13,10"
              fill={palette.surfaceSoft}
              stroke={palette.strokeNeutral}
              strokeWidth="1.75"
            />
          </g>
          {node.label && (
            <text
              x="0"
              y="38"
              textAnchor="middle"
              fontFamily="JetBrains Mono"
              fontSize="10"
              fontWeight="600"
              fill={palette.inkMuted}
            >
              {node.label}
            </text>
          )}
          {renderSelectionOverlay(38, 42)}
        </g>
      );

    case 'ssv': {
      const tripped = st.tripped;
      const withFlange = node.withFlange !== false;
      return (
        <g {...commonProps}>
          <g transform={rotTransform}>
            {withFlange && (
              <>
                <line x1="-17" y1="-13" x2="-17" y2="13" stroke={palette.strokeNeutral} strokeWidth="2.2" strokeLinecap="round" />
                <line x1="17" y1="-13" x2="17" y2="13" stroke={palette.strokeNeutral} strokeWidth="2.2" strokeLinecap="round" />
              </>
            )}
            <polygon
              points="-16,-12 0,0 -16,12"
              fill={palette.surface}
              stroke={tripped ? palette.errStroke : palette.ink}
              strokeWidth="2"
            />
            <polygon
              points="16,-12 0,0 16,12"
              fill={palette.surface}
              stroke={tripped ? palette.errStroke : palette.ink}
              strokeWidth="2"
            />
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="-28"
              stroke={palette.ink}
              strokeWidth="2"
            />
            <rect
              x="-14"
              y="-44"
              width="28"
              height="16"
              rx="3"
              fill={tripped ? palette.errBg : palette.regBg}
              stroke={tripped ? palette.errStroke : palette.regStroke}
              strokeWidth="1.5"
            />
            <text
              x="0"
              y="-33"
              textAnchor="middle"
              fontFamily="JetBrains Mono"
              fontSize="9"
              fontWeight="700"
              fill={tripped ? palette.errText : palette.regText}
            >
              SSV
            </text>
          </g>
          {tripped && (
            <g>
              <rect
                x="-28"
                y="-64"
                width="56"
                height="16"
                rx="8"
                fill={palette.errStroke}
              />
              <text
                x="0"
                y="-53"
                textAnchor="middle"
                fontFamily="JetBrains Mono"
                fontSize="9"
                fontWeight="700"
                fill="#FFFFFF"
              >
                TRIPPED
              </text>
            </g>
          )}
          {renderSelectionOverlay(44, 68, -14)}
        </g>
      );
    }

    case 'reg': {
      const withFlange = node.withFlange !== false;
      return (
        <g {...commonProps}>
          <g transform={rotTransform}>
            {withFlange && (
              <>
                <line x1="-21" y1="-13" x2="-21" y2="13" stroke={palette.strokeNeutral} strokeWidth="2.2" strokeLinecap="round" />
                <line x1="21" y1="-13" x2="21" y2="13" stroke={palette.strokeNeutral} strokeWidth="2.2" strokeLinecap="round" />
              </>
            )}
            <polygon
              points="-20,-12 0,0 -20,12"
              fill={palette.surface}
              stroke={palette.regStroke}
              strokeWidth="2"
            />
            <polygon
              points="20,-12 0,0 20,12"
              fill={palette.surface}
              stroke={palette.regStroke}
              strokeWidth="2"
            />
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="-22"
              stroke={palette.regStroke}
              strokeWidth="2"
            />
            <path
              d="M -16 -22 C -16 -40, 16 -40, 16 -22 Z"
              fill={palette.regBg}
              stroke={palette.regStroke}
              strokeWidth="2"
            />
          </g>
          <text
            x="0"
            y="28"
            textAnchor="middle"
            fontFamily="Inter"
            fontSize="10"
            fontWeight="600"
            fill={palette.ink}
          >
            {node.label}
          </text>
          {renderSelectionOverlay(54, 74, -6)}
        </g>
      );
    }

    case 'reg_ssv': {
      const tripped = Boolean(st.tripped || node.ssvTripped);
      const withFlange = node.withFlange !== false;
      const ssvStroke = tripped ? palette.errStroke : palette.ink;
      return (
        <g {...commonProps}>
          <g transform={rotTransform}>
            {withFlange && (
              <>
                <line x1="-32" y1="-13" x2="-32" y2="13" stroke={palette.strokeNeutral} strokeWidth="2.2" strokeLinecap="round" />
                <line x1="32" y1="-13" x2="32" y2="13" stroke={palette.strokeNeutral} strokeWidth="2.2" strokeLinecap="round" />
              </>
            )}
            <polygon
              points="-30,-11 -15,0 -30,11"
              fill={palette.surface}
              stroke={ssvStroke}
              strokeWidth="2"
            />
            <polygon
              points="0,-11 -15,0 0,11"
              fill={palette.surface}
              stroke={ssvStroke}
              strokeWidth="2"
            />
            <line x1="-15" y1="0" x2="-15" y2="-28" stroke={ssvStroke} strokeWidth="2" />
            <line x1="-19" y1="-10" x2="-11" y2="-13" stroke={ssvStroke} strokeWidth="1.5" />
            <line x1="-19" y1="-15" x2="-11" y2="-18" stroke={ssvStroke} strokeWidth="1.5" />
            <line x1="-19" y1="-20" x2="-11" y2="-23" stroke={ssvStroke} strokeWidth="1.5" />
            <rect
              x="-28"
              y="-42"
              width="26"
              height="14"
              rx="3"
              fill={tripped ? palette.errBg : palette.regBg}
              stroke={tripped ? palette.errStroke : palette.regStroke}
              strokeWidth="1.5"
            />
            <text
              x="-15"
              y="-32"
              textAnchor="middle"
              fontFamily="JetBrains Mono"
              fontSize="8.5"
              fontWeight="700"
              fill={tripped ? palette.errText : palette.regText}
            >
              SSV
            </text>
            <polygon
              points="0,-11 15,0 0,11"
              fill={palette.surface}
              stroke={palette.regStroke}
              strokeWidth="2"
            />
            <polygon
              points="30,-11 15,0 30,11"
              fill={palette.surface}
              stroke={palette.regStroke}
              strokeWidth="2"
            />
            <line x1="15" y1="0" x2="15" y2="-20" stroke={palette.regStroke} strokeWidth="2" />
            <path
              d="M 1 -20 C 1 -36, 29 -36, 29 -20 Z"
              fill={palette.regBg}
              stroke={palette.regStroke}
              strokeWidth="2"
            />
          </g>
          {tripped && (
            <g>
              <rect x="-28" y="-64" width="56" height="16" rx="8" fill={palette.errStroke} />
              <text
                x="0"
                y="-53"
                textAnchor="middle"
                fontFamily="JetBrains Mono"
                fontSize="9"
                fontWeight="700"
                fill="#FFFFFF"
              >
                TRIPPED
              </text>
            </g>
          )}
          <text
            x="0"
            y="28"
            textAnchor="middle"
            fontFamily="Inter"
            fontSize="10"
            fontWeight="600"
            fill={palette.ink}
          >
            {node.label}
          </text>
          {renderSelectionOverlay(72, 74, -10)}
        </g>
      );
    }

    case 'rv':
      return (
        <g {...commonProps}>
          <g transform={rotTransform}>
            <polygon
              points="-12,4 12,4 0,-14"
              fill={st.venting ? palette.warnBg : palette.surface}
              stroke={palette.warnStroke}
              strokeWidth="2"
            />
          </g>
          <text
            x="0"
            y="22"
            textAnchor="middle"
            fontFamily="Inter"
            fontSize="9"
            fontWeight="600"
            fill={palette.warnText}
          >
            {node.label}
          </text>
          {st.venting && (
            <g className="relief-plume-active">
              <path
                d="M 0 -18 L -6 -32 M 0 -18 L 0 -36 M 0 -18 L 6 -32"
                stroke={palette.warnStroke}
                strokeWidth="2"
                strokeLinecap="round"
              />
              <rect
                x="-30"
                y="-52"
                width="60"
                height="16"
                rx="8"
                fill={palette.warnBg}
                stroke={palette.warnStroke}
                strokeWidth="1"
              />
              <text
                x="0"
                y="-41"
                textAnchor="middle"
                fontFamily="JetBrains Mono"
                fontSize="9"
                fontWeight="700"
                fill={palette.warnText}
              >
                VENTING
              </text>
            </g>
          )}
          {renderSelectionOverlay(38, 40)}
        </g>
      );

    case 'tee': {
      const accent = st.pressurized ? palette.regStroke : palette.strokeNeutral;
      const fillBg = st.pressurized ? palette.regBg : palette.surface;
      return (
        <g {...commonProps}>
          <g transform={rotTransform}>
            {/* Sleek minimal 22x22 rounded junction block — clean look, easy to grab */}
            <rect
              x="-11"
              y="-11"
              width="22"
              height="22"
              rx="6"
              fill={fillBg}
              stroke={accent}
              strokeWidth="2"
            />
            <circle
              cx="0"
              cy="0"
              r="3.5"
              fill={st.pressurized ? palette.regStroke : palette.closedStroke}
            />
          </g>
          {renderSelectionOverlay(30, 30)}
        </g>
      );
    }

    case 'tm': {
      const r = node.nominalSize >= 4 ? 26 : 22;
      const blade = r - 8;
      return (
        <g {...commonProps}>
          <g transform={rotTransform}>
            <circle
              cx="0"
              cy="0"
              r={r}
              fill={palette.surface}
              stroke={hasFlow ? palette.regStroke : palette.closedStroke}
              strokeWidth="2"
            />
            <g className={hasFlow ? 'turbine-spin' : 'turbine-stopped'}>
              <line
                x1="0"
                y1={-blade}
                x2="0"
                y2={blade}
                stroke={hasFlow ? palette.regStroke : palette.closedStroke}
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <line
                x1={-blade}
                y1="0"
                x2={blade}
                y2="0"
                stroke={hasFlow ? palette.regStroke : palette.closedStroke}
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <circle cx="0" cy="0" r="4.5" fill={palette.ink} />
            </g>
          </g>
          <rect
            x="-32"
            y={-r - 28}
            width="64"
            height="22"
            rx="3"
            fill="#0F172A"
            stroke={isDark ? '#334155' : 'none'}
            strokeWidth="1"
          />
          <text
            x="0"
            y={-r - 13}
            textAnchor="middle"
            fontFamily="JetBrains Mono"
            fontSize="10"
            fontWeight="600"
            fill={hasFlow ? '#34D399' : '#94A3B8'}
          >
            {st.flowLine.toFixed(1)} m³/h
          </text>
          <text
            x="0"
            y={r + 18}
            textAnchor="middle"
            fontFamily="Inter"
            fontSize="10"
            fontWeight="600"
            fill={palette.ink}
          >
            {node.label}
          </text>
          {renderSelectionOverlay(r * 2 + 12, r * 2 + 36, -8)}
        </g>
      );
    }

    case 'outlet':
      return (
        <g {...commonProps}>
          <g transform={rotTransform}>
            <rect
              x="-57"
              y="-24"
              width="114"
              height="48"
              rx="6"
              fill={palette.surface}
              stroke={hasFlow ? palette.regStroke : palette.closedStroke}
              strokeWidth="2"
            />
          </g>
          <text
            x="0"
            y="-4"
            textAnchor="middle"
            fontFamily="Inter"
            fontSize="10.5"
            fontWeight="600"
            fill={palette.ink}
          >
            {node.label}
          </text>
          <text
            x="0"
            y="12"
            textAnchor="middle"
            fontFamily="JetBrains Mono"
            fontSize="10"
            fontWeight="600"
            fill={hasFlow ? palette.regStroke : palette.closedStroke}
          >
            {Math.round(st.flowStd).toLocaleString()} m³/hr
          </text>
          {renderSelectionOverlay(114, 48)}
        </g>
      );

    case 'purging_point': {
      const isOpen = Boolean(node.isOpen);
      const isPurging = isOpen && st.pressurized;
      const strokeColor = isOpen ? palette.warnStroke : palette.strokeNeutral;
      const fillValve = isOpen ? palette.warnBg : palette.surface;
      const sizeText = node.sizeOption || `${node.nominalSize || 1}"`;

      return (
        <g {...commonProps}>
          <g transform={rotTransform}>
            {/* Bottom connection port marker */}
            <circle cx="0" cy="26" r="2.5" fill={strokeColor} />
            {/* Riser stem */}
            <line x1="0" y1="26" x2="0" y2="14" stroke={strokeColor} strokeWidth="2" />
            {/* Lower flange tick */}
            <line x1="-8" y1="14" x2="8" y2="14" stroke={strokeColor} strokeWidth="2" strokeLinecap="round" />
            {/* Inline vertical bow-tie valve */}
            <polygon
              points="-9,14 0,4 9,14"
              fill={fillValve}
              stroke={strokeColor}
              strokeWidth="1.8"
            />
            <polygon
              points="-9,-6 0,4 9,-6"
              fill={fillValve}
              stroke={strokeColor}
              strokeWidth="1.8"
            />
            {/* Upper flange tick */}
            <line x1="-8" y1="-6" x2="8" y2="-6" stroke={strokeColor} strokeWidth="2" strokeLinecap="round" />
            {/* Valve handle indicator */}
            <line
              x1="0"
              y1="4"
              x2="13"
              y2="4"
              stroke={isOpen ? palette.warnStroke : palette.ink}
              strokeWidth="2"
              strokeLinecap="round"
            />
            <line
              x1="13"
              y1={isOpen ? '-1' : '0'}
              x2="13"
              y2={isOpen ? '9' : '8'}
              stroke={isOpen ? palette.warnStroke : palette.ink}
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            {/* Upper stem to vent cap ring */}
            <line x1="0" y1="-6" x2="0" y2="-14" stroke={strokeColor} strokeWidth="2" />
            <circle
              cx="0"
              cy="-20"
              r="6"
              fill={isOpen ? palette.warnBg : palette.surface}
              stroke={strokeColor}
              strokeWidth="2"
            />
            {!isOpen && (
              <line x1="-3.5" y1="-20" x2="3.5" y2="-20" stroke={strokeColor} strokeWidth="1.5" />
            )}

            {/* Animated venting wisps when OPEN */}
            {isOpen && (
              <g className={isPurging ? 'relief-plume-active' : ''}>
                <path
                  d="M 0 -29 L -6 -41 M 0 -29 L 0 -44 M 0 -29 L 6 -41"
                  stroke={palette.warnStroke}
                  strokeWidth="2"
                  strokeLinecap="round"
                  opacity={isPurging ? 1 : 0.45}
                />
              </g>
            )}
          </g>

          {/* Compact PURGING amber pill badge */}
          {isOpen && (
            <g>
              <rect
                x="-32"
                y="-64"
                width="64"
                height="16"
                rx="8"
                fill={palette.warnBg}
                stroke={palette.warnStroke}
                strokeWidth="1"
              />
              <text
                x="0"
                y="-53"
                textAnchor="middle"
                fontFamily="JetBrains Mono"
                fontSize="9"
                fontWeight="700"
                fill={palette.warnText}
              >
                {isPurging ? 'PURGING' : 'OPEN VENT'}
              </text>
            </g>
          )}

          {/* Label */}
          <text
            x="0"
            y="42"
            textAnchor="middle"
            fontFamily="Inter"
            fontSize="9.5"
            fontWeight="600"
            fill={isOpen ? palette.warnText : palette.inkMuted}
          >
            {`${sizeText} PURGE`}
          </text>
          {renderSelectionOverlay(42, 62, 0)}
        </g>
      );
    }

    case 'offtake_point': {
      const isOpen = Boolean(node.isOpen);
      const isActive = isOpen && st.pressurized;
      const strokeColor = isActive
        ? palette.regStroke
        : isOpen
        ? palette.inletStroke
        : palette.strokeNeutral;
      const fillValve = isActive ? palette.regBg : palette.surface;
      const sizeText = node.sizeOption || `${node.nominalSize || 4}"`;

      return (
        <g {...commonProps}>
          <g transform={rotTransform}>
            {/* Top connection port marker */}
            <circle cx="0" cy="-26" r="2.5" fill={strokeColor} />
            {/* Drop stem */}
            <line x1="0" y1="-26" x2="0" y2="-14" stroke={strokeColor} strokeWidth="2.2" />
            {/* Upper flange tick */}
            <line x1="-9" y1="-14" x2="9" y2="-14" stroke={strokeColor} strokeWidth="2" strokeLinecap="round" />
            {/* Vertical ball valve bow-tie */}
            <polygon
              points="-10,-14 0,-2 10,-14"
              fill={fillValve}
              stroke={strokeColor}
              strokeWidth="1.8"
            />
            <polygon
              points="-10,10 0,-2 10,10"
              fill={fillValve}
              stroke={strokeColor}
              strokeWidth="1.8"
            />
            <circle cx="0" cy="-2" r="3.8" fill={strokeColor} />
            {/* Lower flange tick */}
            <line x1="-9" y1="10" x2="9" y2="10" stroke={strokeColor} strokeWidth="2" strokeLinecap="round" />
            {/* Stem to blind flange cap */}
            <line x1="0" y1="10" x2="0" y2="19" stroke={strokeColor} strokeWidth="2.2" />
            {/* Blind flange / cap bar */}
            <line
              x1="-12"
              y1="19"
              x2="12"
              y2="19"
              stroke={strokeColor}
              strokeWidth="3"
              strokeLinecap="round"
            />
            {!isOpen && (
              <line
                x1="-9"
                y1="24"
                x2="9"
                y2="24"
                stroke={strokeColor}
                strokeWidth="1.75"
                strokeLinecap="round"
              />
            )}
          </g>

          {/* Active Emerald Badge when OPEN & Pressurized */}
          {isActive && (
            <g>
              <rect
                x="-28"
                y="31"
                width="56"
                height="16"
                rx="8"
                fill={palette.regBg}
                stroke={palette.regStroke}
                strokeWidth="1"
              />
              <text
                x="0"
                y="42"
                textAnchor="middle"
                fontFamily="JetBrains Mono"
                fontSize="9"
                fontWeight="700"
                fill={palette.regText}
              >
                ACTIVE
              </text>
            </g>
          )}

          {/* Label */}
          <text
            x="0"
            y={isActive ? '60' : '42'}
            textAnchor="middle"
            fontFamily="Inter"
            fontSize="9.5"
            fontWeight="600"
            fill={isActive ? palette.regText : palette.inkMuted}
          >
            {isOpen ? `${sizeText} OFFTAKE` : `${sizeText} OFFTAKE (SPARE)`}
          </text>
          {renderSelectionOverlay(46, 62, 0)}
        </g>
      );
    }

    default:
      return (
        <g {...commonProps}>
          <g transform={rotTransform}>
            <rect
              x="-25"
              y="-16"
              width="50"
              height="32"
              rx="4"
              fill={palette.surface}
              stroke={palette.strokeNeutral}
              strokeWidth="1.5"
            />
          </g>
          <text x="0" y="4" textAnchor="middle" fontSize="10" fill={palette.ink}>
            {node.label}
          </text>
          {renderSelectionOverlay(50, 32)}
        </g>
      );
  }
}

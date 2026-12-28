import React, { useState } from 'react';
import { getNodePortsWorld } from '../../simulator/portUtils';
import { psigToBargLabel } from '../../simulator/cadSvgRenderer';

const CAD_FONT = "'Arial', 'Helvetica Neue', 'Inter', sans-serif";

function getCadSizeLabel(node) {
  if (node.sizeOption && !/psig/i.test(node.sizeOption)) {
    return node.sizeOption;
  }
  if (node.nominalSize !== undefined && node.nominalSize !== null) {
    const n = Number(node.nominalSize);
    if (Math.abs(n - 0.75) < 0.01) return '3/4"';
    if (Math.abs(n - 0.5) < 0.01) return '1/2"';
    return `${node.nominalSize}"`;
  }
  return '4"';
}

function isNodeFlanged(node) {
  if (typeof node.withFlange === 'boolean') return node.withFlange;
  if (node.type === 'diaphragm_meter') return (Number(node.nominalSize) || 1) >= 2;
  return true;
}

/**
 * Unified mating flange & horizontal pipe-stub sub-component shared by ALL 12 flangeable
 * P&ID equipment types across both `interactive` and `cad-print` render modes.
 *
 * - Always renders clean horizontal pipe stubs from `portSpan` into `bodyHalfW`.
 * - When `flanged === true`:
 *   - `interactive`: renders crisp vertical mating flange collars (`#334155` / `#CBD5E1`)
 *     with subtle bolt-stud ticks outside each end of the body (`3px–4px` clear gap).
 *   - `cad-print`: renders 2 pure-black `#000000` (`strokeWidth=1.6`) vertical flange bars.
 * - When `flanged === false`: renders ZERO outer vertical flange bars in BOTH modes.
 */
function FlangeEnds({
  flanged,
  mode = 'interactive',
  portSpan,
  bodyHalfW,
  flangeX,
  halfHeight = 11,
  showLeft = true,
  showRight = true,
  stubStroke,
  isDark = false,
}) {
  const fx = flangeX !== undefined ? flangeX : (portSpan + bodyHalfW) / 2;
  const isCad = mode === 'cad-print';
  const lineCol = isCad ? '#000000' : stubStroke || (isDark ? '#94A3B8' : '#475569');
  const stubW = isCad ? 1.25 : 2;
  const barCol = isCad ? '#000000' : isDark ? '#CBD5E1' : '#334155';
  const barW = isCad ? 1.6 : 2.3;
  const boltY = Math.max(4, halfHeight - 3.2);

  return (
    <g className="pid-flange-ends" data-flanged={flanged ? 'true' : 'false'}>
      {/* Horizontal inlet & outlet pipe stubs connecting ports cleanly into body */}
      {showLeft && (
        <line
          x1={-portSpan}
          y1="0"
          x2={-bodyHalfW}
          y2="0"
          stroke={lineCol}
          strokeWidth={stubW}
        />
      )}
      {showRight && (
        <line
          x1={bodyHalfW}
          y1="0"
          x2={portSpan}
          y2="0"
          stroke={lineCol}
          strokeWidth={stubW}
        />
      )}

      {/* Outer vertical mating flange bars (shown strictly when `flanged === true`) */}
      {flanged && showLeft && (
        <g data-flange-side="left">
          <line
            x1={-fx}
            y1={-halfHeight}
            x2={-fx}
            y2={halfHeight}
            stroke={barCol}
            strokeWidth={barW}
            strokeLinecap={isCad ? 'butt' : 'round'}
          />
          {!isCad && (
            <>
              <line
                x1={-fx - 2}
                y1={-boltY}
                x2={-fx + 2}
                y2={-boltY}
                stroke={barCol}
                strokeWidth="1.2"
              />
              <line
                x1={-fx - 2}
                y1={boltY}
                x2={-fx + 2}
                y2={boltY}
                stroke={barCol}
                strokeWidth="1.2"
              />
            </>
          )}
        </g>
      )}
      {flanged && showRight && (
        <g data-flange-side="right">
          <line
            x1={fx}
            y1={-halfHeight}
            x2={fx}
            y2={halfHeight}
            stroke={barCol}
            strokeWidth={barW}
            strokeLinecap={isCad ? 'butt' : 'round'}
          />
          {!isCad && (
            <>
              <line
                x1={fx - 2}
                y1={-boltY}
                x2={fx + 2}
                y2={-boltY}
                stroke={barCol}
                strokeWidth="1.2"
              />
              <line
                x1={fx - 2}
                y1={boltY}
                x2={fx + 2}
                y2={boltY}
                stroke={barCol}
                strokeWidth="1.2"
              />
            </>
          )}
        </g>
      )}
    </g>
  );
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

    case 'bv': {
      const isFlanged = isNodeFlanged(node);
      return (
        <g transform={tx} data-render-mode="cad-print" data-cad-type="bv" data-flanged={isFlanged ? 'true' : 'false'}>
          <g transform={rotTransform}>
            <FlangeEnds mode="cad-print" flanged={isFlanged} portSpan={20} bodyHalfW={13} flangeX={16.5} halfHeight={9.5} />
            <polygon points="-13,-9 0,0 -13,9" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" strokeLinejoin="miter" />
            <polygon points="13,-9 0,0 13,9" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" strokeLinejoin="miter" />
            <circle cx="0" cy="0" r="3.6" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" />
          </g>
          <text x="0" y="-14" textAnchor="middle" fontFamily={CAD_FONT} fontSize="9" fontWeight="500" fill="#000000">
            {`${size} BV`}
          </text>
        </g>
      );
    }

    case 'check_valve': {
      const isFlanged = isNodeFlanged(node);
      return (
        <g transform={tx} data-render-mode="cad-print" data-cad-type="check_valve" data-flanged={isFlanged ? 'true' : 'false'}>
          <g transform={rotTransform}>
            <FlangeEnds mode="cad-print" flanged={isFlanged} portSpan={22} bodyHalfW={12} flangeX={16} halfHeight={10} />
            <line x1="-12" y1="-9" x2="-12" y2="9" stroke="#000000" strokeWidth="1.2" />
            <line x1="12" y1="-9" x2="12" y2="9" stroke="#000000" strokeWidth="1.2" />
            <circle cx="-10" cy="-7" r="2" fill="#FFFFFF" stroke="#000000" strokeWidth="1.1" />
            <line x1="-8.4" y1="-5.8" x2="12" y2="9" stroke="#000000" strokeWidth="1.15" />
            <line x1="-7" y1="-14" x2="6" y2="-14" stroke="#000000" strokeWidth="1.05" />
            <polygon points="8.5,-14 4,-16.4 4,-11.6" fill="#000000" />
          </g>
          <text x="0" y="21" textAnchor="middle" fontFamily={CAD_FONT} fontSize="9" fontWeight="500" fill="#000000">
            {`${size} CV`}
          </text>
        </g>
      );
    }

    case 'globe_valve': {
      const isFlanged = isNodeFlanged(node);
      return (
        <g transform={tx} data-render-mode="cad-print" data-cad-type="globe_valve" data-flanged={isFlanged ? 'true' : 'false'}>
          <g transform={rotTransform}>
            <FlangeEnds mode="cad-print" flanged={isFlanged} portSpan={20} bodyHalfW={13} flangeX={16.5} halfHeight={9.5} />
            <polygon points="-13,-9 0,0 -13,9" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" strokeLinejoin="miter" />
            <polygon points="13,-9 0,0 13,9" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" strokeLinejoin="miter" />
            <circle cx="0" cy="0" r="3.8" fill="#000000" />
          </g>
          <text x="0" y="-14" textAnchor="middle" fontFamily={CAD_FONT} fontSize="9" fontWeight="500" fill="#000000">
            {`${size} GV`}
          </text>
        </g>
      );
    }

    case 'butterfly_valve': {
      const isFlanged = isNodeFlanged(node);
      return (
        <g transform={tx} data-render-mode="cad-print" data-cad-type="butterfly_valve" data-flanged={isFlanged ? 'true' : 'false'}>
          <g transform={rotTransform}>
            <FlangeEnds mode="cad-print" flanged={isFlanged} portSpan={20} bodyHalfW={12} flangeX={16} halfHeight={10} />
            <line x1="-12" y1="-9" x2="-12" y2="9" stroke="#000000" strokeWidth="1.2" />
            <line x1="12" y1="-9" x2="12" y2="9" stroke="#000000" strokeWidth="1.2" />
            <line x1="-12" y1="9" x2="12" y2="-9" stroke="#000000" strokeWidth="2.8" strokeLinecap="butt" />
            <circle cx="0" cy="0" r="3.6" fill="#000000" />
            <line x1="-2.2" y1="1.65" x2="2.2" y2="-1.65" stroke="#FFFFFF" strokeWidth="0.9" />
          </g>
          <text x="0" y="-14" textAnchor="middle" fontFamily={CAD_FONT} fontSize="9" fontWeight="500" fill="#000000">
            {`${size} BFV`}
          </text>
        </g>
      );
    }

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

    case 'fs': {
      const isFlanged = isNodeFlanged(node);
      return (
        <g transform={tx} data-render-mode="cad-print" data-cad-type="fs" data-flanged={isFlanged ? 'true' : 'false'}>
          <g transform={rotTransform}>
            <FlangeEnds mode="cad-print" flanged={isFlanged} portSpan={22} bodyHalfW={13} flangeX={17} halfHeight={11} />
            <polygon points="0,-13 13,0 0,13 -13,0" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" />
            <line x1="0" y1="-12" x2="0" y2="12" stroke="#000000" strokeWidth="0.95" strokeDasharray="2.5 2" />
            <line x1="0" y1="13" x2="0" y2="21" stroke="#000000" strokeWidth="1.1" />
            <line x1="-4" y1="21" x2="4" y2="21" stroke="#000000" strokeWidth="1.1" />
          </g>
          <text x="0" y="-18" textAnchor="middle" fontFamily={CAD_FONT} fontSize="9" fontWeight="500" fill="#000000">
            {`${size} FS`}
          </text>
        </g>
      );
    }

    case 'dgf': {
      const isFlanged = isNodeFlanged(node);
      return (
        <g transform={tx} data-render-mode="cad-print" data-cad-type="dgf" data-flanged={isFlanged ? 'true' : 'false'}>
          <g transform={rotTransform}>
            <FlangeEnds mode="cad-print" flanged={isFlanged} portSpan={22} bodyHalfW={12} flangeX={16} halfHeight={11} />
            <rect x="-12" y="-17" width="24" height="34" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" />
            <line x1="-4.5" y1="-14" x2="-4.5" y2="14" stroke="#000000" strokeWidth="0.9" strokeDasharray="3 2" />
            <line x1="4.5" y1="-14" x2="4.5" y2="14" stroke="#000000" strokeWidth="0.9" strokeDasharray="3 2" />
          </g>
          <text x="0" y="-21" textAnchor="middle" fontFamily={CAD_FONT} fontSize="9" fontWeight="500" fill="#000000">
            {`${size} DGF`}
          </text>
        </g>
      );
    }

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
      const isFlanged = isNodeFlanged(node);
      return (
        <g transform={tx} data-render-mode="cad-print" data-cad-type="ssv" data-flanged={isFlanged ? 'true' : 'false'}>
          <g transform={rotTransform}>
            <FlangeEnds
              mode="cad-print"
              flanged={isFlanged}
              portSpan={18}
              bodyHalfW={12}
              flangeX={15.5}
              halfHeight={9}
              showRight={!isPairedSsv}
            />
            {isPairedSsv && (
              <line x1="12" y1="0" x2="18" y2="0" stroke="#000000" strokeWidth="1.25" />
            )}
            <polygon points="-12,-8.5 0,0 -12,8.5" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" strokeLinejoin="miter" />
            <polygon points="12,-8.5 0,0 12,8.5" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" strokeLinejoin="miter" />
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
      const isFlanged = isNodeFlanged(node);
      const midX = pairedSsv ? ((pairedSsv.x - node.x) / 2).toFixed(1) : '0';
      return (
        <g transform={tx} data-render-mode="cad-print" data-cad-type="reg" data-flanged={isFlanged ? 'true' : 'false'}>
          <g transform={rotTransform}>
            <FlangeEnds
              mode="cad-print"
              flanged={isFlanged}
              portSpan={22}
              bodyHalfW={14}
              flangeX={18}
              halfHeight={9}
              showLeft={!pairedSsv}
            />
            {pairedSsv && (
              <line x1="-22" y1="0" x2="-14" y2="0" stroke="#000000" strokeWidth="1.25" />
            )}
            <polygon points="-14,-8.5 0,0 -14,8.5" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" strokeLinejoin="miter" />
            <polygon points="14,-8.5 0,0 14,8.5" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" strokeLinejoin="miter" />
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
      const isFlanged = isNodeFlanged(node);
      return (
        <g transform={tx} data-render-mode="cad-print" data-cad-type="reg_ssv" data-flanged={isFlanged ? 'true' : 'false'}>
          <g transform={rotTransform}>
            <FlangeEnds mode="cad-print" flanged={isFlanged} portSpan={34} bodyHalfW={27} flangeX={30.5} halfHeight={9.5} />
            <polygon points="-27,-8.5 -14,0 -27,8.5" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" strokeLinejoin="miter" />
            <polygon points="-1,-8.5 -14,0 -1,8.5" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" strokeLinejoin="miter" />
            <line x1="-14" y1="0" x2="-14" y2="-28" stroke="#000000" strokeWidth="1.1" />
            <line x1="-18" y1="-10" x2="-10" y2="-13" stroke="#000000" strokeWidth="0.95" />
            <line x1="-18" y1="-14.5" x2="-10" y2="-17.5" stroke="#000000" strokeWidth="0.95" />
            <line x1="-18" y1="-19" x2="-10" y2="-22" stroke="#000000" strokeWidth="0.95" />
            <rect x="-22" y="-33" width="16" height="5" fill="#FFFFFF" stroke="#000000" strokeWidth="1.1" />
            <polygon points="1,-8.5 14,0 1,8.5" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" strokeLinejoin="miter" />
            <polygon points="27,-8.5 14,0 27,8.5" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" strokeLinejoin="miter" />
            <line x1="14" y1="0" x2="14" y2="-18" stroke="#000000" strokeWidth="1.1" />
            <path d="M 3 -18 A 11 11 0 0 1 25 -18 Z" fill="#FFFFFF" stroke="#000000" strokeWidth="1.15" />
            {hasTop && (
              <>
                <line x1="-14" y1="-33" x2="-14" y2="-42" stroke="#000000" strokeWidth="0.9" />
                <line x1="14" y1="-29" x2="14" y2="-42" stroke="#000000" strokeWidth="0.9" />
                <line x1="-14" y1="-42" x2="14" y2="-42" stroke="#000000" strokeWidth="0.9" />
              </>
            )}
            {hasBottom && (
              <>
                <line x1="-14" y1="0" x2="-14" y2="16" stroke="#000000" strokeWidth="0.9" />
                <line x1="14" y1="0" x2="14" y2="16" stroke="#000000" strokeWidth="0.9" />
                <line x1="-14" y1="16" x2="14" y2="16" stroke="#000000" strokeWidth="0.9" />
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

    case 'tm':
    case 'meter': {
      const portSpan = (Number(node.nominalSize) || 4) < 4 ? 22 : 26;
      const gSize = node.gSize || node.rating || 'G-250';
      const isFlanged = isNodeFlanged(node);
      return (
        <g transform={tx} data-render-mode="cad-print" data-cad-type="tm" data-flanged={isFlanged ? 'true' : 'false'}>
          <g transform={rotTransform}>
            <FlangeEnds mode="cad-print" flanged={isFlanged} portSpan={portSpan} bodyHalfW={13} flangeX={17} halfHeight={12} />
            <rect x="-13" y="-13" width="26" height="26" fill="#FFFFFF" stroke="#000000" strokeWidth="1.2" />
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

    case 'diaphragm_meter': {
      const gSize = node.gSize || node.rating || 'G-10';
      const isFlanged = isNodeFlanged(node);
      return (
        <g transform={tx} data-render-mode="cad-print" data-cad-type="diaphragm_meter" data-flanged={isFlanged ? 'true' : 'false'}>
          <g transform={rotTransform}>
            <FlangeEnds mode="cad-print" flanged={isFlanged} portSpan={24} bodyHalfW={13} flangeX={17} halfHeight={12} />
            <rect x="-13" y="-13" width="26" height="26" fill="#FFFFFF" stroke="#000000" strokeWidth="1.2" />
            <text x="0" y="5" textAnchor="middle" fontFamily={CAD_FONT} fontSize="14" fontWeight="600" fill="#000000">
              D
            </text>
          </g>
          <text x="0" y="25" textAnchor="middle" fontFamily={CAD_FONT} fontSize="8.5" fontWeight="500" fill="#000000">
            {`${size} ${gSize}`}
          </text>
          <text x="0" y="35" textAnchor="middle" fontFamily={CAD_FONT} fontSize="8.5" fontWeight="500" fill="#000000">
            Diaphragm Meter
          </text>
        </g>
      );
    }

    case 'rotary_meter': {
      const gSize = node.gSize || node.rating || 'G-40';
      const isFlanged = isNodeFlanged(node);
      return (
        <g transform={tx} data-render-mode="cad-print" data-cad-type="rotary_meter" data-flanged={isFlanged ? 'true' : 'false'}>
          <g transform={rotTransform}>
            <FlangeEnds mode="cad-print" flanged={isFlanged} portSpan={24} bodyHalfW={13} flangeX={17} halfHeight={12} />
            <rect x="-13" y="-13" width="26" height="26" fill="#FFFFFF" stroke="#000000" strokeWidth="1.2" />
            <text x="0" y="5" textAnchor="middle" fontFamily={CAD_FONT} fontSize="14" fontWeight="600" fill="#000000">
              R
            </text>
          </g>
          <text x="0" y="25" textAnchor="middle" fontFamily={CAD_FONT} fontSize="8.5" fontWeight="500" fill="#000000">
            {`${size} ${gSize}`}
          </text>
          <text x="0" y="35" textAnchor="middle" fontFamily={CAD_FONT} fontSize="8.5" fontWeight="500" fill="#000000">
            Rotary Meter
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

    case 'elbow':
      return (
        <g transform={tx} data-render-mode="cad-print" data-cad-type="elbow">
          <g transform={rotTransform}>
            <path
              d="M -16 0 L 0 0 L 0 16"
              fill="none"
              stroke="#000000"
              strokeWidth="1.4"
              strokeLinejoin="miter"
              strokeLinecap="square"
            />
          </g>
        </g>
      );

    case 'tee':
      return (
        <g transform={tx} data-render-mode="cad-print" data-cad-type="tee">
          <g transform={rotTransform}>
            <line x1="-16" y1="0" x2="16" y2="0" stroke="#000000" strokeWidth="1.4" strokeLinecap="square" />
            <line x1="0" y1="0" x2="0" y2="16" stroke="#000000" strokeWidth="1.4" strokeLinecap="square" />
            <circle cx="0" cy="0" r="2.4" fill="#000000" />
          </g>
        </g>
      );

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
  simMode = 'edit',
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

  const isSimulating = simMode === 'running' || Boolean(playing);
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
          const isSmallFitting = node.type === 'tee' || node.type === 'elbow';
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
              className="pid-cursor-wire"
              style={{ pointerEvents: 'all' }}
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
                  : node.type === 'pg' ||
                    node.type === 'rv' ||
                    node.type === 'purging_point' ||
                    node.type === 'offtake_point'
                  ? 'Drag onto any pipeline to mount'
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
      const isFlanged = isNodeFlanged(node);
      const accent = !isOpen
        ? '#DC2626'
        : node.zone === 'inlet'
        ? palette.inletStroke
        : palette.regStroke;
      const bodyFill = !isOpen
        ? isDark
          ? '#2A1215'
          : '#FFF5F5'
        : palette.surface;
      const boreHoleFill = isDark ? '#0F172A' : '#FFFFFF';
      const boreLineStroke = isOpen ? '#059669' : '#DC2626';
      const handleStemStroke = isDark ? '#E2E8F0' : '#1E293B';
      return (
        <g {...commonProps}>
          <g transform={rotTransform}>
            <FlangeEnds
              flanged={isFlanged}
              portSpan={20}
              bodyHalfW={14}
              flangeX={17.5}
              halfHeight={11.5}
              stubStroke={accent}
              isDark={isDark}
            />
            <polygon
              points="-14,-11 0,0 -14,11"
              fill={bodyFill}
              stroke={accent}
              strokeWidth="2"
            />
            <polygon
              points="14,-11 0,0 14,11"
              fill={bodyFill}
              stroke={accent}
              strokeWidth="2"
            />
            {/* Prominent hollow white center bore distinguishing Ball Valve */}
            <circle
              cx="0"
              cy="0"
              r="7"
              fill={boreHoleFill}
              stroke={accent}
              strokeWidth="1.8"
            />
            {/* Flow-bore passage indicator: horizontal green (OPEN) vs vertical red (CLOSED) */}
            {isOpen ? (
              <line
                x1="-4.5"
                y1="0"
                x2="4.5"
                y2="0"
                stroke={boreLineStroke}
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            ) : (
              <line
                x1="0"
                y1="-4.5"
                x2="0"
                y2="4.5"
                stroke={boreLineStroke}
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            )}
            {/* Compact quarter-turn L-shaped lever handle */}
            {isOpen ? (
              <>
                <path
                  d="M 0 -7 L 0 -14 L 12 -14"
                  fill="none"
                  stroke={handleStemStroke}
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <line
                  x1="6.5"
                  y1="-14"
                  x2="12.5"
                  y2="-14"
                  stroke="#059669"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                />
              </>
            ) : (
              <>
                <path
                  d="M 0 -7 L 0 -13 L 5.5 -21"
                  fill="none"
                  stroke="#DC2626"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <line
                  x1="2.5"
                  y1="-16.6"
                  x2="5.8"
                  y2="-21.4"
                  stroke="#DC2626"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                />
              </>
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

    case 'check_valve': {
      const isBlocked = Boolean(st.reverseBlocked);
      const isAutoOpen = isSimulating && !isBlocked && (st.flowStd > 0 || st.flowLine > 0);
      const checkState = isBlocked ? 'blocked' : isAutoOpen ? 'auto-open' : 'sealed';
      const isFlanged = isNodeFlanged(node);
      const strokeCol = isBlocked
        ? '#DC2626'
        : isAutoOpen
        ? isDark
          ? '#34D399'
          : '#059669'
        : isDark
        ? '#94A3B8'
        : '#64748B';
      const arrowCol = isBlocked ? '#D97706' : strokeCol;
      const fillBg = isBlocked
        ? isDark
          ? '#450A0A'
          : '#FEF2F2'
        : isAutoOpen
        ? isDark
          ? '#064E3B'
          : '#ECFDF5'
        : palette.surface;
      return (
        <g {...commonProps} data-check-state={checkState}>
          <g transform={rotTransform}>
            <rect
              x="-14"
              y="-12"
              width="28"
              height="24"
              rx="3"
              fill={fillBg}
              opacity="0.7"
              className="valve-mech-transition"
            />
            <FlangeEnds
              flanged={isFlanged}
              portSpan={22}
              bodyHalfW={14}
              flangeX={18}
              halfHeight={11.5}
              stubStroke={strokeCol}
              isDark={isDark}
            />
            <line x1="-14" y1="-11" x2="-14" y2="11" stroke={strokeCol} strokeWidth="2.2" className="valve-mech-transition" />
            <line x1="14" y1="-11" x2="14" y2="11" stroke={strokeCol} strokeWidth="2.2" className="valve-mech-transition" />
            {/* Faint closed seat reference line when hinged disc swings open on forward flow */}
            {isAutoOpen && (
              <line
                x1="-10"
                y1="-7.7"
                x2="13.5"
                y2="10.5"
                stroke={strokeCol}
                strokeWidth="1.1"
                strokeDasharray="2 2"
                opacity="0.35"
              />
            )}
            {/* Hinged swing-disc: swings UPWARD open on forward flow, seats closed diagonally on no-flow / backflow */}
            <g
              className="valve-mech-transition"
              data-disc-open={isAutoOpen ? 'true' : 'false'}
              style={{
                transformOrigin: '-11px -8.5px',
                transform: isAutoOpen ? 'rotate(-34deg)' : 'rotate(0deg)',
              }}
            >
              <line
                x1="-11"
                y1="-8.5"
                x2="13.5"
                y2="10.5"
                stroke={strokeCol}
                strokeWidth={isBlocked ? '2.8' : '2.3'}
                strokeLinecap="round"
              />
              {isBlocked && (
                <circle cx="13" cy="10" r="2.2" fill="#DC2626" />
              )}
            </g>
            {/* Top-left hinge pin */}
            <circle
              cx="-11"
              cy="-8.5"
              r="2.7"
              fill={palette.surface}
              stroke={strokeCol}
              strokeWidth="1.8"
            />
            {/* Top permitted flow direction arrow */}
            <line x1="-9" y1="-17" x2="7" y2="-17" stroke={arrowCol} strokeWidth="1.7" strokeLinecap="round" />
            <polygon points="10.5,-17 5.5,-20 5.5,-14" fill={arrowCol} />
          </g>
          {isBlocked && (
            <g data-check-badge="blocked">
              <rect
                x="-28"
                y="-38"
                width="56"
                height="14"
                rx="7"
                fill="#DC2626"
                stroke="#D97706"
                strokeWidth="0.9"
              />
              <text
                x="0"
                y="-28.5"
                textAnchor="middle"
                fontFamily="JetBrains Mono"
                fontSize="8"
                fontWeight="700"
                fill="#FFFFFF"
              >
                BLOCKED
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
            fill={isBlocked ? '#DC2626' : isAutoOpen ? '#059669' : palette.inkMuted}
          >
            {node.label}
          </text>
          {renderSelectionOverlay(48, 48, -2)}
        </g>
      );
    }

    case 'globe_valve': {
      const isOpen = node.isOpen !== false;
      const isFlanged = isNodeFlanged(node);
      const strokeCol = isOpen
        ? isDark
          ? '#34D399'
          : '#059669'
        : '#DC2626';
      const bodyFill = isOpen
        ? isDark
          ? '#064E3B'
          : '#D1FAE5'
        : isDark
        ? '#450A0A'
        : '#FEE2E2';
      const plugFill = isOpen ? '#059669' : '#DC2626';
      const handwheelCol = isOpen
        ? isDark
          ? '#34D399'
          : '#047857'
        : isDark
        ? '#F87171'
        : '#B91C1C';
      return (
        <g {...commonProps} data-globe-state={isOpen ? 'open' : 'closed'}>
          <g transform={rotTransform}>
            <FlangeEnds
              flanged={isFlanged}
              portSpan={20}
              bodyHalfW={14}
              flangeX={17.5}
              halfHeight={11}
              stubStroke={strokeCol}
              isDark={isDark}
            />
            <polygon
              points="-14,-10 0,0 -14,10"
              fill={bodyFill}
              stroke={strokeCol}
              strokeWidth="2"
              className="valve-mech-transition"
            />
            <polygon
              points="14,-10 0,0 14,10"
              fill={bodyFill}
              stroke={strokeCol}
              strokeWidth="2"
              className="valve-mech-transition"
            />
            {/* Stationary bonnet neck connecting center globe plug to rising stem */}
            <line
              x1="0"
              y1="-6.5"
              x2="0"
              y2="-11"
              stroke={handwheelCol}
              strokeWidth="2.2"
              className="valve-mech-transition"
            />
            {/* Physical rising stem + horizontal T-bar handwheel: UP (0px) when OPEN, DOWN (+6px) when CLOSED */}
            <g
              className="valve-mech-transition"
              data-stem-position={isOpen ? 'raised' : 'lowered'}
              style={{
                transform: isOpen ? 'translateY(0px)' : 'translateY(6px)',
              }}
            >
              <line
                x1="0"
                y1="-10"
                x2="0"
                y2="-21"
                stroke={handwheelCol}
                strokeWidth="2.2"
              />
              <line
                x1="-3.5"
                y1="-15"
                x2="3.5"
                y2="-15"
                stroke={handwheelCol}
                strokeWidth="1.6"
                strokeLinecap="round"
              />
              <path
                d="M -10.5 -21 H 10.5"
                fill="none"
                stroke={handwheelCol}
                strokeWidth="2.6"
                strokeLinecap="round"
              />
              <circle cx="-10.5" cy="-21" r="1.9" fill={handwheelCol} />
              <circle cx="10.5" cy="-21" r="1.9" fill={handwheelCol} />
            </g>
            {/* Prominent solid filled center globe plug with crisp white pass-through (—) or stop (✕) indicator */}
            <circle
              cx="0"
              cy="0"
              r="6.5"
              fill={plugFill}
              className="valve-mech-transition"
            />
            {isOpen ? (
              <line
                x1="-3.4"
                y1="0"
                x2="3.4"
                y2="0"
                stroke="#FFFFFF"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            ) : (
              <path
                d="M -2.7 -2.7 L 2.7 2.7 M 2.7 -2.7 L -2.7 2.7"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            )}
          </g>
          {/* Compact status pill during Simulation Mode */}
          {isSimulating &&
            (isOpen ? (
              <g data-globe-badge="open">
                <rect
                  x="-21"
                  y="-39"
                  width="42"
                  height="13"
                  rx="6.5"
                  fill={isDark ? '#064E3B' : '#ECFDF5'}
                  stroke="#059669"
                  strokeWidth="0.9"
                />
                <circle cx="-13" cy="-32.5" r="2.2" fill="#059669" />
                <text
                  x="3"
                  y="-29.8"
                  textAnchor="middle"
                  fontFamily="JetBrains Mono"
                  fontSize="7.5"
                  fontWeight="700"
                  fill={isDark ? '#6EE7B7' : '#047857'}
                >
                  OPEN
                </text>
              </g>
            ) : (
              <g data-globe-badge="closed">
                <rect
                  x="-23"
                  y="-39"
                  width="46"
                  height="13.5"
                  rx="6.75"
                  fill="#DC2626"
                />
                <text
                  x="0"
                  y="-29.6"
                  textAnchor="middle"
                  fontFamily="JetBrains Mono"
                  fontSize="7.5"
                  fontWeight="700"
                  fill="#FFFFFF"
                >
                  CLOSED
                </text>
              </g>
            ))}
          <text
            x="0"
            y="26"
            textAnchor="middle"
            fontFamily="Inter"
            fontSize="10"
            fontWeight="600"
            fill={isOpen ? '#059669' : '#DC2626'}
          >
            {node.label}
          </text>
          {renderSelectionOverlay(46, 50, -4)}
        </g>
      );
    }

    case 'butterfly_valve': {
      const isOpen = node.isOpen !== false;
      const isFlanged = isNodeFlanged(node);
      const strokeCol = !isOpen
        ? palette.errStroke
        : st.zoneSolved === 'inlet' && st.pressurized
        ? palette.inletStroke
        : palette.regStroke;
      const fillCol = !isOpen
        ? palette.errBg
        : st.zoneSolved === 'inlet' && st.pressurized
        ? palette.inletBg
        : palette.regBg;
      return (
        <g {...commonProps}>
          <g transform={rotTransform}>
            <rect x="-13" y="-12" width="26" height="24" rx="3" fill={fillCol} opacity="0.55" />
            <FlangeEnds
              flanged={isFlanged}
              portSpan={20}
              bodyHalfW={13}
              flangeX={17}
              halfHeight={11.5}
              stubStroke={strokeCol}
              isDark={isDark}
            />
            <line x1="-13" y1="-11" x2="-13" y2="11" stroke={strokeCol} strokeWidth="2" />
            <line x1="13" y1="-11" x2="13" y2="11" stroke={strokeCol} strokeWidth="2" />
            {/* Bold throttle disc: diagonal when OPEN, vertical block when CLOSED */}
            {isOpen ? (
              <line x1="-12" y1="10" x2="12" y2="-10" stroke={strokeCol} strokeWidth="3.2" strokeLinecap="round" />
            ) : (
              <line x1="0" y1="-11" x2="0" y2="11" stroke={strokeCol} strokeWidth="3.6" strokeLinecap="round" />
            )}
            <circle cx="0" cy="0" r="4.2" fill={strokeCol} stroke={palette.surface} strokeWidth="1.2" />
            {/* Quarter-turn lever indicator */}
            <line x1="0" y1="-11" x2="0" y2="-17" stroke={strokeCol} strokeWidth="1.8" />
            <line x1="0" y1="-17" x2={isOpen ? '10' : '-8'} y2="-17" stroke={strokeCol} strokeWidth="2.6" strokeLinecap="round" />
          </g>
          <text
            x="0"
            y="27"
            textAnchor="middle"
            fontFamily="Inter"
            fontSize="10"
            fontWeight="600"
            fill={isOpen ? palette.inkMuted : palette.errStroke}
          >
            {node.label}
          </text>
          {renderSelectionOverlay(46, 46, -2)}
        </g>
      );
    }

    case 'fs': {
      const isFlanged = isNodeFlanged(node);
      return (
        <g {...commonProps}>
          <g transform={rotTransform}>
            <FlangeEnds
              flanged={isFlanged}
              portSpan={22}
              bodyHalfW={15}
              flangeX={18.5}
              halfHeight={12}
              stubStroke={palette.strokeNeutral}
              isDark={isDark}
            />
            {/* Separator diamond vessel */}
            <polygon
              points="0,-18 15,0 0,18 -15,0"
              fill={palette.surface}
              stroke={palette.strokeNeutral}
              strokeWidth="2"
            />
            <line
              x1="0"
              y1="-16"
              x2="0"
              y2="16"
              stroke={palette.inletStroke}
              strokeWidth="1.5"
              strokeDasharray="3 2"
            />
            {/* Bottom drain stub */}
            <line x1="0" y1="18" x2="0" y2="25" stroke={palette.strokeNeutral} strokeWidth="1.75" />
            <line x1="-5" y1="25" x2="5" y2="25" stroke={palette.strokeNeutral} strokeWidth="1.75" />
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
    }

    case 'dgf': {
      const isFlanged = isNodeFlanged(node);
      return (
        <g {...commonProps}>
          <g transform={rotTransform}>
            <FlangeEnds
              flanged={isFlanged}
              portSpan={22}
              bodyHalfW={15}
              flangeX={18.5}
              halfHeight={12}
              stubStroke={palette.strokeNeutral}
              isDark={isDark}
            />
            <rect
              x="-15"
              y="-30"
              width="30"
              height="60"
              rx="4"
              fill={palette.surface}
              stroke={palette.strokeNeutral}
              strokeWidth="2"
            />
            <line
              x1="-11"
              y1="-15"
              x2="11"
              y2="-15"
              stroke={palette.inletStroke}
              strokeWidth="1.5"
              strokeDasharray="3 2"
            />
            <line
              x1="-11"
              y1="15"
              x2="11"
              y2="15"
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
            fontSize="9.5"
            fontWeight="600"
            fill={palette.ink}
          >
            DGF
          </text>
          <text
            x="0"
            y="46"
            textAnchor="middle"
            fontFamily="Inter"
            fontSize="10"
            fontWeight="600"
            fill={palette.inkMuted}
          >
            {node.label}
          </text>
          {renderSelectionOverlay(48, 66)}
        </g>
      );
    }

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
      const isFlanged = isNodeFlanged(node);
      return (
        <g {...commonProps}>
          <g transform={rotTransform}>
            <FlangeEnds
              flanged={isFlanged}
              portSpan={18}
              bodyHalfW={12}
              flangeX={15.5}
              halfHeight={11.5}
              stubStroke={tripped ? palette.errStroke : palette.ink}
              isDark={isDark}
            />
            <polygon
              points="-12,-11 0,0 -12,11"
              fill={palette.surface}
              stroke={tripped ? palette.errStroke : palette.ink}
              strokeWidth="2"
            />
            <polygon
              points="12,-11 0,0 12,11"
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
      const isFlanged = isNodeFlanged(node);
      return (
        <g {...commonProps}>
          <g transform={rotTransform}>
            <FlangeEnds
              flanged={isFlanged}
              portSpan={22}
              bodyHalfW={15}
              flangeX={18.5}
              halfHeight={11.5}
              stubStroke={palette.regStroke}
              isDark={isDark}
            />
            <polygon
              points="-15,-11 0,0 -15,11"
              fill={palette.surface}
              stroke={palette.regStroke}
              strokeWidth="2"
            />
            <polygon
              points="15,-11 0,0 15,11"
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
      const isFlanged = isNodeFlanged(node);
      const ssvStroke = tripped ? palette.errStroke : palette.ink;
      return (
        <g {...commonProps}>
          <g transform={rotTransform}>
            <FlangeEnds
              flanged={isFlanged}
              portSpan={34}
              bodyHalfW={27}
              flangeX={30.5}
              halfHeight={11.5}
              stubStroke={palette.regStroke}
              isDark={isDark}
            />
            <polygon
              points="-27,-11 -14,0 -27,11"
              fill={palette.surface}
              stroke={ssvStroke}
              strokeWidth="2"
            />
            <polygon
              points="-1,-11 -14,0 -1,11"
              fill={palette.surface}
              stroke={ssvStroke}
              strokeWidth="2"
            />
            <line x1="-14" y1="0" x2="-14" y2="-28" stroke={ssvStroke} strokeWidth="2" />
            <line x1="-18" y1="-10" x2="-10" y2="-13" stroke={ssvStroke} strokeWidth="1.5" />
            <line x1="-18" y1="-15" x2="-10" y2="-18" stroke={ssvStroke} strokeWidth="1.5" />
            <line x1="-18" y1="-20" x2="-10" y2="-23" stroke={ssvStroke} strokeWidth="1.5" />
            <rect
              x="-27"
              y="-42"
              width="26"
              height="14"
              rx="3"
              fill={tripped ? palette.errBg : palette.regBg}
              stroke={tripped ? palette.errStroke : palette.regStroke}
              strokeWidth="1.5"
            />
            <text
              x="-14"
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
              points="1,-11 14,0 1,11"
              fill={palette.surface}
              stroke={palette.regStroke}
              strokeWidth="2"
            />
            <polygon
              points="27,-11 14,0 27,11"
              fill={palette.surface}
              stroke={palette.regStroke}
              strokeWidth="2"
            />
            <line x1="14" y1="0" x2="14" y2="-20" stroke={palette.regStroke} strokeWidth="2" />
            <path
              d="M 1 -20 C 1 -36, 27 -36, 27 -20 Z"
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

    case 'elbow': {
      const accent = st.pressurized
        ? st.zoneSolved === 'inlet'
          ? palette.inletStroke
          : palette.regStroke
        : palette.strokeNeutral;
      const sizeText = node.sizeOption || `${node.nominalSize || 6}"`;
      return (
        <g {...commonProps}>
          <g transform={rotTransform}>
            {/* Generous transparent hit area for easy drag/select */}
            <rect x="-18" y="-12" width="32" height="30" rx="6" fill="transparent" />
            {/* Crisp 90° curved elbow pipe bend from left (-16, 0) to bottom (0, 16) */}
            <path
              d="M -16 0 L -5 0 Q 0 0 0 5 L 0 16"
              fill="none"
              stroke={accent}
              strokeWidth="4"
              strokeLinecap="round"
            />
            {/* Subtle weld tick marks at the 2 ends */}
            <line x1="-13" y1="-4.5" x2="-13" y2="4.5" stroke={accent} strokeWidth="1.6" strokeLinecap="round" />
            <line x1="-4.5" y1="13" x2="4.5" y2="13" stroke={accent} strokeWidth="1.6" strokeLinecap="round" />
          </g>
          <text
            x="0"
            y="-14"
            textAnchor="middle"
            fontFamily="Inter"
            fontSize="9"
            fontWeight="600"
            fill={palette.inkMuted}
          >
            {node.label || `${sizeText} Elbow`}
          </text>
          {renderSelectionOverlay(34, 34)}
        </g>
      );
    }

    case 'tee': {
      const accent = st.pressurized
        ? st.zoneSolved === 'inlet'
          ? palette.inletStroke
          : palette.regStroke
        : palette.strokeNeutral;
      const sizeText = node.sizeOption || `${node.nominalSize || 6}"`;
      return (
        <g {...commonProps}>
          <g transform={rotTransform}>
            {/* Generous transparent hit area for easy drag/select */}
            <rect x="-18" y="-12" width="36" height="30" rx="6" fill="transparent" />
            {/* Clean 3-port T-shaped pipe junction: left (-16,0), right (16,0), bottom (0,16) */}
            <line x1="-16" y1="0" x2="16" y2="0" stroke={accent} strokeWidth="4" strokeLinecap="round" />
            <line x1="0" y1="0" x2="0" y2="16" stroke={accent} strokeWidth="4" strokeLinecap="round" />
            {/* Subtle weld ticks at the 3 port ends */}
            <line x1="-13" y1="-4.5" x2="-13" y2="4.5" stroke={accent} strokeWidth="1.5" strokeLinecap="round" />
            <line x1="13" y1="-4.5" x2="13" y2="4.5" stroke={accent} strokeWidth="1.5" strokeLinecap="round" />
            <line x1="-4.5" y1="13" x2="4.5" y2="13" stroke={accent} strokeWidth="1.5" strokeLinecap="round" />
            {/* Center branch junction dot */}
            <circle cx="0" cy="0" r="3.8" fill={palette.surface} stroke={accent} strokeWidth="2" />
          </g>
          <text
            x="0"
            y="-14"
            textAnchor="middle"
            fontFamily="Inter"
            fontSize="9"
            fontWeight="600"
            fill={palette.inkMuted}
          >
            {node.label || `${sizeText} Tee`}
          </text>
          {renderSelectionOverlay(34, 34)}
        </g>
      );
    }

    case 'tm':
    case 'meter': {
      const portSpan = (Number(node.nominalSize) || 4) < 4 ? 22 : 26;
      const r = portSpan === 26 ? 20 : 16;
      const blade = r - 6;
      const isFlanged = isNodeFlanged(node);
      const strokeCol = hasFlow ? palette.regStroke : palette.closedStroke;
      const flowText = `${Number(st.flowLine || 0).toFixed(1)} m³/h`;
      const pillW = Math.max(68, Math.ceil(flowText.length * 6.0 + 16));
      const pillX = -pillW / 2;
      return (
        <g {...commonProps}>
          <g transform={rotTransform}>
            <FlangeEnds
              flanged={isFlanged}
              portSpan={portSpan}
              bodyHalfW={r}
              flangeX={r + 3}
              halfHeight={12}
              stubStroke={strokeCol}
              isDark={isDark}
            />
            <circle
              cx="0"
              cy="0"
              r={r}
              fill={palette.surface}
              stroke={strokeCol}
              strokeWidth="2"
            />
            <g className={hasFlow ? 'turbine-spin' : 'turbine-stopped'}>
              <line
                x1="0"
                y1={-blade}
                x2="0"
                y2={blade}
                stroke={strokeCol}
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <line
                x1={-blade}
                y1="0"
                x2={blade}
                y2="0"
                stroke={strokeCol}
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <circle cx="0" cy="0" r="4" fill={palette.ink} />
            </g>
          </g>
          <rect
            x={pillX}
            y={-r - 28}
            width={pillW}
            height="22"
            rx="3"
            fill="#0F172A"
            stroke={isDark ? '#334155' : 'none'}
            strokeWidth="1"
          />
          <text
            x="0"
            y={-r - 13.5}
            textAnchor="middle"
            fontFamily="JetBrains Mono"
            fontSize="9.5"
            fontWeight="600"
            fill={hasFlow ? '#34D399' : '#94A3B8'}
          >
            {flowText}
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
          {renderSelectionOverlay(portSpan * 2 + 6, r * 2 + 36, -8)}
        </g>
      );
    }

    case 'diaphragm_meter': {
      const isFlanged = isNodeFlanged(node);
      const gradId = `diaph-grad-${node.id}`;
      const accent = hasFlow
        ? '#4F46E5'
        : st.pressurized
        ? '#6366F1'
        : palette.closedStroke;
      const sizeText = getCadSizeLabel(node);
      const ratingText = node.gSize || node.rating || 'G-10';
      const flowText = `${Number(st.flowLine || 0).toFixed(1)} m³/h`;
      const pillW = Math.max(76, Math.ceil(18 + flowText.length * 6.0 + 10));
      const pillX = -pillW / 2;
      return (
        <g {...commonProps}>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={isDark ? '#1E293B' : '#F8FAFC'} />
              <stop offset="100%" stopColor={isDark ? '#1E1B4B' : '#EEF2FF'} />
            </linearGradient>
          </defs>
          <g transform={rotTransform}>
            {/* Unified flange collars & horizontal manifold stubs at exact ±24 port span */}
            <FlangeEnds
              flanged={isFlanged}
              portSpan={24}
              bodyHalfW={15}
              flangeX={20.5}
              halfHeight={9.5}
              stubStroke={accent}
              isDark={isDark}
            />
            {/* Top twin manifold bosses dropping from horizontal pipe line into meter top deck */}
            <line x1="-15" y1="0" x2="-11" y2="0" stroke={accent} strokeWidth="2.2" />
            <line x1="15" y1="0" x2="11" y2="0" stroke={accent} strokeWidth="2.2" />
            <rect
              x="-13.5"
              y="-3"
              width="5"
              height="9"
              rx="1"
              fill={isDark ? '#312E81' : '#E0E7FF'}
              stroke={accent}
              strokeWidth="1.4"
            />
            <rect
              x="8.5"
              y="-3"
              width="5"
              height="9"
              rx="1"
              fill={isDark ? '#312E81' : '#E0E7FF'}
              stroke={accent}
              strokeWidth="1.4"
            />
            {/* Tapered twin-chamber Diaphragm Meter casing */}
            <path
              d="M -17 6 L 17 6 C 18.5 6, 19.5 7.2, 19 9 L 17.5 28 C 17.2 30.2, 15.8 31.5, 13.5 31.5 L -13.5 31.5 C -15.8 31.5, -17.2 30.2, -17.5 28 L -19 9 C -19.5 7.2, -18.5 6, -17 6 Z"
              fill={`url(#${gradId})`}
              stroke={accent}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            {/* Center seam & lower twin bellows chamber ribs (pulsing gently on live flow) */}
            <line
              x1="-17.5"
              y1="20.5"
              x2="17.5"
              y2="20.5"
              stroke={accent}
              strokeWidth="1"
              opacity="0.4"
            />
            <g className={hasFlow ? 'diaphragm-pulse' : 'diaphragm-stopped'}>
              <line x1="-10" y1="22.5" x2="-10" y2="29" stroke="#4F46E5" strokeWidth="1.5" strokeLinecap="round" />
              <line x1="-5" y1="22.5" x2="-5" y2="29" stroke="#4F46E5" strokeWidth="1.5" strokeLinecap="round" />
              <line x1="0" y1="22.5" x2="0" y2="29" stroke="#4F46E5" strokeWidth="1.5" strokeLinecap="round" />
              <line x1="5" y1="22.5" x2="5" y2="29" stroke="#4F46E5" strokeWidth="1.5" strokeLinecap="round" />
              <line x1="10" y1="22.5" x2="10" y2="29" stroke="#4F46E5" strokeWidth="1.5" strokeLinecap="round" />
            </g>
            {/* Compact D emblem badge on top manifold center */}
            <rect
              x="-6"
              y="-6.5"
              width="12"
              height="11"
              rx="2.5"
              fill={isDark ? '#312E81' : '#EEF2FF'}
              stroke={accent}
              strokeWidth="1.2"
            />
            <text
              x="0"
              y="2"
              textAnchor="middle"
              fontFamily="Inter"
              fontSize="8.5"
              fontWeight="800"
              fill={isDark ? '#C7D2FE' : '#4338CA'}
            >
              D
            </text>
          </g>

          {/* Front Dark Slate Odometer Register Bezel — dynamically sized so large flows never clip */}
          <rect
            x={pillX}
            y="6.5"
            width={pillW}
            height="14.5"
            rx="3.5"
            fill="#0F172A"
            stroke={isDark ? '#4338CA' : '#334155'}
            strokeWidth="0.9"
          />
          <circle
            cx={pillX + 9}
            cy="13.75"
            r="2.8"
            fill={hasFlow ? '#34D399' : '#64748B'}
            className={hasFlow ? 'diaphragm-pulse' : ''}
          />
          <text
            x={pillX + 16}
            y="16.8"
            textAnchor="start"
            fontFamily="JetBrains Mono"
            fontSize="8.8"
            fontWeight="600"
            fill={hasFlow ? '#38BDF8' : '#94A3B8'}
          >
            {flowText}
          </text>

          {/* Rating & Label */}
          <text
            x="0"
            y="43"
            textAnchor="middle"
            fontFamily="Inter"
            fontSize="9.5"
            fontWeight="600"
            fill={palette.ink}
          >
            {node.label || `${sizeText} ${ratingText} Diaphragm`}
          </text>
          {renderSelectionOverlay(54, 52, 12)}
        </g>
      );
    }

    case 'rotary_meter': {
      const isFlanged = isNodeFlanged(node);
      const gradId = `rotary-grad-${node.id}`;
      const accent = hasFlow
        ? '#0891B2'
        : st.pressurized
        ? '#06B6D4'
        : palette.closedStroke;
      const lobeFill = isDark ? '#164E63' : '#CCFBF1';
      const lobeStroke = isDark ? '#22D3EE' : '#0E7490';
      const sizeText = getCadSizeLabel(node);
      const ratingText = node.gSize || node.rating || 'G-40';
      const flowText = `${Number(st.flowLine || 0).toFixed(1)} m³/h`;
      const textAreaW = Math.max(54, Math.ceil(flowText.length * 6.0));
      const pillW = 4 + 16 + 6 + textAreaW + 8;
      const pillX = -pillW / 2;
      return (
        <g {...commonProps}>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={isDark ? '#0F172A' : '#FFFFFF'} />
              <stop offset="100%" stopColor={isDark ? '#083344' : '#F0FDFA'} />
            </linearGradient>
          </defs>
          <g transform={rotTransform}>
            {/* Unified flange collars & horizontal end necks at exact ±24 port span */}
            <FlangeEnds
              flanged={isFlanged}
              portSpan={24}
              bodyHalfW={17}
              flangeX={20.5}
              halfHeight={11}
              stubStroke={accent}
              isDark={isDark}
            />
            {/* Heavy-duty RPD / Roots metallic casing */}
            <rect
              x="-17"
              y="-14"
              width="34"
              height="28"
              rx="7"
              fill={`url(#${gradId})`}
              stroke={accent}
              strokeWidth="1.6"
            />
            {/* Twin figure-8 viewing window cutout */}
            <path
              d="M -13.5 0 A 7.2 7.2 0 1 1 -0.5 -4.4 A 7.2 7.2 0 1 1 13.5 0 A 7.2 7.2 0 1 1 0.5 4.4 A 7.2 7.2 0 1 1 -13.5 0 Z"
              fill={isDark ? '#0B1120' : '#FFFFFF'}
              stroke={accent}
              strokeWidth="1"
              opacity="0.9"
            />
            {/* Left Figure-8 Impeller Lobe (rotates clockwise when flowing) */}
            <g transform="translate(-6.2, 0)">
              <g className={hasFlow ? 'rotary-lobe-cw' : 'rotary-lobe-stopped'}>
                <path
                  d="M 0 -5.6 C 2.4 -5.6, 2.5 -1.4, 0.9 0 C 2.5 1.4, 2.4 5.6, 0 5.6 C -2.4 5.6, -2.5 1.4, -0.9 0 C -2.5 -1.4, -2.4 -5.6, 0 -5.6 Z"
                  fill={lobeFill}
                  stroke={lobeStroke}
                  strokeWidth="1.15"
                />
                <circle cx="0" cy="0" r="1.5" fill={palette.ink} />
              </g>
            </g>
            {/* Right Meshing Figure-8 Impeller Lobe (counter-rotates 90° out of phase) */}
            <g transform="translate(6.2, 0)">
              <g className={hasFlow ? 'rotary-lobe-ccw' : 'rotary-lobe-stopped'}>
                <path
                  d="M -5.6 0 C -5.6 -2.4, -1.4 -2.5, 0 -0.9 C 1.4 -2.5, 5.6 -2.4, 5.6 0 C 5.6 2.4, 1.4 2.5, 0 0.9 C -1.4 2.5, -5.6 2.4, -5.6 0 Z"
                  fill={lobeFill}
                  stroke={lobeStroke}
                  strokeWidth="1.15"
                />
                <circle cx="0" cy="0" r="1.5" fill={palette.ink} />
              </g>
            </g>
          </g>

          {/* Top-Mounted Digital Index Head — dynamically sized so R badge & flow readout never collide */}
          <rect
            x={pillX}
            y="-40"
            width={pillW}
            height="20"
            rx="4"
            fill="#0F172A"
            stroke={isDark ? '#0E7490' : '#334155'}
            strokeWidth="0.9"
          />
          {/* Left R emblem badge box (width=16, x=pillX+4) */}
          <rect
            x={pillX + 4}
            y="-37.5"
            width="16"
            height="15"
            rx="2.5"
            fill={isDark ? '#164E63' : '#ECFEFF'}
          />
          <text
            x={pillX + 12}
            y="-27"
            textAnchor="middle"
            fontFamily="Inter"
            fontSize="9"
            fontWeight="800"
            fill={isDark ? '#67E8F9' : '#0E7490'}
          >
            R
          </text>
          {/* Flow text strictly to the right of R badge (x=pillX+26, textAnchor="start") */}
          <text
            x={pillX + 26}
            y="-27"
            textAnchor="start"
            fontFamily="JetBrains Mono"
            fontSize="9"
            fontWeight="600"
            fill={hasFlow ? '#34D399' : '#94A3B8'}
          >
            {flowText}
          </text>

          {/* Label */}
          <text
            x="0"
            y="28"
            textAnchor="middle"
            fontFamily="Inter"
            fontSize="9.5"
            fontWeight="600"
            fill={palette.ink}
          >
            {node.label || `${sizeText} ${ratingText} Rotary`}
          </text>
          {renderSelectionOverlay(56, 62, -6)}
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

          {/* Label — positioned above vent cap so it stays clear of the host pipeline */}
          <text
            x="0"
            y={isOpen ? '-72' : '-32'}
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

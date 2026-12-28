import React, { useState } from 'react';
import {
  resolveEdgePolyline,
  pointsToSvgPath,
  getWireSegmentHandles,
  pointAtNormalizedT,
} from '../../simulator/portUtils';

/**
 * Dedicated Miro-Style Orthogonal Wire & Flexible 10D Sensing Line Renderer.
 * Features:
 * - Supports standard port-to-port pipes AND pipe-tap / T-branch sensing lines
 * - 16px transparent hit target for effortless selection & hover glow
 * - Draggable segment midpoint handles & draggable pipe-tap anchor dot
 * - Clean, non-clipping dynamically sized label pill draggable along the wire
 * - Live amber dashed pulse in Simulation Mode & crimson trip pulse when SSV trips
 */
export default function PidWireSvg({
  edge,
  nodeMap,
  edgeMap,
  edgeFlow,
  renderMode = 'interactive',
  simMode = 'edit',
  ssvTripped = false,
  selected = false,
  bomHighlighted = false,
  isDark = false,
  onSelect,
  onSegmentPointerDown,
  onTapPointerDown,
  onLabelPointerDown,
  onDoubleClickWire,
}) {
  const [hovered, setHovered] = useState(false);

  const resolved = resolveEdgePolyline(edge, nodeMap, edgeMap);
  if (!resolved || !resolved.points || resolved.points.length < 2) return null;

  const { srcPort, dstPort, points } = resolved;
  const isSensing = edge.wireType === 'sensing' || edge.kind === 'sensing';
  const d = pointsToSvgPath(points);

  // Pure Monochrome Engineering CAD Print Mode (renderMode = "cad-print")
  if (renderMode === 'cad-print') {
    if (!isSensing) {
      return (
        <g data-render-mode="cad-print" data-cad-wire={edge.id}>
          <path
            d={d}
            fill="none"
            stroke="#000000"
            strokeWidth={edge.kind === 'instrument' ? '1.1' : '1.25'}
            strokeLinejoin="miter"
            strokeLinecap="square"
          />
          {edge.sourceTap?.edgeId && (
            <circle
              cx={points[0].x.toFixed(1)}
              cy={points[0].y.toFixed(1)}
              r="1.8"
              fill="#000000"
            />
          )}
        </g>
      );
    }

    const riserValves = [];
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      const isVert = Math.abs(b.x - a.x) < 1.5 && Math.abs(b.y - a.y) >= 16;
      if (isVert && (i === 0 || i === points.length - 2)) {
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        riserValves.push({ key: `${edge.id}-sv-${i}`, x: mx, y: my });
      }
    }

    const cadLabelText = edge.label || '';
    const showCadLabel = edge.showLabel !== false && cadLabelText.trim().length > 0;
    const cadLabelPt = showCadLabel
      ? pointAtNormalizedT(points, edge.labelT ?? 0.5)
      : null;

    return (
      <g data-render-mode="cad-print" data-cad-wire={edge.id}>
        <path
          d={d}
          fill="none"
          stroke="#000000"
          strokeWidth="0.9"
          strokeLinejoin="miter"
          strokeLinecap="square"
        />
        {edge.sourceTap?.edgeId && (
          <circle
            cx={points[0].x.toFixed(1)}
            cy={points[0].y.toFixed(1)}
            r="1.8"
            fill="#000000"
          />
        )}
        {riserValves.map((v) => (
          <g key={v.key} className="cad-sensing-valve">
            <polygon
              points={`${(v.x - 3.2).toFixed(1)},${(v.y - 3.6).toFixed(1)} ${(v.x + 3.2).toFixed(1)},${(v.y - 3.6).toFixed(1)} ${v.x.toFixed(1)},${v.y.toFixed(1)}`}
              fill="#FFFFFF"
              stroke="#000000"
              strokeWidth="0.85"
            />
            <polygon
              points={`${(v.x - 3.2).toFixed(1)},${(v.y + 3.6).toFixed(1)} ${(v.x + 3.2).toFixed(1)},${(v.y + 3.6).toFixed(1)} ${v.x.toFixed(1)},${v.y.toFixed(1)}`}
              fill="#FFFFFF"
              stroke="#000000"
              strokeWidth="0.85"
            />
          </g>
        ))}
        {showCadLabel && cadLabelPt && (
          <text
            x={cadLabelPt.x.toFixed(1)}
            y={(cadLabelPt.y - 4).toFixed(1)}
            textAnchor="middle"
            fontFamily="Arial, Helvetica, sans-serif"
            fontSize="8"
            fontWeight="500"
            fill="#000000"
          >
            {cadLabelText}
          </text>
        )}
      </g>
    );
  }

  const isEditMode = simMode === 'edit';
  const isRunning = simMode === 'running';
  const ef = edgeFlow || { active: false, color: '#94A3B8' };

  const pipeSize = Number(edge.pipeSizeInch || edge.nominalSize) || 4;
  const baseW = isSensing
    ? 2
    : edge.kind === 'instrument'
    ? 2.5
    : pipeSize >= 6
    ? 9
    : pipeSize >= 4
    ? 7.5
    : 5.5;
  const flowW = isSensing ? 2 : pipeSize >= 6 ? 4.5 : pipeSize >= 4 ? 3.5 : 2.5;

  const baseColor = isDark ? '#334155' : '#CBD5E1';
  const sensingNormalColor = isDark ? '#F59E0B' : '#D97706';
  const sensingTripColor = isDark ? '#EF4444' : '#DC2626';

  const editStrokeColor = isSensing
    ? sensingNormalColor
    : edge.zone === 'inlet'
    ? isDark
      ? '#60A5FA'
      : '#3B82F6'
    : '#64748B';

  const isTripSignal = isSensing && !isEditMode && ssvTripped;
  const activeColor = isSensing
    ? isTripSignal
      ? sensingTripColor
      : sensingNormalColor
    : isEditMode
    ? editStrokeColor
    : ef.color;

  const handles = selected ? getWireSegmentHandles(points) : [];

  // Label Pill Geometry (dynamically sized to prevent text clipping!)
  const labelText = edge.label || '';
  const shouldShowLabel = isSensing && edge.showLabel !== false && labelText.trim().length > 0;
  const labelPt = shouldShowLabel
    ? pointAtNormalizedT(points, edge.labelT ?? 0.5)
    : null;
  const pillW = shouldShowLabel
    ? Math.max(88, Math.ceil(labelText.length * 6.8 + 22))
    : 0;
  const pillH = 22;

  return (
    <g
      className="pid-node-interactive"
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onPointerDown={(e) => {
        e.stopPropagation();
        onSelect?.(edge.id);
      }}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onDoubleClickWire?.(e, edge, points);
      }}
    >
      {/* Generous 16px transparent hit target */}
      <path
        d={d}
        fill="none"
        stroke="transparent"
        strokeWidth="16"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Selection / Hover / BOM Highlight Glow */}
      {(selected || hovered || bomHighlighted) && (
        <path
          d={d}
          fill="none"
          stroke={
            bomHighlighted
              ? '#2563EB'
              : selected
              ? '#2563EB'
              : isSensing
              ? '#F59E0B'
              : '#60A5FA'
          }
          strokeWidth={baseW + (selected || bomHighlighted ? 8 : 5)}
          strokeOpacity={selected || bomHighlighted ? '0.3' : '0.2'}
          strokeLinecap="round"
          strokeLinejoin="round"
          pointerEvents="none"
        />
      )}

      {/* Pipe Body Casing (main process pipes only) */}
      {!isSensing && edge.kind !== 'instrument' && (
        <path
          d={d}
          fill="none"
          stroke={selected ? '#93C5FD' : baseColor}
          strokeWidth={baseW}
          strokeLinecap="round"
          strokeLinejoin="round"
          pointerEvents="none"
        />
      )}

      {/* Main Technical / Flow / Sensing Impulse Stroke */}
      <path
        d={d}
        fill="none"
        stroke={selected && isEditMode ? '#2563EB' : activeColor}
        strokeWidth={isSensing ? (isTripSignal ? 2.5 : 2) : edge.kind === 'instrument' ? 2 : flowW}
        strokeDasharray={isSensing ? '5 4' : undefined}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={
          isSensing
            ? isTripSignal
              ? 'sensing-trip-pulse'
              : isRunning
              ? 'sensing-flow-active'
              : ''
            : !isEditMode && edge.kind !== 'instrument'
            ? ef.active && isRunning
              ? 'pipe-flow-active'
              : 'pipe-flow-paused'
            : ''
        }
        pointerEvents="none"
      />

      {/* Tap Junction Dot on Host Pipe / Sensing T-Branch (Draggable along Host Pipe) */}
      {edge.sourceTap?.edgeId && (
        <g
          transform={`translate(${srcPort.x.toFixed(1)}, ${srcPort.y.toFixed(1)})`}
          className={selected ? 'pid-cursor-grab' : 'pid-cursor-pointer'}
          style={{ pointerEvents: 'all' }}
          onPointerDown={(e) => {
            e.stopPropagation();
            onSelect?.(edge.id);
            onTapPointerDown?.(e, edge);
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <title>Drag along host pipe to slide tap point</title>
          <circle cx="0" cy="0" r="10" fill="transparent" />
          <circle
            cx="0"
            cy="0"
            r={selected ? 5.5 : isSensing ? 3.5 : 4}
            fill={
              isSensing
                ? isTripSignal
                  ? sensingTripColor
                  : selected
                  ? '#2563EB'
                  : sensingNormalColor
                : selected
                ? '#2563EB'
                : activeColor
            }
            stroke="#FFFFFF"
            strokeWidth="1.5"
          />
        </g>
      )}

      {/* Clean, Non-Clipping Draggable Sensing Label Pill */}
      {shouldShowLabel && labelPt && (
        <g
          transform={`translate(${labelPt.x.toFixed(1)}, ${labelPt.y.toFixed(1)})`}
          className="pid-cursor-grab"
          style={{ pointerEvents: 'all' }}
          onPointerDown={(e) => {
            e.stopPropagation();
            onSelect?.(edge.id);
            onLabelPointerDown?.(e, edge, points);
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <title>Drag label along sensing line (Edit text in Inspector)</title>
          <rect
            x={-pillW / 2}
            y={-pillH / 2}
            width={pillW}
            height={pillH}
            rx="6"
            fill={
              isTripSignal
                ? isDark
                  ? '#450A0A'
                  : '#FEF2F2'
                : isDark
                ? '#451A03'
                : '#FFFBEB'
            }
            stroke={
              selected
                ? '#2563EB'
                : isTripSignal
                ? sensingTripColor
                : sensingNormalColor
            }
            strokeWidth={selected ? '1.5' : '1'}
          />
          <text
            x="0"
            y="3.5"
            textAnchor="middle"
            fontFamily="JetBrains Mono, monospace"
            fontSize="10"
            fontWeight="600"
            fill={
              isTripSignal
                ? isDark
                  ? '#FCA5A5'
                  : '#991B1B'
                : isDark
                ? '#FCD34D'
                : '#92400E'
            }
            pointerEvents="none"
          >
            {labelText}
          </text>
        </g>
      )}

      {/* Miro-Style Draggable Segment Midpoint Handles */}
      {selected &&
        handles.map((h) => (
          <g
            key={`${edge.id}-h-${h.segIndex}`}
            transform={`translate(${h.x}, ${h.y})`}
            className={h.orientation === 'h' ? 'pid-cursor-ns' : 'pid-cursor-ew'}
            style={{ pointerEvents: 'all' }}
            onPointerDown={(e) => {
              e.stopPropagation();
              onSegmentPointerDown?.(e, edge, h, points);
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <title>Drag to shift segment (Double-click wire to add bend)</title>
            <circle cx="0" cy="0" r="12" fill="transparent" />
            {h.orientation === 'h' ? (
              <rect
                x="-9"
                y="-4.5"
                width="18"
                height="9"
                rx="4.5"
                fill="#FFFFFF"
                stroke="#2563EB"
                strokeWidth="2"
              />
            ) : (
              <rect
                x="-4.5"
                y="-9"
                width="9"
                height="18"
                rx="4.5"
                fill="#FFFFFF"
                stroke="#2563EB"
                strokeWidth="2"
              />
            )}
          </g>
        ))}

      {/* Endpoint anchors when selected */}
      {selected && (
        <g pointerEvents="none">
          {!edge.sourceTap?.edgeId && (
            <circle
              cx={points[0].x}
              cy={points[0].y}
              r="4.5"
              fill="#2563EB"
              stroke="#FFFFFF"
              strokeWidth="1.5"
            />
          )}
          <circle
            cx={points[points.length - 1].x}
            cy={points[points.length - 1].y}
            r="4.5"
            fill="#2563EB"
            stroke="#FFFFFF"
            strokeWidth="1.5"
          />
        </g>
      )}
    </g>
  );
}

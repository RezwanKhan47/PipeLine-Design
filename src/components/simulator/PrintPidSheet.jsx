import React, { forwardRef, useMemo } from 'react';
import PidNodeSvg from './PidNodeSvg';
import PidWireSvg from './PidWireSvg';
import {
  resolveReportMetadata,
  formatPressurePair,
  formatCapacityRange,
  deriveInletOutletConnection,
  buildOfficialBomColumns,
  computeCadViewportLayout,
} from '../../simulator/pdfSheetExporter';

/**
 * Official Utility-Grade 4-Zone BGDCL P&ID Engineering Drawing Sheet (`1169 × 827` ratio).
 *
 * Uses `PidNodeSvg` and `PidWireSvg` directly in `renderMode="cad-print"` so lines,
 * valves, flanges, and text render as razor-sharp black-and-white vector SVG graphics
 * with zero editor artifacts (no dot-grid, no ports, no handles, no telemetry badges).
 */
const PrintPidSheet = forwardRef(function PrintPidSheet(
  {
    projectTitle = 'Natural Gas CMS',
    nodes = [],
    edges = [],
    inputs = {},
    calcResults = {},
    metadata = {},
    className = '',
    style,
  },
  ref
) {
  const meta = useMemo(
    () => resolveReportMetadata(projectTitle, metadata),
    [projectTitle, metadata]
  );

  const sensingLineFactor = calcResults?.regulatorSizing?.sensingLineFactor || 10;
  const sensingLineInches = calcResults?.regulatorSizing?.sensingLineInches || 60;
  const inletPsig = Number(inputs?.sourcePressure) || 60;
  const outletPsig = Number(inputs?.reqPressure) || 15;

  const cadLayout = useMemo(
    () => computeCadViewportLayout(nodes, edges),
    [nodes, edges]
  );

  const bomCols = useMemo(
    () => buildOfficialBomColumns(nodes, edges, sensingLineFactor, sensingLineInches),
    [nodes, edges, sensingLineFactor, sensingLineInches]
  );

  const connectionSpec = useMemo(
    () => deriveInletOutletConnection(nodes, calcResults),
    [nodes, calcResults]
  );

  const pressureSpec = formatPressurePair(inletPsig, outletPsig, meta.pressureUnit);
  const capacitySpec = formatCapacityRange(calcResults?.totalLoad, meta.capacityUnit);

  const pipeEdges = useMemo(
    () => edges.filter((e) => e.wireType !== 'sensing' && e.kind !== 'sensing'),
    [edges]
  );
  const sensingEdges = useMemo(
    () => edges.filter((e) => e.wireType === 'sensing' || e.kind === 'sensing'),
    [edges]
  );

  const bomRowCount = Math.max(bomCols.left.length, bomCols.right.length);

  return (
    <div
      ref={ref}
      className={`bgdcl-pid-sheet ${className}`.trim()}
      style={style}
      data-sheet-format="bgdcl-1169x827"
    >
      {/* TOP BAND (73% height): Zone 1 (78% CAD P&ID Viewport) + Zone 2 (22% Design Parameters) */}
      <div className="bgdcl-top-zone">
        {/* ZONE 1: Main Monochrome Vector P&ID Viewport */}
        <div className="bgdcl-viewport">
          {nodes.length === 0 ? (
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 900 580"
              width="100%"
              height="100%"
              preserveAspectRatio="xMidYMid meet"
              data-render-mode="cad-print"
            >
              <rect x="0" y="0" width="900" height="580" fill="#FFFFFF" />
              <text
                x="450"
                y="290"
                textAnchor="middle"
                fontFamily="Arial, Helvetica, sans-serif"
                fontSize="14"
                fill="#000000"
              >
                NO P&amp;ID COMPONENTS PLACED ON CANVAS
              </text>
            </svg>
          ) : (
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox={cadLayout.viewBox}
              width="100%"
              height="100%"
              preserveAspectRatio="xMidYMid meet"
              data-render-mode="cad-print"
              style={{ display: 'block', width: '100%', height: '100%', background: '#FFFFFF' }}
            >
              <g id="cad-print-pipes">
                {pipeEdges.map((edge) => (
                  <PidWireSvg
                    key={edge.id}
                    edge={edge}
                    nodeMap={cadLayout.nodeMap}
                    edgeMap={cadLayout.edgeMap}
                    renderMode="cad-print"
                  />
                ))}
              </g>
              <g id="cad-print-sensing">
                {sensingEdges.map((edge) => (
                  <PidWireSvg
                    key={edge.id}
                    edge={edge}
                    nodeMap={cadLayout.nodeMap}
                    edgeMap={cadLayout.edgeMap}
                    renderMode="cad-print"
                  />
                ))}
              </g>
              <g id="cad-print-nodes">
                {nodes.map((node) => (
                  <PidNodeSvg
                    key={node.id}
                    node={node}
                    renderMode="cad-print"
                    cadContext={{
                      inletPressurePsig: inletPsig,
                      outletPressurePsig: outletPsig,
                      isPairedSsv: cadLayout.pairedSsvIds.has(node.id),
                      pairedSsv: cadLayout.regPairedMap.get(node.id) || null,
                      connectedPorts:
                        cadLayout.connectedPortsMap.get(node.id) || new Set(),
                    }}
                  />
                ))}
              </g>
            </svg>
          )}
        </div>

        {/* ZONE 2: Right Sidebar — Design Parameters & Engineering Sign-Off Block */}
        <div className="bgdcl-params">
          <div className="bgdcl-param-cell">
            <div className="bgdcl-param-header">DESIGN PARAMETERS FOR</div>
            <div className="bgdcl-param-header">
              {meta.stationOrCustomerName.toUpperCase()}
            </div>
          </div>

          <div className="bgdcl-param-cell">
            <div className="bgdcl-param-label">INLET/OUTLET CONNECTION:</div>
            <div>{connectionSpec}</div>
          </div>

          <div className="bgdcl-param-cell">
            <div className="bgdcl-param-label">INLET/OUTLET PRESSURE:</div>
            <div>{pressureSpec}</div>
          </div>

          <div className="bgdcl-param-cell">
            <div className="bgdcl-param-label">CAPACITY RANGE:</div>
            <div>{capacitySpec}</div>
          </div>

          <div className="bgdcl-param-split">
            <div>
              <strong>INSULATING JOINT</strong>
              <br />
              MONOBLOCK TYPE
              <br />
              AT INLET &amp; OUTLET
            </div>
            <div>
              <strong>FILTER 5</strong>
              <br />
              MICRON MESH
              <br />
              OR SMALLER
            </div>
          </div>

          <div className="bgdcl-param-cell">
            SHUT OFF / REGULATING VALVE, 100% CAPACITY
          </div>

          <div className="bgdcl-param-cell">
            RELIEF VALVE
            <br />
            5% STREAM CAPACITY
          </div>

          <div className="bgdcl-param-cell">
            FLOW METER TURBINE TYPE WITH BUILT-IN STRAIGHTENING VANE, 100% STREAM CAPACITY
          </div>

          <div className="bgdcl-sign-box">
            <div className="bgdcl-sign-label">DESIGNED BY:</div>
            <div className="bgdcl-sign-body">{meta.designedBy}</div>
          </div>

          <div className="bgdcl-sign-box">
            <div className="bgdcl-sign-label">CHECKED BY:</div>
            <div className="bgdcl-sign-body">{meta.checkedBy}</div>
          </div>

          <div className="bgdcl-sign-box">
            <div className="bgdcl-sign-label">APPROVED BY:</div>
            <div className="bgdcl-sign-body">{meta.approvedBy}</div>
          </div>
        </div>
      </div>

      {/* BOTTOM BAND (27% height): Zone 3 (69% 2-Column BOM) + Zone 4 (31% BGDCL Title Block) */}
      <div className="bgdcl-bottom-zone">
        {/* ZONE 3: Strictly Canvas-Driven 2-Column Bill of Materials */}
        <div className="bgdcl-bom-zone">
          <div className="bgdcl-bom-title">Bill Of Materials (Major Components)</div>
          <div className="bgdcl-bom-wrap">
            <table className="bgdcl-bom-table">
              <thead>
                <tr>
                  <th className="col-no">ITEM NO</th>
                  <th className="col-desc">ITEM DESCRIPTION</th>
                  <th className="col-no">ITEM NO</th>
                  <th className="col-desc">ITEM DESCRIPTION</th>
                </tr>
              </thead>
              <tbody>
                {bomRowCount === 0 ? (
                  <tr>
                    <td colSpan={4} className="bom-empty">
                      No physical components placed on canvas. Add equipment in the P&amp;ID Simulator to populate the Bill of Materials.
                    </td>
                  </tr>
                ) : (
                  Array.from({ length: bomRowCount }).map((_, idx) => {
                    const L = bomCols.left[idx];
                    const R = bomCols.right[idx];
                    return (
                      <tr key={`bom-row-${idx}`}>
                        <td className="bom-no">{L ? L.itemNo : ''}</td>
                        <td className="bom-desc">
                          {L
                            ? L.lines.map((line, li) => <div key={li}>{line}</div>)
                            : null}
                        </td>
                        <td className="bom-no">{R ? R.itemNo : ''}</td>
                        <td className="bom-desc">
                          {R
                            ? R.lines.map((line, li) => <div key={li}>{line}</div>)
                            : null}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* ZONE 4: Official BGDCL Title Block */}
        <div className="bgdcl-title-zone">
          <div className="bgdcl-company-bar">
            {meta.showCompanyLogo && (
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
                style={{ flexShrink: 0 }}
              >
                <circle cx="12" cy="12" r="10.5" stroke="#000000" strokeWidth="1.4" />
                <path
                  d="M12 4.5C14.8 8.2 16.5 10.6 16.5 13.4C16.5 16.2 14.5 18.2 12 18.2C9.5 18.2 7.5 16.2 7.5 13.4C7.5 10.6 9.2 8.2 12 4.5Z"
                  stroke="#000000"
                  strokeWidth="1.3"
                  fill="#FFFFFF"
                />
                <path
                  d="M12 9.5C13.3 11.4 14 12.6 14 14C14 15.3 13.1 16.2 12 16.2C10.9 16.2 10 15.3 10 14C10 12.6 10.7 11.4 12 9.5Z"
                  fill="#000000"
                />
              </svg>
            )}
            <div className="bgdcl-company-name">
              Bakhrabad Gas Distribution Co. Ltd.
            </div>
          </div>

          <div className="bgdcl-subtitle-bar">
            {`P&ID OF ${meta.stationTypeTitle.toUpperCase()}`}
          </div>

          <div className="bgdcl-meta-grid">
            <div className="bgdcl-meta-cell">{meta.revDate}</div>
            <div className="bgdcl-meta-cell">{meta.area}</div>
            <div className="bgdcl-meta-cell">{meta.scale}</div>
            <div className="bgdcl-meta-cell">REV. DATE</div>
            <div className="bgdcl-meta-cell">AREA</div>
            <div className="bgdcl-meta-cell">SCALE</div>
          </div>

          <div className="bgdcl-tb-rows">
            <div className="bgdcl-tb-row">
              <div className="bgdcl-tb-key">Customer:</div>
              <div className="bgdcl-tb-val">{meta.customerDisplay}</div>
            </div>
            <div className="bgdcl-tb-row">
              <div className="bgdcl-tb-key">DESIGNED BY:</div>
              <div className="bgdcl-tb-val">{meta.designedBy}</div>
            </div>
            <div className="bgdcl-tb-row">
              <div className="bgdcl-tb-key">CHECKED BY:</div>
              <div className="bgdcl-tb-val">{meta.checkedBy}</div>
            </div>
            <div className="bgdcl-tb-row">
              <div className="bgdcl-tb-key">APPROVED BY:</div>
              <div className="bgdcl-tb-val">{meta.approvedBy}</div>
            </div>
            <div className="bgdcl-tb-row">
              <div className="bgdcl-tb-key">DRAWING NO:</div>
              <div className="bgdcl-tb-val">{meta.drawingNo}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});

export default PrintPidSheet;

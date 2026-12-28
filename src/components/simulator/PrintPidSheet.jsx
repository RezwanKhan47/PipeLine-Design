import React, { forwardRef, useMemo } from 'react';
import PidNodeSvg from './PidNodeSvg';
import PidWireSvg from './PidWireSvg';
import { formatOfficialQty } from '../../engine/canvasBomAggregator';
import {
  resolveReportMetadata,
  formatPressurePair,
  formatCapacityRange,
  deriveInletOutletConnection,
  buildOfficialBomColumns,
  computeCadViewportLayout,
} from '../../simulator/pdfSheetExporter';

const CATEGORY_DISPLAY_NAMES = {
  ij: 'Insulating Joint',
  bv: 'Ball Valve',
  check_valve: 'Check Valve',
  globe_valve: 'Globe Valve',
  butterfly_valve: 'Butterfly Valve',
  flange: 'RF Flange',
  fs: 'Filter Separator',
  dgf: 'Dry Gas Filter',
  reducer: 'Reducer / Expander',
  expander: 'Reducer / Expander',
  ssv: 'Slam-Shut Valve',
  reg: 'Pilot Regulator',
  reg_ssv: 'Regulator with SSV',
  rv: 'Relief Valve',
  tm: 'Turbine Meter',
  meter: 'Turbine Meter',
  diaphragm_meter: 'Diaphragm Meter',
  rotary_meter: 'Rotary Meter',
  pg: 'Pressure Gauge',
  purging_point: 'Purging Point',
  offtake_point: 'Offtake Point',
  sensing_line: 'Sensing Line',
  olet: 'OLET',
  nipple: 'Nipple',
  elbow: '90° Elbow',
  tee: 'Tee Fitting',
  line_pipe: 'Line Pipe',
  custom_line_pipe: 'Line Pipe',
  custom_fittings: 'Fittings',
  custom_valves: 'Valves',
  custom_accessories: 'Accessories',
  custom_item: 'Custom',
};

function formatQtyUpper(item) {
  return formatOfficialQty(item.qty, item.customUnit);
}

function formatQtyValue(qty, customUnit) {
  return formatOfficialQty(qty, customUnit);
}

/**
 * Official Utility-Grade 4-Zone BGDCL P&ID Engineering Drawing Sheet (`1169 × 827` ratio)
 * + Optional Page 2+ Complete Bill of Materials Annexure.
 *
 * - Page 1 renders `Bill Of Materials (Major Components)` strictly filtered by `selectedBomKeys`,
 *   omitting empty categories, dynamically re-numbering sequentially (`01, 02...`), and balancing
 *   visual line heights evenly across independent left & right columns with adaptive typography.
 * - Page 2+ renders the complete schedule of ALL canvas components with `Major (Page 1)` /
 *   `Accessory` sheet tags and summary totals.
 */
const PrintPidSheet = forwardRef(function PrintPidSheet(
  {
    projectTitle = 'Natural Gas CMS',
    nodes = [],
    edges = [],
    inputs = {},
    calcResults = {},
    metadata = {},
    selectedBomKeys = null,
    includeFullBomPage = true,
    bomExtraQtyByKey = {},
    customBomItems = [],
    showSpareTag = true,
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

  const bomData = useMemo(
    () =>
      buildOfficialBomColumns(
        nodes,
        edges,
        sensingLineFactor,
        sensingLineInches,
        selectedBomKeys,
        bomExtraQtyByKey,
        { showSpareTag },
        customBomItems
      ),
    [
      nodes,
      edges,
      sensingLineFactor,
      sensingLineInches,
      selectedBomKeys,
      bomExtraQtyByKey,
      showSpareTag,
      customBomItems,
    ]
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

  const { fontProfile } = bomData;
  const hasOmittedItems =
    bomData.totalCount > 0 && bomData.selectedCount < bomData.totalCount;
  const showAnnexPage = Boolean(includeFullBomPage) && bomData.allItems.length > 0;

  const cellStyle = {
    fontSize: `${fontProfile.fontSizePx}px`,
    lineHeight: fontProfile.lineHeight,
    padding: `${fontProfile.cellPadY}px 4px`,
  };

  const renderBomColumn = (groups, colId) => (
    <div className="bgdcl-bom-col" key={colId}>
      {/* Unbroken full-height structural divider line between ITEM NO and ITEM DESCRIPTION */}
      <div className="bgdcl-bom-vline" aria-hidden="true" />
      <div className="bgdcl-bom-head-row">
        <div className="bgdcl-bom-head-no">ITEM NO</div>
        <div className="bgdcl-bom-head-desc">ITEM DESCRIPTION</div>
      </div>
      <div className="bgdcl-bom-rows">
        {groups.map((grp) => (
          <div className="bgdcl-bom-row" key={`${colId}-${grp.itemNo}`}>
            <div className="bgdcl-bom-no" style={cellStyle}>
              {grp.itemNo}
            </div>
            <div className="bgdcl-bom-desc" style={cellStyle}>
              {grp.lines.map((line, li) => (
                <div key={li}>{line}</div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div ref={ref} className={`bgdcl-print-bundle ${className}`.trim()} style={style}>
      {/* ===================================================================== */}
      {/* PAGE 1: OFFICIAL 4-ZONE BGDCL P&ID ENGINEERING SHEET                  */}
      {/* ===================================================================== */}
      <div className="bgdcl-pid-sheet" data-sheet-format="bgdcl-1169x827" data-page="1">
        {/* TOP BAND: Zone 1 (78% CAD P&ID Viewport) + Zone 2 (22% Design Parameters) */}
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
                style={{
                  display: 'block',
                  width: '100%',
                  height: '100%',
                  background: '#FFFFFF',
                }}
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
              {calcResults?.regulatorSizing?.selectedRegulator && (
                <div style={{ fontSize: '7.5px', fontWeight: 400, marginTop: '2px' }}>
                  {calcResults.regulatorSizing.selectedSizeInch ??
                    calcResults.regulatorSizing.selectedRegulator.nominalSize}
                  &quot; {calcResults.regulatorSizing.brandName ||
                    calcResults.regulatorSizing.selectedRegulator.brandName}{' '}
                  · Max Cg{' '}
                  {Number(
                    calcResults.regulatorSizing.maxCg ??
                      calcResults.regulatorSizing.selectedRegulator.ratedCg
                  ).toLocaleString()}{' '}
                  ·{' '}
                  {Number(
                    calcResults.regulatorSizing.regulatorLoadPct ??
                      calcResults.regulatorSizing.selectedRegulator.utilizationPct
                  ).toFixed(1)}
                  % Load · C1=
                  {calcResults.regulatorSizing.effectiveC1 ??
                    calcResults.regulatorSizing.c1}
                </div>
              )}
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

        {/* BOTTOM BAND: Zone 3 (69% Balanced Major BOM) + Zone 4 (31% BGDCL Title Block) */}
        <div className="bgdcl-bottom-zone">
          {/* ZONE 3: Fixed Full-Height 2-Column Major BOM Frame (unbroken borders even at 0 items) */}
          <div className="bgdcl-bom-zone">
            <div className="bgdcl-bom-title">Bill Of Materials (Major Components)</div>

            <div className="bgdcl-bom-cols">
              {renderBomColumn(bomData.left, 'left')}
              {renderBomColumn(bomData.right, 'right')}
            </div>

            {hasOmittedItems && (
              <div className="bgdcl-bom-footnote">
                Note: Showing {bomData.selectedCount} selected major components out of{' '}
                {bomData.totalCount} total items.
                {showAnnexPage ? ' See Page 2 for Complete BOM Schedule.' : ''}
                {bomData.adjustedSelectedCount > 0
                  ? ' Quantities include extra safety/spare units.'
                  : ''}
              </div>
            )}
            {!hasOmittedItems && bomData.adjustedSelectedCount > 0 && (
              <div className="bgdcl-bom-footnote">
                Note: Quantities include extra safety/spare units
                {showAnnexPage ? ' — see Page 2 for Design / Extra / Order breakdown.' : '.'}
              </div>
            )}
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

      {/* ===================================================================== */}
      {/* PAGE 2+: COMPLETE BILL OF MATERIALS (FULL SCHEDULE ANNEXURE)          */}
      {/* ===================================================================== */}
      {showAnnexPage && (
        <div className="bgdcl-annex-sheet" data-page="2">
          <div className="bgdcl-annex-header">
            <div className="bgdcl-annex-brand">
              <div className="bgdcl-annex-company">
                BAKHRABAD GAS DISTRIBUTION CO. LTD.
              </div>
              <div className="bgdcl-annex-title">
                COMPLETE BILL OF MATERIALS (FULL SCHEDULE)
              </div>
            </div>
            <div className="bgdcl-annex-meta">
              <div className="k">CUSTOMER:</div>
              <div>{meta.customerDisplay}</div>
              <div className="k">DRAWING NO:</div>
              <div>{meta.drawingNo}</div>
              <div className="k">SHEET:</div>
              <div>Page 2 of 2 (Full BOM Schedule)</div>
            </div>
          </div>

          <div className="bgdcl-annex-body">
            <table className="bgdcl-full-bom-table">
              <thead>
                <tr>
                  <th className="c-center" style={{ width: '6%' }}>
                    ITEM NO
                  </th>
                  <th style={{ width: '13%' }}>CATEGORY</th>
                  <th style={{ width: '42%' }}>ITEM DESCRIPTION</th>
                  <th className="c-center" style={{ width: '9%' }}>
                    DESIGN QTY
                  </th>
                  <th className="c-center" style={{ width: '7%' }}>
                    EXTRA
                  </th>
                  <th className="c-center" style={{ width: '10%' }}>
                    ORDER QTY
                  </th>
                  <th className="c-center" style={{ width: '13%' }}>
                    SHEET TAG
                  </th>
                </tr>
              </thead>
              <tbody>
                {bomData.allItems.map((item) => {
                  const isMajorSelected = bomData.activeKeySet.has(item.key);
                  const categoryName =
                    CATEGORY_DISPLAY_NAMES[item.groupType] || item.category || 'Component';
                  const designQty = item.canvasQty ?? item.qty;
                  const extraQty = Number(item.extraQty) || 0;
                  return (
                    <tr
                      key={`annex-${item.key}`}
                      className={extraQty > 0 ? 'adjusted-row' : undefined}
                    >
                      <td className="c-center">{item.itemNo}</td>
                      <td>{categoryName}</td>
                      <td>
                        <strong>{item.officialName || item.name}</strong>
                        {!item.isCustom && item.spec ? ` — ${item.spec}` : ''}
                        {!item.isCustom && item.rating ? ` (${item.rating})` : ''}
                        {item.isAuto ? ' [Auto]' : ''}
                        {item.isCustom ? ' [Manual]' : ''}
                      </td>
                      <td className="c-qty" style={{ fontWeight: 400 }}>
                        {formatQtyValue(designQty, item.customUnit)}
                      </td>
                      <td className="c-extra">{extraQty > 0 ? `+${extraQty}` : '—'}</td>
                      <td className="c-qty c-order">{formatQtyUpper(item)}</td>
                      <td className="c-tag">
                        {item.isCustom
                          ? isMajorSelected
                            ? 'Manual · Page 1'
                            : 'Manual'
                          : isMajorSelected
                          ? 'Major (Page 1)'
                          : 'Accessory'}
                      </td>
                    </tr>
                  );
                })}
                <tr className="summary-row">
                  <td colSpan={7}>
                    Total Unique Line Items: {bomData.uniqueCount} &middot; Total Design Qty:{' '}
                    {bomData.totalCanvasQty ?? bomData.totalQty} Nos. &middot; Extra/Spare: +
                    {bomData.totalExtraQty || 0} Nos. &middot; Total Order Qty:{' '}
                    {bomData.totalFinalQty ?? bomData.totalQty} Nos. &middot; Page 1 Major
                    Components: {bomData.selectedCount} Selected
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="bgdcl-annex-footer">
            <div>
              <span className="fk">DESIGNED BY:</span>
              <span>{meta.designedBy || '—'}</span>
            </div>
            <div>
              <span className="fk">CHECKED BY:</span>
              <span>{meta.checkedBy || '—'}</span>
            </div>
            <div>
              <span className="fk">APPROVED BY:</span>
              <span>{meta.approvedBy || '—'}</span>
            </div>
            <div>
              <span className="fk">REV. DATE:</span>
              <span>{meta.revDate}</span>
            </div>
            <div>
              <span className="fk">DRAWING NO:</span>
              <span>{meta.drawingNo}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});

export default PrintPidSheet;

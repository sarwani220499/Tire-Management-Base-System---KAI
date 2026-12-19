import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, FileText } from 'lucide-react';
import type { TmsDataState } from '../types/tms';
import { computeSegmentsWithLiveKm, computeTyreLifetimes } from '../utils/lifetimeEngine';
import { exportToExcel, exportToPdf, type ExportColumn } from '../utils/exportUtils';

interface ReportsViewProps {
  data: TmsDataState;
}

type ReportId =
  | 'unit_population'
  | 'change_vessel'
  | 'remove_install'
  | 'new_consumption'
  | 'tyre_running'
  | 'tyre_stock'
  | 'tyre_scrap'
  | 'tyre_repair'
  | 'lifetime_analysis'
  | 'monthly_performance';

export const ReportsView: React.FC<ReportsViewProps> = ({ data }) => {
  const [selectedReport, setSelectedReport] = useState<ReportId>('remove_install');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const computedSegments = useMemo(
    () => computeSegmentsWithLiveKm(data.segments, data.units, data.sets),
    [data.segments, data.units, data.sets],
  );
  const tyreLifetimes = useMemo(
    () => computeTyreLifetimes(data.tyres, computedSegments),
    [data.tyres, computedSegments],
  );

  const reportConfigs: Record<
    ReportId,
    {
      title: string;
      description: string;
      columns: ExportColumn[];
      rows: Record<string, unknown>[];
    }
  > = useMemo(() => {
    const inDateRange = (d?: string) => {
      if (!d) return true;
      if (dateFrom && d < dateFrom) return false;
      if (dateTo && d > dateTo) return false;
      return true;
    };

    // Monthly Performance aggregation
    const monthMap = new Map<
      string,
      { month: string; newConsumed: number; swaps: number; repairs: number; scraps: number }
    >();
    const bump = (m: string, field: 'newConsumed' | 'swaps' | 'repairs' | 'scraps') => {
      const curr = monthMap.get(m) || {
        month: m,
        newConsumed: 0,
        swaps: 0,
        repairs: 0,
        scraps: 0,
      };
      curr[field] += 1;
      monthMap.set(m, curr);
    };
    data.consumptions.forEach((c) => bump(c.monthKey || c.consumptionDate.slice(0, 7), 'newConsumed'));
    data.transactions.forEach((t) => bump(t.txDate.slice(0, 7), 'swaps'));
    data.repairs.forEach((r) => bump(r.repairDate.slice(0, 7), 'repairs'));
    data.scraps.forEach((s) => bump(s.removeDate.slice(0, 7), 'scraps'));

    return {
      unit_population: {
        title: 'Unit Population Report',
        description: 'Configured vehicle combinations (PM, V1, DL, V2) and tyre position totals.',
        columns: [
          { header: 'Set Code', key: 'setCode' },
          { header: 'PM', key: 'pmNo' },
          { header: 'V1', key: 'v1No' },
          { header: 'DL', key: 'dlNo' },
          { header: 'V2', key: 'v2No' },
          { header: 'Total Positions', key: 'totalPositions' },
          { header: 'Effective Date', key: 'effectiveDate' },
          { header: 'Status', key: 'status' },
        ],
        rows: data.sets.map((s) => ({ ...s })),
      },
      change_vessel: {
        title: 'Change Vessel Report',
        description: 'Historical vessel swap records with PM KM, reason, and PIC.',
        columns: [
          { header: 'Date', key: 'changeDate' },
          { header: 'PM No', key: 'pmNo' },
          { header: 'PM KM', key: 'pmKm' },
          { header: 'Old V1', key: 'oldV1No' },
          { header: 'New V1', key: 'newV1No' },
          { header: 'Old DL', key: 'oldDlNo' },
          { header: 'New DL', key: 'newDlNo' },
          { header: 'Old V2', key: 'oldV2No' },
          { header: 'New V2', key: 'newV2No' },
          { header: 'Reason', key: 'reason' },
          { header: 'PIC', key: 'pic' },
        ],
        rows: data.changeVessels.filter((c) => inDateRange(c.changeDate)).map((c) => ({ ...c })),
      },
      remove_install: {
        title: 'Remove & Install Tyre Report',
        description: 'Full operational ledger preserving Time Progress, Install, and Remove columns.',
        columns: [
          { header: 'Date', key: 'txDate' },
          { header: 'Start', key: 'startTime' },
          { header: 'Finish', key: 'finishTime' },
          { header: 'DUR (JAM)', key: 'durHours' },
          { header: 'Job Remarks', key: 'jobRemarks' },
          { header: 'Unit No (PM)', key: 'unitNo' },
          { header: 'Unit No (Comp)', key: 'unitNoSecondary' },
          { header: 'POS', key: 'posCode' },
          { header: 'HM', key: 'hm' },
          { header: 'KM', key: 'km' },
          { header: 'Install SN', key: 'installSn' },
          { header: 'Install Brand', key: 'installBrand' },
          { header: 'Install Size', key: 'installSize' },
          { header: 'Install OTD', key: 'installOtd' },
          { header: 'Remove SN', key: 'removeSn' },
          { header: 'Remove Brand', key: 'removeBrand' },
          { header: 'Remove OTD', key: 'removeOtd' },
          { header: 'Tyre Reason', key: 'tyreReason' },
          { header: 'Destination', key: 'removeDestination' },
        ],
        rows: data.transactions.filter((t) => inDateRange(t.txDate)).map((t) => ({ ...t })),
      },
      new_consumption: {
        title: 'New Tyre Consumption Report',
        description: 'Automatically recorded new tyre installations by unit, brand, size, and cost.',
        columns: [
          { header: 'Date', key: 'consumptionDate' },
          { header: 'Month', key: 'monthKey' },
          { header: 'SN', key: 'sn' },
          { header: 'Brand', key: 'brand' },
          { header: 'Size', key: 'size' },
          { header: 'Unit', key: 'unitNo' },
          { header: 'Component', key: 'componentNo' },
          { header: 'POS', key: 'posCode' },
          { header: 'Install KM', key: 'kmAtInstall' },
          { header: 'Unit Cost', key: 'unitCost' },
        ],
        rows: data.consumptions.filter((c) => inDateRange(c.consumptionDate)).map((c) => ({ ...c })),
      },
      tyre_running: {
        title: 'Tyre Running Report',
        description: 'Active fleet tyres with live Prime Mover KM and running lifetime.',
        columns: [
          { header: 'SN', key: 'sn' },
          { header: 'PM Unit', key: 'currentUnitNo' },
          { header: 'Vessel / Comp', key: 'currentComponentNo' },
          { header: 'Type', key: 'currentComponentType' },
          { header: 'POS', key: 'currentPosCode' },
          { header: 'Brand', key: 'brand' },
          { header: 'Size', key: 'size' },
          { header: 'Install Date', key: 'lastInstallDate' },
          { header: 'Install KM', key: 'lastInstallKm' },
          { header: 'Tread (mm)', key: 'currentTreadDepth' },
          { header: 'Pressure (PSI)', key: 'pressurePsi' },
        ],
        rows: data.tyres.filter((t) => t.status === 'RUNNING').map((t) => ({ ...t })),
      },
      tyre_stock: {
        title: 'Tyre Stock / Spare Report',
        description: 'Warehouse inventory covering New Stock, Spare, Inspection, Hold, and Reserved tyres.',
        columns: [
          { header: 'SN', key: 'sn' },
          { header: 'Status', key: 'status' },
          { header: 'Brand', key: 'brand' },
          { header: 'Size', key: 'size' },
          { header: 'Pattern', key: 'pattern' },
          { header: 'Tread (mm)', key: 'currentTreadDepth' },
          { header: 'Worn %', key: 'wornPct' },
          { header: 'Accumulated KM', key: 'accumulatedLifetimeKm' },
        ],
        rows: data.tyres
          .filter((t) => ['NEW_STOCK', 'SPARE', 'INSPECTION', 'HOLD', 'RESERVED'].includes(t.status))
          .map((t) => ({ ...t })),
      },
      tyre_scrap: {
        title: 'Tyre Scrap Report',
        description: 'Condemned tyre register with final unit, accumulated lifetime, and damage classification.',
        columns: [
          { header: 'SN', key: 'sn' },
          { header: 'Brand', key: 'brand' },
          { header: 'Size', key: 'size' },
          { header: 'Last Unit', key: 'lastUnit' },
          { header: 'Last Vessel', key: 'lastVessel' },
          { header: 'Last Pos', key: 'lastPosition' },
          { header: 'Remove Date', key: 'removeDate' },
          { header: 'Accumulated KM', key: 'accumulatedLifetimeKm' },
          { header: 'Damage', key: 'damageClassification' },
          { header: 'Reason', key: 'scrapReason' },
          { header: 'Approval', key: 'approvalStatus' },
        ],
        rows: data.scraps.filter((s) => inDateRange(s.removeDate)).map((s) => ({ ...s })),
      },
      tyre_repair: {
        title: 'Tyre Repair Report',
        description: 'Workshop repair tracking with cost, PIC, and approval status.',
        columns: [
          { header: 'SN', key: 'sn' },
          { header: 'Brand', key: 'brand' },
          { header: 'Size', key: 'size' },
          { header: 'Repair Type', key: 'repairType' },
          { header: 'Repair Date', key: 'repairDate' },
          { header: 'Cost ($)', key: 'repairCost' },
          { header: 'PIC', key: 'repairPic' },
          { header: 'Status', key: 'repairStatus' },
          { header: 'Pre-Repair KM', key: 'preRepairLifetimeKm' },
        ],
        rows: data.repairs.filter((r) => inDateRange(r.repairDate)).map((r) => ({ ...r })),
      },
      lifetime_analysis: {
        title: 'Lifetime Analysis Report',
        description: 'Accumulated lifetime per tyre SN combining closed and active PM KM segments.',
        columns: [
          { header: 'SN', key: 'sn' },
          { header: 'Brand', key: 'brand' },
          { header: 'Size', key: 'size' },
          { header: 'Status', key: 'status' },
          { header: 'Segments', key: 'segmentsCount' },
          { header: 'Closed KM', key: 'closedLifetimeKm' },
          { header: 'Active KM', key: 'activeSegmentKm' },
          { header: 'Total Accumulated KM', key: 'totalAccumulatedKm' },
        ],
        rows: tyreLifetimes.map((l) => ({ ...l })),
      },
      monthly_performance: {
        title: 'Monthly Tyre Performance Report',
        description: 'Monthly summary of new tyre consumption, swaps, repairs, and scraps.',
        columns: [
          { header: 'Month', key: 'month' },
          { header: 'New Tyres Consumed', key: 'newConsumed' },
          { header: 'Remove & Install Swaps', key: 'swaps' },
          { header: 'Repairs Opened', key: 'repairs' },
          { header: 'Scraps Logged', key: 'scraps' },
        ],
        rows: Array.from(monthMap.values()).sort((a, b) => b.month.localeCompare(a.month)),
      },
    };
  }, [data, tyreLifetimes, dateFrom, dateTo]);

  const activeConfig = reportConfigs[selectedReport];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Report Selector List */}
        <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-1 h-fit">
          <div className="px-2 py-1.5 text-xs font-semibold text-slate-500">
            Standard Operational Reports
          </div>
          {(Object.keys(reportConfigs) as ReportId[]).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setSelectedReport(id)}
              className={`w-full text-left px-3 py-2 rounded-md text-xs font-medium transition-colors ${
                selectedReport === id
                  ? 'bg-[#0F1F38] text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              {reportConfigs[id].title}
            </button>
          ))}
        </div>

        {/* Preview & Export Panel */}
        <div className="lg:col-span-3 space-y-4">
          <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-slate-900">{activeConfig.title}</h3>
              <p className="text-xs text-slate-500">{activeConfig.description}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                aria-label="Date From"
                className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md"
              />
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                aria-label="Date To"
                className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md"
              />
              <button
                type="button"
                onClick={() =>
                  exportToExcel(
                    `TMS_${selectedReport}_${new Date().toISOString().slice(0, 10)}`,
                    activeConfig.title,
                    activeConfig.columns,
                    activeConfig.rows,
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 whitespace-nowrap"
              >
                <FileSpreadsheet className="w-4 h-4" />
                Export Excel
              </button>
              <button
                type="button"
                onClick={() =>
                  exportToPdf(
                    `TMS_${selectedReport}_${new Date().toISOString().slice(0, 10)}`,
                    activeConfig.title,
                    activeConfig.description,
                    activeConfig.columns,
                    activeConfig.rows,
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F1F38] text-white text-xs font-medium hover:bg-slate-800 whitespace-nowrap"
              >
                <FileText className="w-4 h-4" />
                Export PDF
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200 text-xs text-slate-500 flex justify-between">
              <span>Live Data Preview</span>
              <span className="font-mono">{activeConfig.rows.length} rows</span>
            </div>
            <div className="overflow-x-auto tms-scroll">
              <table className="w-full text-xs whitespace-nowrap">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    {activeConfig.columns.map((c) => (
                      <th key={c.key} className="text-left font-medium px-3 py-2.5">
                        {c.header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeConfig.rows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={activeConfig.columns.length}
                        className="px-4 py-8 text-center text-slate-400"
                      >
                        No records available for this report.
                      </td>
                    </tr>
                  ) : (
                    activeConfig.rows.slice(0, 50).map((r, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        {activeConfig.columns.map((c) => (
                          <td key={c.key} className="px-3 py-2 font-mono text-slate-800">
                            {String(r[c.key] ?? '-')}
                          </td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

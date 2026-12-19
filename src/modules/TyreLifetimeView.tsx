import React, { useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { TmsDataState } from '../types/tms';
import {
  aggregateLifetimeByKey,
  computeSegmentsWithLiveKm,
  computeTyreLifetimes,
} from '../utils/lifetimeEngine';
import { KpiStatCard, SearchInput, StatusLabel } from '../components/UiPrimitives';

interface TyreLifetimeViewProps {
  data: TmsDataState;
}

export const TyreLifetimeView: React.FC<TyreLifetimeViewProps> = ({ data }) => {
  const [tab, setTab] = useState<'by_sn' | 'segments' | 'by_pos' | 'by_comp' | 'by_brand' | 'by_size' | 'by_unit'>('by_sn');
  const [search, setSearch] = useState('');

  const computedSegments = useMemo(
    () => computeSegmentsWithLiveKm(data.segments, data.units, data.sets),
    [data.segments, data.units, data.sets],
  );

  const tyreLifetimes = useMemo(
    () => computeTyreLifetimes(data.tyres, computedSegments),
    [data.tyres, computedSegments],
  );

  const anomalyCount = computedSegments.filter((s) => s.meterAnomaly).length;
  const avgSnLifetime = useMemo(() => {
    const valid = tyreLifetimes.filter((l) => l.totalAccumulatedKm > 0);
    return valid.length > 0
      ? Math.round(valid.reduce((a, b) => a + b.totalAccumulatedKm, 0) / valid.length)
      : 0;
  }, [tyreLifetimes]);

  const byPos = useMemo(
    () => aggregateLifetimeByKey(computedSegments, (s) => `${s.componentType || 'PM'} · ${s.posCode}`),
    [computedSegments],
  );
  const byComp = useMemo(
    () => aggregateLifetimeByKey(computedSegments, (s) => s.componentType || 'PM'),
    [computedSegments],
  );
  const byBrand = useMemo(
    () => aggregateLifetimeByKey(computedSegments, (s) => s.brand || 'Unknown'),
    [computedSegments],
  );
  const bySize = useMemo(
    () => aggregateLifetimeByKey(computedSegments, (s) => s.size || 'Unknown'),
    [computedSegments],
  );
  const byUnit = useMemo(
    () => aggregateLifetimeByKey(computedSegments, (s) => s.unitNo || 'Unknown'),
    [computedSegments],
  );

  const q = search.toLowerCase();

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiStatCard
          label="Tracked Tyres"
          value={tyreLifetimes.length}
          subtext="Accumulated SN lifetimes"
        />
        <KpiStatCard
          label="Average Accumulated KM"
          value={`${avgSnLifetime.toLocaleString()} KM`}
          subtext="Closed + active segments"
          accent="emerald"
        />
        <KpiStatCard
          label="Installation Segments"
          value={computedSegments.length}
          subtext={`${computedSegments.filter((s) => s.status === 'ACTIVE').length} active · ${computedSegments.filter((s) => s.status === 'CLOSED').length} closed`}
        />
        <KpiStatCard
          label="Meter Anomalies"
          value={anomalyCount}
          subtext={anomalyCount > 0 ? 'Check inconsistent PM KM' : 'All PM KM baselines valid'}
          accent={anomalyCount > 0 ? 'rose' : 'emerald'}
        />
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit overflow-x-auto">
          {[
            { id: 'by_sn', label: 'Accumulated by SN' },
            { id: 'segments', label: 'Segment History' },
            { id: 'by_comp', label: 'PM / V1 / DL / V2' },
            { id: 'by_pos', label: 'Per Position' },
            { id: 'by_brand', label: 'Per Brand' },
            { id: 'by_size', label: 'Per Size' },
            { id: 'by_unit', label: 'Per Unit' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === item.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="w-64">
          <SearchInput value={search} onChange={setSearch} placeholder="Search SN, unit, brand..." />
        </div>
      </div>

      {tab === 'by_sn' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left font-medium px-4 py-2.5">SN</th>
                  <th className="text-left font-medium px-4 py-2.5">Brand</th>
                  <th className="text-left font-medium px-4 py-2.5">Size</th>
                  <th className="text-left font-medium px-4 py-2.5">Current Location</th>
                  <th className="text-right font-medium px-4 py-2.5">Segments</th>
                  <th className="text-right font-medium px-4 py-2.5">Closed KM</th>
                  <th className="text-right font-medium px-4 py-2.5">Active KM</th>
                  <th className="text-right font-medium px-4 py-2.5">Total Accumulated KM</th>
                  <th className="text-left font-medium px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tyreLifetimes
                  .filter(
                    (l) =>
                      l.sn.toLowerCase().includes(q) ||
                      l.brand.toLowerCase().includes(q) ||
                      (l.currentUnitNo || '').toLowerCase().includes(q),
                  )
                  .sort((a, b) => b.totalAccumulatedKm - a.totalAccumulatedKm)
                  .map((l) => (
                    <tr key={l.sn} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">{l.sn}</td>
                      <td className="px-4 py-2.5">{l.brand}</td>
                      <td className="px-4 py-2.5 font-mono">{l.size}</td>
                      <td className="px-4 py-2.5 font-mono text-slate-600">
                        {l.currentComponentNo
                          ? `${l.currentUnitNo} · ${l.currentComponentNo} ${l.currentPosCode}`
                          : '-'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{l.segmentsCount}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                        {l.closedLifetimeKm.toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-sky-700">
                        {l.activeSegmentKm.toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-emerald-700">
                        {l.totalAccumulatedKm.toLocaleString()} KM
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusLabel status={l.status} />
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'segments' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs whitespace-nowrap">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left font-medium px-3 py-2.5">SN</th>
                  <th className="text-left font-medium px-3 py-2.5">PM Unit</th>
                  <th className="text-left font-medium px-3 py-2.5">Component / Pos</th>
                  <th className="text-left font-medium px-3 py-2.5">Start Date</th>
                  <th className="text-right font-medium px-3 py-2.5">Start PM KM</th>
                  <th className="text-left font-medium px-3 py-2.5">End Date</th>
                  <th className="text-right font-medium px-3 py-2.5">End / Live PM KM</th>
                  <th className="text-right font-medium px-3 py-2.5">Period Lifetime</th>
                  <th className="text-left font-medium px-3 py-2.5">Segment State</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {computedSegments
                  .filter(
                    (s) =>
                      s.sn.toLowerCase().includes(q) ||
                      s.unitNo.toLowerCase().includes(q) ||
                      (s.componentNo || '').toLowerCase().includes(q),
                  )
                  .map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2.5 font-mono font-semibold text-slate-900">{s.sn}</td>
                      <td className="px-3 py-2.5 font-mono">{s.unitNo}</td>
                      <td className="px-3 py-2.5 font-mono">
                        {s.componentNo} ({s.componentType}) · {s.posCode}
                      </td>
                      <td className="px-3 py-2.5 font-mono tabular-nums">{s.startDate}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        {s.startKm.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 font-mono tabular-nums">
                        {s.endDate || 'Ongoing'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        {s.effectiveEndKm.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-emerald-700">
                        {s.meterAnomaly ? (
                          <span className="inline-flex items-center gap-1 text-rose-700" title={s.anomalyReason}>
                            <AlertTriangle className="w-3.5 h-3.5" />
                            {s.anomalyReason || 'Invalid KM'}
                          </span>
                        ) : (
                          `${s.computedPeriodKm.toLocaleString()} KM`
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <StatusLabel status={s.status} />
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {(tab === 'by_comp' || tab === 'by_pos' || tab === 'by_brand' || tab === 'by_size' || tab === 'by_unit') && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left font-medium px-4 py-2.5">Dimension Key</th>
                  <th className="text-right font-medium px-4 py-2.5">Valid Segments</th>
                  <th className="text-right font-medium px-4 py-2.5">Average Period Lifetime</th>
                  <th className="text-right font-medium px-4 py-2.5">Total Accumulated KM</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(tab === 'by_comp'
                  ? byComp
                  : tab === 'by_pos'
                    ? byPos
                    : tab === 'by_brand'
                      ? byBrand
                      : tab === 'by_size'
                        ? bySize
                        : byUnit
                )
                  .filter((r) => r.key.toLowerCase().includes(q))
                  .map((r) => (
                    <tr key={r.key} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-semibold text-slate-900">{r.key}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{r.segments}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-emerald-700">
                        {r.avgLifetimeKm.toLocaleString()} KM
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                        {r.totalLifetimeKm.toLocaleString()} KM
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

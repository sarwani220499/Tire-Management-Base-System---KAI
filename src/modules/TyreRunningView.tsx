import React, { useMemo, useState } from 'react';
import { Gauge, AlertTriangle, FileSpreadsheet } from 'lucide-react';
import type { PmMeterLog, TmsDataState, TyreLifetimeSegment, UserAccount } from '../types/tms';
import { updatePmMeterReading } from '../services/tmsService';
import { resolveCurrentPmKmForComponent } from '../utils/lifetimeEngine';
import { SearchInput, StatusLabel } from '../components/UiPrimitives';

interface TyreRunningViewProps {
  data: TmsDataState;
  currentUser: UserAccount;
  canOperate: boolean;
  onRefresh: () => Promise<void>;
  onNavigate?: (section: 'update_km') => void;
}

export const TyreRunningView: React.FC<TyreRunningViewProps> = ({
  data,
  currentUser,
  canOperate,
  onRefresh,
  onNavigate,
}) => {
  const [search, setSearch] = useState('');
  const [unitFilter, setUnitFilter] = useState('ALL');
  const [compFilter, setCompFilter] = useState('ALL');
  const [showMeterModal, setShowMeterModal] = useState(false);
  const [selectedPmId, setSelectedPmId] = useState(data.units[0]?.id || '');
  const [newKm, setNewKm] = useState(data.units[0]?.currentPmKm || 0);
  const [newHm, setNewHm] = useState(data.units[0]?.currentHm || 0);
  const [logDate, setLogDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const activeSegBySn = useMemo(() => {
    const map = new Map<string, TyreLifetimeSegment>();
    for (const seg of data.segments) {
      if (seg.status === 'ACTIVE') {
        map.set(seg.sn, seg);
      }
    }
    return map;
  }, [data.segments]);

  const latestLogByPmNo = useMemo(() => {
    const map = new Map<string, PmMeterLog>();
    for (const log of data.meterLogs) {
      const prev = map.get(log.pmNo);
      if (
        !prev ||
        log.logDate > prev.logDate ||
        (log.logDate === prev.logDate && (log.createdAt || '') > (prev.createdAt || ''))
      ) {
        map.set(log.pmNo, log);
      }
    }
    return map;
  }, [data.meterLogs]);

  const runningRows = useMemo(() => {
    return data.tyres
      .filter((t) => t.status === 'RUNNING')
      .map((t) => {
        const { pmKm, pmNo } = resolveCurrentPmKmForComponent(
          t.currentComponentId || '',
          t.currentComponentType,
          t.currentUnitNo || '',
          data.units,
          data.sets,
        );
        const activeSeg = activeSegBySn.get(t.sn);
        const installKm = activeSeg?.startKm ?? t.lastInstallKm ?? 0;
        const currentPmKm = pmKm ?? installKm;
        const diff = currentPmKm - installKm;
        const isInvalidMeter = pmKm === null || diff < 0;
        const currentRunningLifetime = Math.max(0, diff);
        const resolvedPmNo = pmNo || t.currentUnitNo || '-';
        const latestLog = latestLogByPmNo.get(resolvedPmNo);

        return {
          ...t,
          resolvedPmNo,
          installKm,
          currentPmKm,
          lastKmUpdateDate: latestLog?.logDate || '-',
          currentRunningLifetime,
          totalProjectedLifetime: (t.accumulatedLifetimeKm || 0) + currentRunningLifetime,
          isInvalidMeter,
        };
      });
  }, [data.tyres, data.units, data.sets, activeSegBySn, latestLogByPmNo]);

  const filteredRows = useMemo(() => {
    const q = search.toLowerCase();
    return runningRows.filter((r) => {
      if (unitFilter !== 'ALL' && r.resolvedPmNo !== unitFilter) return false;
      if (compFilter !== 'ALL' && r.currentComponentType !== compFilter) return false;
      if (!q) return true;
      return (
        r.sn.toLowerCase().includes(q) ||
        r.resolvedPmNo.toLowerCase().includes(q) ||
        (r.currentComponentNo || '').toLowerCase().includes(q) ||
        r.brand.toLowerCase().includes(q) ||
        r.size.toLowerCase().includes(q)
      );
    });
  }, [runningRows, unitFilter, compFilter, search]);

  const handleMeterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const pm = data.units.find((u) => u.id === selectedPmId);
    if (!pm) return;
    setSaving(true);
    try {
      await updatePmMeterReading(pm, newKm, newHm, logDate, notes, currentUser);
      await onRefresh();
      setShowMeterModal(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update meter');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-64">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search SN, PM, vessel, brand..."
            />
          </div>
          <select
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">All PM Units</option>
            {data.units.map((u) => (
              <option key={u.id} value={u.unitNo}>
                {u.unitNo}
              </option>
            ))}
          </select>
          <select
            value={compFilter}
            onChange={(e) => setCompFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">All Components</option>
            <option value="PM">PM</option>
            <option value="V1">V1</option>
            <option value="DL">DL</option>
            <option value="V2">V2</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('update_km')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              Kelola KM Unit (Excel)
            </button>
          )}
          {canOperate && (
            <button
              type="button"
              onClick={() => {
                const first = data.units[0];
                if (first) {
                  setSelectedPmId(first.id);
                  setNewKm(first.currentPmKm);
                  setNewHm(first.currentHm || 0);
                }
                setError('');
                setShowMeterModal(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 whitespace-nowrap"
            >
              <Gauge className="w-4 h-4" />
              Update PM KM Meter
            </button>
          )}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            Active Running Tyres ({filteredRows.length})
          </h3>
          <span className="text-xs text-slate-500">
            Running Lifetime = Current PM KM − Installation KM
          </span>
        </div>
        <div className="overflow-x-auto tms-scroll">
          <table className="w-full text-xs whitespace-nowrap">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="text-left font-medium px-3 py-2.5">SN</th>
                <th className="text-left font-medium px-3 py-2.5">PM Number</th>
                <th className="text-left font-medium px-3 py-2.5">Vessel Number</th>
                <th className="text-left font-medium px-3 py-2.5">Type</th>
                <th className="text-left font-medium px-3 py-2.5">POS</th>
                <th className="text-left font-medium px-3 py-2.5">Brand</th>
                <th className="text-left font-medium px-3 py-2.5">Size</th>
                <th className="text-left font-medium px-3 py-2.5">Pattern</th>
                <th className="text-left font-medium px-3 py-2.5">Install Date</th>
                <th className="text-right font-medium px-3 py-2.5">Install KM</th>
                <th className="text-right font-medium px-3 py-2.5">Current PM KM</th>
                <th className="text-left font-medium px-3 py-2.5">KM Update Date</th>
                <th className="text-right font-medium px-3 py-2.5">Running Lifetime</th>
                <th className="text-right font-medium px-3 py-2.5">Tread (mm)</th>
                <th className="text-right font-medium px-3 py-2.5">Pressure (PSI)</th>
                <th className="text-left font-medium px-3 py-2.5">Condition</th>
                <th className="text-left font-medium px-3 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={17} className="px-4 py-8 text-center text-slate-400">
                    No active running tyres match your filter.
                  </td>
                </tr>
              ) : (
                filteredRows.map((r) => (
                  <tr key={r.sn} className="hover:bg-slate-50">
                    <td className="px-3 py-2.5 font-mono font-semibold text-slate-900">{r.sn}</td>
                    <td className="px-3 py-2.5 font-mono font-medium text-slate-900">
                      {r.resolvedPmNo}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-slate-700">
                      {r.currentComponentNo || '-'}
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">{r.currentComponentType || '-'}</td>
                    <td className="px-3 py-2.5 font-mono font-medium">{r.currentPosCode || '-'}</td>
                    <td className="px-3 py-2.5">{r.brand}</td>
                    <td className="px-3 py-2.5 font-mono">{r.size}</td>
                    <td className="px-3 py-2.5">{r.pattern}</td>
                    <td className="px-3 py-2.5 font-mono tabular-nums text-slate-600">
                      {r.lastInstallDate || '-'}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      {r.installKm.toLocaleString()}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      {r.currentPmKm.toLocaleString()}
                    </td>
                    <td className="px-3 py-2.5 font-mono tabular-nums text-slate-500">
                      {r.lastKmUpdateDate}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-emerald-700">
                      {r.isInvalidMeter ? (
                        <span className="inline-flex items-center gap-1 text-rose-700">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Meter Flag
                        </span>
                      ) : (
                        `${r.currentRunningLifetime.toLocaleString()} KM`
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      {r.currentTreadDepth ?? r.otd}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      {r.pressurePsi ?? 115}
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">{r.condition || 'Good'}</td>
                    <td className="px-3 py-2.5">
                      <StatusLabel status={r.status} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showMeterModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleMeterSubmit}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900">Update Prime Mover Meter</h3>
            {error && (
              <div className="bg-rose-50 border border-rose-200 text-rose-800 px-3 py-2 rounded-md text-xs">
                {error}
              </div>
            )}
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Prime Mover</label>
                <select
                  value={selectedPmId}
                  onChange={(e) => {
                    const pm = data.units.find((u) => u.id === e.target.value);
                    setSelectedPmId(e.target.value);
                    if (pm) {
                      setNewKm(pm.currentPmKm);
                      setNewHm(pm.currentHm || 0);
                    }
                  }}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  {data.units.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.unitNo} (Current: {u.currentPmKm.toLocaleString()} KM)
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">New PM KM</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={newKm}
                    onChange={(e) => setNewKm(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">New HM</label>
                  <input
                    type="number"
                    min={0}
                    value={newHm}
                    onChange={(e) => setNewHm(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Log Date</label>
                <input
                  type="date"
                  required
                  value={logDate}
                  onChange={(e) => setLogDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Notes</label>
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Shift meter reading"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowMeterModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
              >
                {saving ? 'Updating...' : 'Save Meter Reading'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

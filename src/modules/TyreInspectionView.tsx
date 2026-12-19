import React, { useMemo, useState } from 'react';
import { ClipboardCheck, Plus } from 'lucide-react';
import type { TmsDataState, TyreInspection, UserAccount } from '../types/tms';
import { createTyreInspection } from '../services/tmsService';
import { SearchInput, StatusLabel } from '../components/UiPrimitives';

interface TyreInspectionViewProps {
  data: TmsDataState;
  currentUser: UserAccount;
  canInspect: boolean;
  onRefresh: () => Promise<void>;
}

export const TyreInspectionView: React.FC<TyreInspectionViewProps> = ({
  data,
  currentUser,
  canInspect,
  onRefresh,
}) => {
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [selectedSn, setSelectedSn] = useState('');
  const [inspectionDate, setInspectionDate] = useState(new Date().toISOString().slice(0, 10));
  const [treadDepthMm, setTreadDepthMm] = useState(16);
  const [pressurePsi, setPressurePsi] = useState(115);
  const [physicalCondition, setPhysicalCondition] = useState('Good');
  const [wearPattern, setWearPattern] = useState('Even Wear');
  const [recommendation, setRecommendation] = useState('Continue Running');
  const [status, setStatus] = useState<TyreInspection['status']>('Normal');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const inspectableTyres = useMemo(
    () => data.tyres.filter((t) => t.status !== 'SCRAP'),
    [data.tyres],
  );

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return data.inspections.filter(
      (i) =>
        i.sn.toLowerCase().includes(q) ||
        (i.unitNo || '').toLowerCase().includes(q) ||
        i.physicalCondition.toLowerCase().includes(q) ||
        i.status.toLowerCase().includes(q),
    );
  }, [data.inspections, search]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const tyre = data.tyres.find((t) => t.sn === selectedSn);
    if (!tyre) return;
    setSaving(true);
    try {
      await createTyreInspection(
        {
          tyre,
          inspectionDate,
          treadDepthMm,
          pressurePsi,
          physicalCondition,
          wearPattern,
          recommendation,
          status,
          notes,
        },
        currentUser,
      );
      await onRefresh();
      setShowForm(false);
      setNotes('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="w-64">
          <SearchInput value={search} onChange={setSearch} placeholder="Search SN, unit, condition..." />
        </div>
        {canInspect && (
          <button
            type="button"
            onClick={() => {
              const first = inspectableTyres[0];
              if (first) {
                setSelectedSn(first.sn);
                setTreadDepthMm(first.currentTreadDepth ?? first.otd);
                setPressurePsi(first.pressurePsi ?? 115);
              }
              setShowForm(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Log Tyre Inspection
          </button>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center gap-2">
          <ClipboardCheck className="w-4 h-4 text-emerald-700" />
          <h3 className="text-sm font-semibold text-slate-900">
            Tyre Inspection Records ({filtered.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs whitespace-nowrap">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="text-left font-medium px-4 py-2.5">Date</th>
                <th className="text-left font-medium px-4 py-2.5">SN</th>
                <th className="text-left font-medium px-4 py-2.5">Unit / Pos</th>
                <th className="text-right font-medium px-4 py-2.5">Tread (mm)</th>
                <th className="text-right font-medium px-4 py-2.5">Pressure (PSI)</th>
                <th className="text-left font-medium px-4 py-2.5">Condition</th>
                <th className="text-left font-medium px-4 py-2.5">Wear Pattern</th>
                <th className="text-left font-medium px-4 py-2.5">Recommendation</th>
                <th className="text-left font-medium px-4 py-2.5">Inspector</th>
                <th className="text-left font-medium px-4 py-2.5">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-slate-400">
                    No inspection entries recorded yet.
                  </td>
                </tr>
              ) : (
                filtered.map((i) => (
                  <tr key={i.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono tabular-nums">{i.inspectionDate}</td>
                    <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">{i.sn}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-600">
                      {i.unitNo ? `${i.unitNo} · ${i.componentNo} ${i.posCode}` : 'Warehouse / Hold'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{i.treadDepthMm}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{i.pressurePsi}</td>
                    <td className="px-4 py-2.5">{i.physicalCondition}</td>
                    <td className="px-4 py-2.5">{i.wearPattern || '-'}</td>
                    <td className="px-4 py-2.5">{i.recommendation || '-'}</td>
                    <td className="px-4 py-2.5">{i.inspectorName || '-'}</td>
                    <td className="px-4 py-2.5">
                      <StatusLabel status={i.status} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmit}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900">Record Tyre Inspection</h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">Tyre Serial Number</label>
                <select
                  required
                  value={selectedSn}
                  onChange={(e) => {
                    const t = data.tyres.find((ty) => ty.sn === e.target.value);
                    setSelectedSn(e.target.value);
                    if (t) {
                      setTreadDepthMm(t.currentTreadDepth ?? t.otd);
                      setPressurePsi(t.pressurePsi ?? 115);
                    }
                  }}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white font-mono"
                >
                  {inspectableTyres.map((t) => (
                    <option key={t.sn} value={t.sn}>
                      {t.sn} · {t.status} ({t.currentComponentNo || 'Stock'})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Date</label>
                <input
                  type="date"
                  required
                  value={inspectionDate}
                  onChange={(e) => setInspectionDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Tread Depth (mm)</label>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  required
                  value={treadDepthMm}
                  onChange={(e) => setTreadDepthMm(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Pressure (PSI)</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={pressurePsi}
                  onChange={(e) => setPressurePsi(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Physical Condition</label>
                <select
                  value={physicalCondition}
                  onChange={(e) => setPhysicalCondition(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Good">Good</option>
                  <option value="Minor Cut">Minor Cut</option>
                  <option value="Irregular Wear">Irregular Wear</option>
                  <option value="Sidewall Damage">Sidewall Damage</option>
                  <option value="Low Pressure">Low Pressure</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Wear Pattern</label>
                <input
                  value={wearPattern}
                  onChange={(e) => setWearPattern(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Decision / Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as TyreInspection['status'])}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Normal">Normal</option>
                  <option value="Monitor">Monitor</option>
                  <option value="Action Required">Action Required</option>
                  <option value="Cleared to Spare">Cleared to Spare (Warehouse)</option>
                  <option value="Sent to Repair">Sent to Repair</option>
                  <option value="Sent to Scrap">Sent to Scrap</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">Recommendation</label>
                <input
                  value={recommendation}
                  onChange={(e) => setRecommendation(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Inspection'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

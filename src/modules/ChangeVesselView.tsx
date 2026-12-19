import React, { useMemo, useState } from 'react';
import { ArrowRightLeft, Info } from 'lucide-react';
import type { TmsDataState, UserAccount } from '../types/tms';
import { executeChangeVessel } from '../services/tmsService';
import { SearchInput } from '../components/UiPrimitives';

interface ChangeVesselViewProps {
  data: TmsDataState;
  currentUser: UserAccount;
  canEdit: boolean;
  onRefresh: () => Promise<void>;
}

export const ChangeVesselView: React.FC<ChangeVesselViewProps> = ({
  data,
  currentUser,
  canEdit,
  onRefresh,
}) => {
  const [pmId, setPmId] = useState(data.units[0]?.id || '');
  const [newV1Id, setNewV1Id] = useState('');
  const [newDlId, setNewDlId] = useState('');
  const [newV2Id, setNewV2Id] = useState('');
  const [changeDate, setChangeDate] = useState(new Date().toISOString().slice(0, 10));
  const [pmKm, setPmKm] = useState<number>(data.units[0]?.currentPmKm || 0);
  const [reason, setReason] = useState('');
  const [pic, setPic] = useState(currentUser.displayName);
  const [notes, setNotes] = useState('');
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const selectedPm = useMemo(
    () => data.units.find((u) => u.id === pmId),
    [data.units, pmId],
  );

  const activeSet = useMemo(
    () => data.sets.find((s) => s.pmId === pmId && s.status === 'Active'),
    [data.sets, pmId],
  );

  const handlePmSelect = (nextPmId: string) => {
    setPmId(nextPmId);
    const pm = data.units.find((u) => u.id === nextPmId);
    const set = data.sets.find((s) => s.pmId === nextPmId && s.status === 'Active');
    setPmKm(pm?.currentPmKm || 0);
    setNewV1Id(set?.v1Id || '');
    setNewDlId(set?.dlId || '');
    setNewV2Id(set?.v2Id || '');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!selectedPm) {
      setError('Select a Prime Mover first.');
      return;
    }
    setSaving(true);
    try {
      await executeChangeVessel(
        {
          pm: selectedPm,
          activeSet,
          newV1: data.vessels.find((v) => v.id === newV1Id),
          newDl: data.vessels.find((v) => v.id === newDlId),
          newV2: data.vessels.find((v) => v.id === newV2Id),
          changeDate,
          pmKm,
          reason,
          pic,
          notes,
        },
        currentUser,
      );
      await onRefresh();
      setReason('');
      setNotes('');
      setSuccess(
        `Vessel configuration updated for ${selectedPm.unitNo}. Existing tyre SNs remain attached to their physical components.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to execute Change Vessel');
    } finally {
      setSaving(false);
    }
  };

  const filteredLogs = useMemo(() => {
    const q = search.toLowerCase();
    return data.changeVessels.filter(
      (c) =>
        c.pmNo.toLowerCase().includes(q) ||
        (c.oldV1No || '').toLowerCase().includes(q) ||
        (c.newV1No || '').toLowerCase().includes(q) ||
        c.reason.toLowerCase().includes(q) ||
        c.pic.toLowerCase().includes(q),
    );
  }, [data.changeVessels, search]);

  return (
    <div className="space-y-6">
      <div className="bg-slate-900 text-slate-100 rounded-lg p-4 flex items-start gap-3">
        <Info className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
        <p className="text-xs leading-relaxed text-slate-200">
          Changing a vessel updates the active Prime Mover combination and logs the PM KM baseline without relocating physical tyre serial numbers. Actual tyre positions remain strictly attached to their physical PM, V1, DL, and V2 components based on Remove & Install transactions.
        </p>
      </div>

      {canEdit && (
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-slate-200 rounded-lg p-5 space-y-5"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <ArrowRightLeft className="w-4 h-4 text-emerald-700" />
              <h3 className="text-sm font-semibold text-slate-900">
                Record Vessel Configuration Change
              </h3>
            </div>
            {activeSet && (
              <span className="text-xs font-mono text-slate-500">
                Active Set: {activeSet.setCode} · Current V1: {activeSet.v1No || '-'} / DL:{' '}
                {activeSet.dlNo || '-'} / V2: {activeSet.v2No || '-'}
              </span>
            )}
          </div>

          {error && (
            <div className="bg-rose-50 border border-rose-200 text-rose-800 px-3 py-2 rounded-md text-xs">
              {error}
            </div>
          )}
          {success && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-3 py-2 rounded-md text-xs">
              {success}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Prime Mover (PM)
              </label>
              <select
                required
                value={pmId}
                onChange={(e) => handlePmSelect(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="">Select PM</option>
                {data.units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.unitNo}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Change Date</label>
              <input
                type="date"
                required
                value={changeDate}
                onChange={(e) => setChangeDate(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                PM KM at Change
              </label>
              <input
                type="number"
                min={0}
                required
                value={pmKm}
                onChange={(e) => setPmKm(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                New Vessel 1 (V1)
              </label>
              <select
                value={newV1Id}
                onChange={(e) => setNewV1Id(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="">Detached / None</option>
                {data.vessels
                  .filter((v) => v.componentType === 'V1')
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.vesselNo} (was {activeSet?.v1No || '-'})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                New Dolly (DL)
              </label>
              <select
                value={newDlId}
                onChange={(e) => setNewDlId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="">Detached / None</option>
                {data.vessels
                  .filter((v) => v.componentType === 'DL')
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.vesselNo}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                New Vessel 2 (V2)
              </label>
              <select
                value={newV2Id}
                onChange={(e) => setNewV2Id(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="">Detached / None</option>
                {data.vessels
                  .filter((v) => v.componentType === 'V2')
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.vesselNo}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Change Reason
              </label>
              <input
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Scheduled vessel PM service / hydraulic repair"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                PIC / Supervisor
              </label>
              <input
                required
                value={pic}
                onChange={(e) => setPic(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div className="flex items-end justify-end">
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
              >
                {saving ? 'Applying Swap...' : 'Confirm Change Vessel'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* History Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Vessel Configuration History
            </h3>
            <p className="text-xs text-slate-500">
              Complete audit log of old and new V1 / DL / V2 configurations
            </p>
          </div>
          <div className="w-64">
            <SearchInput value={search} onChange={setSearch} placeholder="Search PM, vessel, PIC..." />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="text-left font-medium px-4 py-2.5">Date</th>
                <th className="text-left font-medium px-4 py-2.5">PM No</th>
                <th className="text-right font-medium px-4 py-2.5">PM KM</th>
                <th className="text-left font-medium px-4 py-2.5">Old V1 → New V1</th>
                <th className="text-left font-medium px-4 py-2.5">Old DL → New DL</th>
                <th className="text-left font-medium px-4 py-2.5">Old V2 → New V2</th>
                <th className="text-left font-medium px-4 py-2.5">Reason</th>
                <th className="text-left font-medium px-4 py-2.5">PIC</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                    No vessel swaps recorded yet.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono tabular-nums text-slate-600">
                      {c.changeDate}
                    </td>
                    <td className="px-4 py-2.5 font-semibold font-mono text-slate-900">
                      {c.pmNo}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-900">
                      {c.pmKm.toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-700">
                      {c.oldV1No || '-'} → <span className="text-emerald-700 font-medium">{c.newV1No || '-'}</span>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-700">
                      {c.oldDlNo || '-'} → <span className="text-emerald-700 font-medium">{c.newDlNo || '-'}</span>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-700">
                      {c.oldV2No || '-'} → <span className="text-emerald-700 font-medium">{c.newV2No || '-'}</span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">{c.reason}</td>
                    <td className="px-4 py-2.5 text-slate-700">{c.pic}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

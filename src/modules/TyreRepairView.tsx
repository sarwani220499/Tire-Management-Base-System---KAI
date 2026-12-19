import React, { useMemo, useState } from 'react';
import type { TmsDataState, TyreRepair, UserAccount } from '../types/tms';
import { updateRepairRecord } from '../services/tmsService';
import { KpiStatCard, SearchInput, StatusLabel } from '../components/UiPrimitives';

interface TyreRepairViewProps {
  data: TmsDataState;
  currentUser: UserAccount;
  canOperate: boolean;
  canApprove: boolean;
  onRefresh: () => Promise<void>;
}

export const TyreRepairView: React.FC<TyreRepairViewProps> = ({
  data,
  currentUser,
  canOperate,
  canApprove,
  onRefresh,
}) => {
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<TyreRepair | null>(null);
  const [repairType, setRepairType] = useState('');
  const [repairCost, setRepairCost] = useState(0);
  const [repairPic, setRepairPic] = useState('');
  const [repairStatus, setRepairStatus] = useState<TyreRepair['repairStatus']>('In Progress');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return data.repairs.filter(
      (r) =>
        r.sn.toLowerCase().includes(q) ||
        r.repairType.toLowerCase().includes(q) ||
        r.repairStatus.toLowerCase().includes(q),
    );
  }, [data.repairs, search]);

  const totalCost = data.repairs.reduce((sum, r) => sum + (r.repairCost || 0), 0);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const tyre = data.tyres.find((t) => t.sn === editing.sn);
      await updateRepairRecord(
        editing,
        {
          repairStatus,
          repairType,
          repairCost,
          repairPic,
          notes,
        },
        tyre,
        currentUser,
      );
      await onRefresh();
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiStatCard label="Total Repair Orders" value={data.repairs.length} />
        <KpiStatCard
          label="Active / Pending Repairs"
          value={data.repairs.filter((r) => ['Pending', 'In Progress', 'Completed'].includes(r.repairStatus)).length}
          accent="amber"
        />
        <KpiStatCard
          label="Approved to Spare"
          value={data.repairs.filter((r) => r.repairStatus === 'Approved for Spare').length}
          subtext="Eligible for reinstallation"
          accent="emerald"
        />
        <KpiStatCard
          label="Total Repair Cost"
          value={`$${totalCost.toLocaleString()}`}
        />
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h3 className="text-sm font-semibold text-slate-900">Tyre Repair Queue & History</h3>
          <div className="w-64">
            <SearchInput value={search} onChange={setSearch} placeholder="Search SN, repair type..." />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs whitespace-nowrap">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="text-left font-medium px-4 py-2.5">SN</th>
                <th className="text-left font-medium px-4 py-2.5">Brand / Size</th>
                <th className="text-left font-medium px-4 py-2.5">Repair Type</th>
                <th className="text-left font-medium px-4 py-2.5">Repair Date</th>
                <th className="text-right font-medium px-4 py-2.5">Cost ($)</th>
                <th className="text-left font-medium px-4 py-2.5">PIC</th>
                <th className="text-right font-medium px-4 py-2.5">Pre-Repair KM</th>
                <th className="text-right font-medium px-4 py-2.5">Post-Repair KM</th>
                <th className="text-left font-medium px-4 py-2.5">Status</th>
                {(canOperate || canApprove) && (
                  <th className="text-right font-medium px-4 py-2.5">Action</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-slate-400">
                    No repair orders recorded. Tyres removed with destination &ldquo;Repair&rdquo; appear here automatically.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">{r.sn}</td>
                    <td className="px-4 py-2.5">
                      {r.brand || '-'} · <span className="font-mono">{r.size || '-'}</span>
                    </td>
                    <td className="px-4 py-2.5">{r.repairType}</td>
                    <td className="px-4 py-2.5 font-mono tabular-nums">{r.repairDate}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                      ${(r.repairCost || 0).toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5">{r.repairPic || '-'}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                      {(r.preRepairLifetimeKm || 0).toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                      {(r.repairLifetimeKm || 0).toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusLabel status={r.repairStatus} />
                    </td>
                    {(canOperate || canApprove) && (
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(r);
                            setRepairType(r.repairType);
                            setRepairCost(r.repairCost || 0);
                            setRepairPic(r.repairPic || currentUser.displayName);
                            setRepairStatus(r.repairStatus);
                            setNotes(r.notes || '');
                          }}
                          className="text-emerald-700 hover:text-emerald-800 font-medium"
                        >
                          Update
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900">
              Update Repair — {editing.sn}
            </h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Repair Type</label>
                <input
                  required
                  value={repairType}
                  onChange={(e) => setRepairType(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Repair Cost ($)</label>
                  <input
                    type="number"
                    min={0}
                    value={repairCost}
                    onChange={(e) => setRepairCost(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Repair PIC</label>
                  <input
                    value={repairPic}
                    onChange={(e) => setRepairPic(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Repair Status</label>
                <select
                  value={repairStatus}
                  onChange={(e) => setRepairStatus(e.target.value as TyreRepair['repairStatus'])}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Pending">Pending</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Completed">Completed</option>
                  {canApprove && (
                    <>
                      <option value="Approved for Spare">Approved for Spare (Eligible for Install)</option>
                      <option value="Rejected to Scrap">Rejected to Scrap</option>
                    </>
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Workshop Notes</label>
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
                onClick={() => setEditing(null)}
                className="px-4 py-2 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Repair Update'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

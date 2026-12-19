import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { TmsDataState, TyreScrap, UserAccount } from '../types/tms';
import { updateScrapApproval } from '../services/tmsService';
import { KpiStatCard, SearchInput, StatusLabel } from '../components/UiPrimitives';

interface TyreScrapViewProps {
  data: TmsDataState;
  currentUser: UserAccount;
  canApprove: boolean;
  onRefresh: () => Promise<void>;
}

export const TyreScrapView: React.FC<TyreScrapViewProps> = ({
  data,
  currentUser,
  canApprove,
  onRefresh,
}) => {
  const [search, setSearch] = useState('');
  const [selectedScrap, setSelectedScrap] = useState<TyreScrap | null>(null);
  const [damageClassification, setDamageClassification] = useState('');
  const [scrapReason, setScrapReason] = useState('');
  const [photoEvidenceUrl, setPhotoEvidenceUrl] = useState('');
  const [saving, setSaving] = useState(false);

  const scrapTrend = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of data.scraps) {
      const m = s.removeDate.slice(0, 7);
      map.set(m, (map.get(m) || 0) + 1);
    }
    return Array.from(map.entries())
      .map(([month, count]) => ({ month, count }))
      .sort((a, b) => a.month.localeCompare(b.month));
  }, [data.scraps]);

  const scrapByDamage = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of data.scraps) {
      const k = s.damageClassification || 'Other';
      map.set(k, (map.get(k) || 0) + 1);
    }
    return Array.from(map.entries()).map(([classification, count]) => ({ classification, count }));
  }, [data.scraps]);

  const filteredScraps = useMemo(() => {
    const q = search.toLowerCase();
    return data.scraps.filter(
      (s) =>
        s.sn.toLowerCase().includes(q) ||
        (s.brand || '').toLowerCase().includes(q) ||
        (s.lastUnit || '').toLowerCase().includes(q) ||
        s.damageClassification.toLowerCase().includes(q),
    );
  }, [data.scraps, search]);

  const avgScrapLifetime = useMemo(() => {
    if (data.scraps.length === 0) return 0;
    return Math.round(
      data.scraps.reduce((s, r) => s + r.accumulatedLifetimeKm, 0) / data.scraps.length,
    );
  }, [data.scraps]);

  const handleApproval = async (status: 'Approved' | 'Rejected') => {
    if (!selectedScrap) return;
    setSaving(true);
    try {
      await updateScrapApproval(
        selectedScrap,
        status,
        damageClassification,
        scrapReason,
        photoEvidenceUrl,
        currentUser,
      );
      await onRefresh();
      setSelectedScrap(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiStatCard label="Total Scrap Tyres" value={data.scraps.length} accent="rose" />
        <KpiStatCard
          label="Pending Approval"
          value={data.scraps.filter((s) => s.approvalStatus === 'Pending').length}
          accent="amber"
        />
        <KpiStatCard
          label="Approved Scraps"
          value={data.scraps.filter((s) => s.approvalStatus === 'Approved').length}
        />
        <KpiStatCard
          label="Avg Lifetime Until Scrap"
          value={`${avgScrapLifetime.toLocaleString()} KM`}
          accent="emerald"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Monthly Scrap Trend</h3>
          <div className="h-52">
            {scrapTrend.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={scrapTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Scrapped Tyres" fill="#dc2626" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No scrap trend data
              </div>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Damage Classification Analysis</h3>
          <div className="h-52">
            {scrapByDamage.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={scrapByDamage} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis type="category" dataKey="classification" width={140} tick={{ fontSize: 10, fill: '#334155' }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Cases" fill="#0f1f38" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No damage classifications logged
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h3 className="text-sm font-semibold text-slate-900">Tyre Scrap Register</h3>
          <div className="w-64">
            <SearchInput value={search} onChange={setSearch} placeholder="Search SN, unit, damage..." />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs whitespace-nowrap">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="text-left font-medium px-3 py-2.5">SN</th>
                <th className="text-left font-medium px-3 py-2.5">Brand / Size</th>
                <th className="text-left font-medium px-3 py-2.5">Last Unit / Vessel / Pos</th>
                <th className="text-left font-medium px-3 py-2.5">Last Install</th>
                <th className="text-left font-medium px-3 py-2.5">Remove Date</th>
                <th className="text-right font-medium px-3 py-2.5">Accumulated KM</th>
                <th className="text-right font-medium px-3 py-2.5">Tread Rem.</th>
                <th className="text-left font-medium px-3 py-2.5">Damage Classification</th>
                <th className="text-left font-medium px-3 py-2.5">Scrap Reason</th>
                <th className="text-left font-medium px-3 py-2.5">Approval</th>
                {canApprove && <th className="text-right font-medium px-3 py-2.5">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredScraps.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="px-3 py-2.5 font-mono font-semibold text-slate-900">{s.sn}</td>
                  <td className="px-3 py-2.5">
                    {s.brand || '-'} · <span className="font-mono">{s.size || '-'}</span>
                  </td>
                  <td className="px-3 py-2.5 font-mono">
                    {s.lastUnit || '-'} / {s.lastVessel || '-'} / {s.lastPosition || '-'}
                  </td>
                  <td className="px-3 py-2.5 font-mono tabular-nums">{s.lastInstallDate || '-'}</td>
                  <td className="px-3 py-2.5 font-mono tabular-nums">{s.removeDate}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold">
                    {s.accumulatedLifetimeKm.toLocaleString()}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                    {s.treadRemaining ?? 0} mm
                  </td>
                  <td className="px-3 py-2.5">{s.damageClassification}</td>
                  <td className="px-3 py-2.5 max-w-[180px] truncate">{s.scrapReason}</td>
                  <td className="px-3 py-2.5">
                    <StatusLabel status={s.approvalStatus} />
                  </td>
                  {canApprove && (
                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedScrap(s);
                          setDamageClassification(s.damageClassification);
                          setScrapReason(s.scrapReason);
                          setPhotoEvidenceUrl(s.photoEvidenceUrl || '');
                        }}
                        className="text-emerald-700 hover:text-emerald-800 font-medium"
                      >
                        Review
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {selectedScrap && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-semibold text-slate-900">
              Review Scrap Record — {selectedScrap.sn}
            </h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Damage Classification
                </label>
                <input
                  value={damageClassification}
                  onChange={(e) => setDamageClassification(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Scrap Reason
                </label>
                <textarea
                  rows={2}
                  value={scrapReason}
                  onChange={(e) => setScrapReason(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Photo Evidence URL / Reference ID
                </label>
                <input
                  value={photoEvidenceUrl}
                  onChange={(e) => setPhotoEvidenceUrl(e.target.value)}
                  placeholder="https://... or Inspection Photo Ref"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedScrap(null)}
                className="px-3 py-2 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleApproval('Rejected')}
                className="px-3 py-2 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100"
              >
                Reject to Inspection
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleApproval('Approved')}
                className="px-4 py-2 text-xs font-medium text-white bg-rose-600 rounded-lg hover:bg-rose-700"
              >
                Approve Scrap
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

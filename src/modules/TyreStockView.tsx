import React, { useMemo, useState } from 'react';
import type { MasterTyre, TmsDataState, UserAccount } from '../types/tms';
import { updateStockStatus } from '../services/tmsService';
import { KpiStatCard, SearchInput, StatusLabel } from '../components/UiPrimitives';

interface TyreStockViewProps {
  data: TmsDataState;
  currentUser: UserAccount;
  canManageStock: boolean;
  onRefresh: () => Promise<void>;
}

export const TyreStockView: React.FC<TyreStockViewProps> = ({
  data,
  currentUser,
  canManageStock,
  onRefresh,
}) => {
  const [tab, setTab] = useState<'SPARE' | 'INSPECTION' | 'HOLD' | 'RESERVED' | 'NEW_STOCK' | 'HISTORY'>('SPARE');
  const [search, setSearch] = useState('');
  const [brandFilter, setBrandFilter] = useState('ALL');
  const [sizeFilter, setSizeFilter] = useState('ALL');
  const [updatingSn, setUpdatingSn] = useState('');

  const counts = useMemo(() => {
    return {
      spare: data.tyres.filter((t) => t.status === 'SPARE').length,
      newStock: data.tyres.filter((t) => t.status === 'NEW_STOCK').length,
      inspection: data.tyres.filter((t) => t.status === 'INSPECTION').length,
      hold: data.tyres.filter((t) => t.status === 'HOLD').length,
      reserved: data.tyres.filter((t) => t.status === 'RESERVED').length,
    };
  }, [data.tyres]);

  const filteredStock = useMemo(() => {
    const q = search.toLowerCase();
    return data.tyres.filter((t) => {
      if (tab !== 'HISTORY' && t.status !== tab) return false;
      if (brandFilter !== 'ALL' && t.brand !== brandFilter) return false;
      if (sizeFilter !== 'ALL' && t.size !== sizeFilter) return false;
      if (!q) return true;
      return (
        t.sn.toLowerCase().includes(q) ||
        t.brand.toLowerCase().includes(q) ||
        t.size.toLowerCase().includes(q) ||
        t.pattern.toLowerCase().includes(q)
      );
    });
  }, [data.tyres, tab, brandFilter, sizeFilter, search]);

  const filteredHistory = useMemo(() => {
    const q = search.toLowerCase();
    return data.stockMovements.filter((m) => {
      if (brandFilter !== 'ALL' && m.brand !== brandFilter) return false;
      if (sizeFilter !== 'ALL' && m.size !== sizeFilter) return false;
      if (!q) return true;
      return (
        m.sn.toLowerCase().includes(q) ||
        m.movementType.toLowerCase().includes(q) ||
        (m.remarks || '').toLowerCase().includes(q)
      );
    });
  }, [data.stockMovements, brandFilter, sizeFilter, search]);

  const handleStatusChange = async (
    tyre: MasterTyre,
    nextStatus: 'SPARE' | 'INSPECTION' | 'HOLD' | 'RESERVED',
  ) => {
    setUpdatingSn(tyre.sn);
    try {
      await updateStockStatus(tyre, nextStatus, `Status updated in Stock module`, currentUser);
      await onRefresh();
    } finally {
      setUpdatingSn('');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
        <KpiStatCard label="Available Spare" value={counts.spare} subtext="Eligible for install" accent="emerald" />
        <KpiStatCard label="New Stock" value={counts.newStock} subtext="Warehouse new inventory" />
        <KpiStatCard label="Inspection" value={counts.inspection} subtext="Awaiting casing check" accent="amber" />
        <KpiStatCard label="Hold" value={counts.hold} subtext="Blocked from installation" accent="amber" />
        <KpiStatCard label="Reserved" value={counts.reserved} subtext="Allocated to scheduled job" />
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit overflow-x-auto">
          {[
            { id: 'SPARE', label: `Available Stock (${counts.spare})` },
            { id: 'NEW_STOCK', label: `New Stock (${counts.newStock})` },
            { id: 'INSPECTION', label: `Inspection (${counts.inspection})` },
            { id: 'HOLD', label: `Hold (${counts.hold})` },
            { id: 'RESERVED', label: `Reserved (${counts.reserved})` },
            { id: 'HISTORY', label: 'Movement History' },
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

        <div className="flex flex-wrap items-center gap-2">
          <div className="w-56">
            <SearchInput value={search} onChange={setSearch} placeholder="Search SN..." />
          </div>
          <select
            value={brandFilter}
            onChange={(e) => setBrandFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">All Brands</option>
            {data.brands.map((b) => (
              <option key={b.id} value={b.name}>
                {b.name}
              </option>
            ))}
          </select>
          <select
            value={sizeFilter}
            onChange={(e) => setSizeFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">All Sizes</option>
            {data.sizes.map((s) => (
              <option key={s.id} value={s.sizeCode}>
                {s.sizeCode}
              </option>
            ))}
          </select>
        </div>
      </div>

      {tab !== 'HISTORY' ? (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left font-medium px-4 py-2.5">SN</th>
                  <th className="text-left font-medium px-4 py-2.5">Brand</th>
                  <th className="text-left font-medium px-4 py-2.5">Size</th>
                  <th className="text-left font-medium px-4 py-2.5">Pattern</th>
                  <th className="text-right font-medium px-4 py-2.5">Tread (mm)</th>
                  <th className="text-right font-medium px-4 py-2.5">Worn %</th>
                  <th className="text-right font-medium px-4 py-2.5">Accumulated KM</th>
                  <th className="text-left font-medium px-4 py-2.5">Status</th>
                  {canManageStock && <th className="text-right font-medium px-4 py-2.5">Controls</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStock.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                      No tyres in {tab.replace(/_/g, ' ')} category.
                    </td>
                  </tr>
                ) : (
                  filteredStock.map((t) => (
                    <tr key={t.sn} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">{t.sn}</td>
                      <td className="px-4 py-2.5">{t.brand}</td>
                      <td className="px-4 py-2.5 font-mono">{t.size}</td>
                      <td className="px-4 py-2.5">{t.pattern}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                        {t.currentTreadDepth ?? t.otd} / {t.otd}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                        {t.wornPct ?? 0}%
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                        {t.accumulatedLifetimeKm.toLocaleString()} KM
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusLabel status={t.status} />
                      </td>
                      {canManageStock && (
                        <td className="px-4 py-2.5 text-right space-x-2 whitespace-nowrap">
                          {t.status !== 'SPARE' && t.status !== 'NEW_STOCK' && (
                            <button
                              type="button"
                              disabled={updatingSn === t.sn}
                              onClick={() => handleStatusChange(t, 'SPARE')}
                              className="text-emerald-700 hover:text-emerald-800 font-medium"
                            >
                              Approve Spare
                            </button>
                          )}
                          {t.status === 'SPARE' && (
                            <>
                              <button
                                type="button"
                                disabled={updatingSn === t.sn}
                                onClick={() => handleStatusChange(t, 'RESERVED')}
                                className="text-sky-700 hover:text-sky-800 font-medium"
                              >
                                Reserve
                              </button>
                              <button
                                type="button"
                                disabled={updatingSn === t.sn}
                                onClick={() => handleStatusChange(t, 'HOLD')}
                                className="text-amber-700 hover:text-amber-800 font-medium"
                              >
                                Hold
                              </button>
                            </>
                          )}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left font-medium px-4 py-2.5">Date</th>
                  <th className="text-left font-medium px-4 py-2.5">SN</th>
                  <th className="text-left font-medium px-4 py-2.5">Movement</th>
                  <th className="text-left font-medium px-4 py-2.5">Transition</th>
                  <th className="text-left font-medium px-4 py-2.5">Reference</th>
                  <th className="text-left font-medium px-4 py-2.5">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredHistory.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono tabular-nums text-slate-600">
                      {m.movementDate}
                    </td>
                    <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">{m.sn}</td>
                    <td className="px-4 py-2.5">{m.movementType}</td>
                    <td className="px-4 py-2.5 font-mono">
                      {m.fromStatus || '-'} → <span className="text-emerald-700">{m.toStatus}</span>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-600">{m.referenceNo || '-'}</td>
                    <td className="px-4 py-2.5 text-slate-600">{m.remarks || '-'}</td>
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

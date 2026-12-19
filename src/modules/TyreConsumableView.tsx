import React, { useMemo, useState } from 'react';
import { PackagePlus } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { TmsDataState, UserAccount } from '../types/tms';
import { executeNewTyreReceiving } from '../services/tmsService';
import { KpiStatCard, SearchInput, StatusLabel } from '../components/UiPrimitives';

interface TyreConsumableViewProps {
  data: TmsDataState;
  currentUser: UserAccount;
  canManageStock: boolean;
  onRefresh: () => Promise<void>;
}

export const TyreConsumableView: React.FC<TyreConsumableViewProps> = ({
  data,
  currentUser,
  canManageStock,
  onRefresh,
}) => {
  const [tab, setTab] = useState<'balance' | 'receiving' | 'consumption' | 'analysis'>('balance');
  const [search, setSearch] = useState('');
  const [showReceiveForm, setShowReceiveForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Receiving form
  const [receiveNo, setReceiveNo] = useState('');
  const [receiveDate, setReceiveDate] = useState(new Date().toISOString().slice(0, 10));
  const [supplier, setSupplier] = useState('');
  const [poNumber, setPoNumber] = useState('');
  const [brand, setBrand] = useState(data.brands[0]?.name || 'Bridgestone');
  const [size, setSize] = useState(data.sizes[0]?.sizeCode || '12.00R24');
  const [pattern, setPattern] = useState('M840');
  const [otd, setOtd] = useState(24);
  const [unitCost, setUnitCost] = useState(900);
  const [snListText, setSnListText] = useState('');
  const [remarks, setRemarks] = useState('');

  const newStockTyres = useMemo(
    () => data.tyres.filter((t) => t.status === 'NEW_STOCK'),
    [data.tyres],
  );

  const stockBalanceSummary = useMemo(() => {
    const map = new Map<
      string,
      { brand: string; size: string; received: number; consumed: number; balance: number; valueUsd: number }
    >();
    for (const r of data.receivings) {
      const k = `${r.brand}__${r.size}`;
      const curr = map.get(k) || {
        brand: r.brand,
        size: r.size,
        received: 0,
        consumed: 0,
        balance: 0,
        valueUsd: 0,
      };
      curr.received += r.qtyReceived;
      map.set(k, curr);
    }
    for (const c of data.consumptions) {
      const k = `${c.brand}__${c.size}`;
      const curr = map.get(k) || {
        brand: c.brand,
        size: c.size,
        received: 0,
        consumed: 0,
        balance: 0,
        valueUsd: 0,
      };
      curr.consumed += 1;
      map.set(k, curr);
    }
    for (const t of newStockTyres) {
      const k = `${t.brand}__${t.size}`;
      const curr = map.get(k) || {
        brand: t.brand,
        size: t.size,
        received: 0,
        consumed: 0,
        balance: 0,
        valueUsd: 0,
      };
      curr.balance += 1;
      curr.valueUsd += t.unitCost || 0;
      map.set(k, curr);
    }
    return Array.from(map.values());
  }, [data.receivings, data.consumptions, newStockTyres]);

  const monthlyAnalysis = useMemo(() => {
    const map = new Map<string, { month: string; qty: number; cost: number }>();
    for (const c of data.consumptions) {
      const m = c.monthKey || c.consumptionDate.slice(0, 7);
      const curr = map.get(m) || { month: m, qty: 0, cost: 0 };
      curr.qty += 1;
      curr.cost += c.unitCost || 0;
      map.set(m, curr);
    }
    return Array.from(map.values()).sort((a, b) => a.month.localeCompare(b.month));
  }, [data.consumptions]);

  const currentMonthKey = new Date().toISOString().slice(0, 7);
  const currentMonthConsumption = data.consumptions.filter(
    (c) => c.monthKey === currentMonthKey,
  ).length;
  const totalBalanceValue = newStockTyres.reduce((sum, t) => sum + (t.unitCost || 0), 0);

  const handleReceive = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const serialNumbers = snListText
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    setSaving(true);
    try {
      await executeNewTyreReceiving(
        {
          receiveNo: receiveNo || `GRN-${Date.now().toString().slice(-6)}`,
          receiveDate,
          supplier,
          poNumber,
          brand,
          size,
          pattern,
          otd,
          unitCost,
          serialNumbers,
          remarks,
        },
        data.tyres,
        currentUser,
      );
      await onRefresh();
      setShowReceiveForm(false);
      setSnListText('');
      setReceiveNo('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to receive tyres');
    } finally {
      setSaving(false);
    }
  };

  const q = search.toLowerCase();

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiStatCard
          label="New Tyre Stock Balance"
          value={newStockTyres.length}
          subtext={`$${totalBalanceValue.toLocaleString()} inventory value`}
          accent="emerald"
        />
        <KpiStatCard
          label="New Tyres Received"
          value={data.receivings.reduce((s, r) => s + r.qtyReceived, 0)}
          subtext={`${data.receivings.length} GRN batches`}
        />
        <KpiStatCard
          label="This Month Consumption"
          value={currentMonthConsumption}
          subtext="Auto-logged on New Tyre install"
        />
        <KpiStatCard
          label="Total New Consumption"
          value={data.consumptions.length}
          subtext="Cumulative new tyres issued"
        />
      </div>

      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit overflow-x-auto">
          {[
            { id: 'balance', label: 'Stock Balance' },
            { id: 'receiving', label: 'New Tyre Receiving' },
            { id: 'consumption', label: 'New Tyre Consumption' },
            { id: 'analysis', label: 'Monthly & Brand Analysis' },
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

        <div className="flex items-center gap-2">
          <div className="w-64">
            <SearchInput value={search} onChange={setSearch} placeholder="Search SN, brand, size, PO..." />
          </div>
          {canManageStock && (
            <button
              type="button"
              onClick={() => {
                setError('');
                setShowReceiveForm(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 whitespace-nowrap"
            >
              <PackagePlus className="w-4 h-4" />
              Receive New Tyres
            </button>
          )}
        </div>
      </div>

      {tab === 'balance' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">
                Stock Balance Summary by Brand & Size
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="text-left font-medium px-4 py-2.5">Brand</th>
                    <th className="text-left font-medium px-4 py-2.5">Size</th>
                    <th className="text-right font-medium px-4 py-2.5">Total Received</th>
                    <th className="text-right font-medium px-4 py-2.5">Consumed (Installed)</th>
                    <th className="text-right font-medium px-4 py-2.5">Current Balance</th>
                    <th className="text-right font-medium px-4 py-2.5">Est. Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stockBalanceSummary.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                        No consumable stock summary yet.
                      </td>
                    </tr>
                  ) : (
                    stockBalanceSummary
                      .filter(
                        (r) =>
                          r.brand.toLowerCase().includes(q) || r.size.toLowerCase().includes(q),
                      )
                      .map((r) => (
                        <tr key={`${r.brand}-${r.size}`} className="hover:bg-slate-50">
                          <td className="px-4 py-2.5 font-medium text-slate-900">{r.brand}</td>
                          <td className="px-4 py-2.5 font-mono text-slate-700">{r.size}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">{r.received}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-amber-700">
                            {r.consumed}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-emerald-700">
                            {r.balance}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                            ${r.valueUsd.toLocaleString()}
                          </td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">
                Available New Tyre Serial Numbers ({newStockTyres.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="text-left font-medium px-4 py-2.5">Serial Number</th>
                    <th className="text-left font-medium px-4 py-2.5">Brand</th>
                    <th className="text-left font-medium px-4 py-2.5">Size</th>
                    <th className="text-left font-medium px-4 py-2.5">Pattern</th>
                    <th className="text-right font-medium px-4 py-2.5">OTD (mm)</th>
                    <th className="text-right font-medium px-4 py-2.5">Unit Cost</th>
                    <th className="text-left font-medium px-4 py-2.5">Received Date</th>
                    <th className="text-left font-medium px-4 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {newStockTyres
                    .filter(
                      (t) =>
                        t.sn.toLowerCase().includes(q) ||
                        t.brand.toLowerCase().includes(q) ||
                        t.size.toLowerCase().includes(q),
                    )
                    .map((t) => (
                      <tr key={t.sn} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">{t.sn}</td>
                        <td className="px-4 py-2.5">{t.brand}</td>
                        <td className="px-4 py-2.5 font-mono">{t.size}</td>
                        <td className="px-4 py-2.5">{t.pattern}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">{t.otd}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                          ${(t.unitCost || 0).toLocaleString()}
                        </td>
                        <td className="px-4 py-2.5 font-mono tabular-nums text-slate-600">
                          {t.receivedDate || '-'}
                        </td>
                        <td className="px-4 py-2.5">
                          <StatusLabel status={t.status} />
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'receiving' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left font-medium px-4 py-2.5">GRN / Receive No</th>
                  <th className="text-left font-medium px-4 py-2.5">Date</th>
                  <th className="text-left font-medium px-4 py-2.5">PO Number</th>
                  <th className="text-left font-medium px-4 py-2.5">Supplier</th>
                  <th className="text-left font-medium px-4 py-2.5">Brand / Size</th>
                  <th className="text-right font-medium px-4 py-2.5">Qty</th>
                  <th className="text-left font-medium px-4 py-2.5">Serial Numbers</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.receivings
                  .filter(
                    (r) =>
                      r.receiveNo.toLowerCase().includes(q) ||
                      r.brand.toLowerCase().includes(q) ||
                      (r.poNumber || '').toLowerCase().includes(q),
                  )
                  .map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">
                        {r.receiveNo}
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums">{r.receiveDate}</td>
                      <td className="px-4 py-2.5 font-mono">{r.poNumber || '-'}</td>
                      <td className="px-4 py-2.5">{r.supplier || '-'}</td>
                      <td className="px-4 py-2.5">
                        {r.brand} · <span className="font-mono">{r.size}</span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold">
                        {r.qtyReceived}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-slate-600 max-w-xs truncate">
                        {(r.serialNumbers || []).join(', ')}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'consumption' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left font-medium px-4 py-2.5">Date</th>
                  <th className="text-left font-medium px-4 py-2.5">Month</th>
                  <th className="text-left font-medium px-4 py-2.5">Serial Number</th>
                  <th className="text-left font-medium px-4 py-2.5">Brand</th>
                  <th className="text-left font-medium px-4 py-2.5">Size</th>
                  <th className="text-left font-medium px-4 py-2.5">Installed Unit / Pos</th>
                  <th className="text-right font-medium px-4 py-2.5">KM at Install</th>
                  <th className="text-right font-medium px-4 py-2.5">Unit Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.consumptions
                  .filter(
                    (c) =>
                      c.sn.toLowerCase().includes(q) ||
                      c.brand.toLowerCase().includes(q) ||
                      c.unitNo.toLowerCase().includes(q),
                  )
                  .map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono tabular-nums">{c.consumptionDate}</td>
                      <td className="px-4 py-2.5 font-mono text-slate-600">{c.monthKey}</td>
                      <td className="px-4 py-2.5 font-mono font-semibold text-emerald-700">{c.sn}</td>
                      <td className="px-4 py-2.5">{c.brand}</td>
                      <td className="px-4 py-2.5 font-mono">{c.size}</td>
                      <td className="px-4 py-2.5 font-mono">
                        {c.unitNo} · {c.componentNo} {c.posCode}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                        {(c.kmAtInstall || 0).toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                        ${(c.unitCost || 0).toLocaleString()}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'analysis' && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">
            Monthly New Tyre Consumption Trend
          </h3>
          <div className="h-72">
            {monthlyAnalysis.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyAnalysis}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Bar dataKey="qty" name="New Tyres Consumed" fill="#16a34a" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No monthly consumption records yet.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal: New Tyre Receiving */}
      {showReceiveForm && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleReceive}
            className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900">
              Receive New Tyres into Warehouse Stock
            </h3>
            {error && (
              <div className="bg-rose-50 border border-rose-200 text-rose-800 px-3 py-2 rounded-md text-xs">
                {error}
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">GRN / Receive No</label>
                <input
                  value={receiveNo}
                  onChange={(e) => setReceiveNo(e.target.value)}
                  placeholder="Auto if empty"
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-md font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Receive Date</label>
                <input
                  type="date"
                  required
                  value={receiveDate}
                  onChange={(e) => setReceiveDate(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Supplier</label>
                <input
                  value={supplier}
                  onChange={(e) => setSupplier(e.target.value)}
                  placeholder="e.g. Bridgestone Mining"
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">PO Number</label>
                <input
                  value={poNumber}
                  onChange={(e) => setPoNumber(e.target.value)}
                  placeholder="e.g. PO-2026-088"
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-md font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Brand</label>
                <select
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                >
                  {data.brands.map((b) => (
                    <option key={b.id} value={b.name}>
                      {b.name}
                    </option>
                  ))}
                  {data.brands.length === 0 && <option value="Bridgestone">Bridgestone</option>}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Tyre Size</label>
                <select
                  value={size}
                  onChange={(e) => {
                    setSize(e.target.value);
                    const s = data.sizes.find((sz) => sz.sizeCode === e.target.value);
                    if (s) setOtd(s.nominalOtd);
                  }}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                >
                  {data.sizes.map((s) => (
                    <option key={s.id} value={s.sizeCode}>
                      {s.sizeCode}
                    </option>
                  ))}
                  {data.sizes.length === 0 && <option value="12.00R24">12.00R24</option>}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Pattern</label>
                <input
                  required
                  value={pattern}
                  onChange={(e) => setPattern(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  OTD (mm) / Unit Cost ($)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={1}
                    required
                    value={otd}
                    onChange={(e) => setOtd(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md font-mono"
                  />
                  <input
                    type="number"
                    min={0}
                    value={unitCost}
                    onChange={(e) => setUnitCost(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md font-mono"
                  />
                </div>
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Serial Numbers (comma or newline separated)
                </label>
                <textarea
                  required
                  rows={3}
                  value={snListText}
                  onChange={(e) => setSnListText(e.target.value)}
                  placeholder="BS26-1001, BS26-1002, BS26-1003"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md font-mono"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">Remarks</label>
                <input
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-md"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowReceiveForm(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
              >
                {saving ? 'Receiving...' : 'Confirm Receiving'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

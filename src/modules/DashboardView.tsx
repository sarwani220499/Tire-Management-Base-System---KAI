import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { TmsDataState } from '../types/tms';
import {
  aggregateLifetimeByKey,
  computeSegmentsWithLiveKm,
  computeTyreLifetimes,
} from '../utils/lifetimeEngine';
import { KpiStatCard, StatusLabel } from '../components/UiPrimitives';

interface DashboardViewProps {
  data: TmsDataState;
  onNavigate: (section: 'remove_install' | 'unit_population' | 'tyre_running' | 'tyre_consumable') => void;
  onSeedFleet?: () => Promise<void>;
  seeding?: boolean;
  canManageFleet: boolean;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  data,
  onNavigate,
  onSeedFleet,
  seeding,
  canManageFleet,
}) => {
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [unitFilter, setUnitFilter] = useState('ALL');
  const [vesselFilter, setVesselFilter] = useState('ALL');
  const [brandFilter, setBrandFilter] = useState('ALL');
  const [sizeFilter, setSizeFilter] = useState('ALL');
  const [posFilter, setPosFilter] = useState('ALL');

  const computedSegments = useMemo(
    () => computeSegmentsWithLiveKm(data.segments, data.units, data.sets),
    [data.segments, data.units, data.sets],
  );

  const filteredTyres = useMemo(() => {
    return data.tyres.filter((t) => {
      if (unitFilter !== 'ALL' && t.currentUnitNo !== unitFilter) return false;
      if (vesselFilter !== 'ALL' && t.currentComponentNo !== vesselFilter) return false;
      if (brandFilter !== 'ALL' && t.brand !== brandFilter) return false;
      if (sizeFilter !== 'ALL' && t.size !== sizeFilter) return false;
      if (posFilter !== 'ALL' && t.currentPosCode !== posFilter) return false;
      return true;
    });
  }, [data.tyres, unitFilter, vesselFilter, brandFilter, sizeFilter, posFilter]);

  const filteredSegments = useMemo(() => {
    return computedSegments.filter((s) => {
      if (dateFrom && s.startDate < dateFrom) return false;
      if (dateTo && s.startDate > dateTo) return false;
      if (unitFilter !== 'ALL' && s.unitNo !== unitFilter) return false;
      if (vesselFilter !== 'ALL' && s.componentNo !== vesselFilter) return false;
      if (brandFilter !== 'ALL' && s.brand !== brandFilter) return false;
      if (sizeFilter !== 'ALL' && s.size !== sizeFilter) return false;
      if (posFilter !== 'ALL' && s.posCode !== posFilter) return false;
      return true;
    });
  }, [computedSegments, dateFrom, dateTo, unitFilter, vesselFilter, brandFilter, sizeFilter, posFilter]);

  const filteredTransactions = useMemo(() => {
    return data.transactions.filter((tx) => {
      if (dateFrom && tx.txDate < dateFrom) return false;
      if (dateTo && tx.txDate > dateTo) return false;
      if (unitFilter !== 'ALL' && tx.unitNo !== unitFilter) return false;
      if (vesselFilter !== 'ALL' && tx.componentNo !== vesselFilter) return false;
      if (brandFilter !== 'ALL' && tx.installBrand !== brandFilter && tx.removeBrand !== brandFilter) return false;
      if (sizeFilter !== 'ALL' && tx.installSize !== sizeFilter && tx.removeSize !== sizeFilter) return false;
      if (posFilter !== 'ALL' && tx.posCode !== posFilter) return false;
      return true;
    });
  }, [data.transactions, dateFrom, dateTo, unitFilter, vesselFilter, brandFilter, sizeFilter, posFilter]);

  const filteredConsumptions = useMemo(() => {
    return data.consumptions.filter((c) => {
      if (dateFrom && c.consumptionDate < dateFrom) return false;
      if (dateTo && c.consumptionDate > dateTo) return false;
      if (unitFilter !== 'ALL' && c.unitNo !== unitFilter) return false;
      if (vesselFilter !== 'ALL' && c.componentNo !== vesselFilter) return false;
      if (brandFilter !== 'ALL' && c.brand !== brandFilter) return false;
      if (sizeFilter !== 'ALL' && c.size !== sizeFilter) return false;
      if (posFilter !== 'ALL' && c.posCode !== posFilter) return false;
      return true;
    });
  }, [data.consumptions, dateFrom, dateTo, unitFilter, vesselFilter, brandFilter, sizeFilter, posFilter]);

  const tyreLifetimes = useMemo(
    () => computeTyreLifetimes(filteredTyres, filteredSegments),
    [filteredTyres, filteredSegments],
  );

  const kpis = useMemo(() => {
    const total = filteredTyres.length;
    const running = filteredTyres.filter((t) => t.status === 'RUNNING').length;
    const newStock = filteredTyres.filter((t) => t.status === 'NEW_STOCK').length;
    const spare = filteredTyres.filter((t) => t.status === 'SPARE').length;
    const repair = filteredTyres.filter((t) => t.status === 'REPAIR').length;
    const scrap = filteredTyres.filter((t) => t.status === 'SCRAP').length;

    const currentMonth = new Date().toISOString().slice(0, 7);
    const monthlyConsumption = filteredConsumptions.filter((c) => c.monthKey === currentMonth).length;
    const totalInstalledSlots = data.positions.filter((p) => p.isActive).length;

    const validLifetimes = tyreLifetimes.filter((l) => l.totalAccumulatedKm > 0);
    const avgLifetime =
      validLifetimes.length > 0
        ? Math.round(
            validLifetimes.reduce((sum, l) => sum + l.totalAccumulatedKm, 0) /
              validLifetimes.length,
          )
        : 0;
    const scrapRatio = total > 0 ? ((scrap / total) * 100).toFixed(1) : '0.0';

    return {
      total,
      running,
      newStock,
      spare,
      repair,
      scrap,
      monthlyConsumption,
      totalInstalledSlots,
      txCount: filteredTransactions.length,
      avgLifetime,
      scrapRatio,
    };
  }, [filteredTyres, filteredConsumptions, data.positions, tyreLifetimes, filteredTransactions]);

  const lifetimeByComponent = useMemo(
    () => aggregateLifetimeByKey(filteredSegments, (s) => s.componentType || 'PM'),
    [filteredSegments],
  );

  const lifetimeByPos = useMemo(
    () => aggregateLifetimeByKey(filteredSegments, (s) => s.posCode).slice(0, 12),
    [filteredSegments],
  );

  const brandPerformance = useMemo(
    () => aggregateLifetimeByKey(filteredSegments, (s) => s.brand || 'Unknown'),
    [filteredSegments],
  );

  const sizePerformance = useMemo(
    () => aggregateLifetimeByKey(filteredSegments, (s) => s.size || 'Unknown'),
    [filteredSegments],
  );

  const monthlyTrend = useMemo(() => {
    const map = new Map<string, { month: string; newConsumed: number; swaps: number }>();
    for (const c of filteredConsumptions) {
      const m = c.monthKey || c.consumptionDate.slice(0, 7);
      const curr = map.get(m) || { month: m, newConsumed: 0, swaps: 0 };
      curr.newConsumed += 1;
      map.set(m, curr);
    }
    for (const tx of filteredTransactions) {
      const m = tx.txDate.slice(0, 7);
      const curr = map.get(m) || { month: m, newConsumed: 0, swaps: 0 };
      curr.swaps += 1;
      map.set(m, curr);
    }
    return Array.from(map.values()).sort((a, b) => a.month.localeCompare(b.month));
  }, [filteredConsumptions, filteredTransactions]);

  const scrapReasonData = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of data.scraps) {
      if (brandFilter !== 'ALL' && s.brand !== brandFilter) continue;
      if (sizeFilter !== 'ALL' && s.size !== sizeFilter) continue;
      const reason = s.damageClassification || 'Unspecified';
      map.set(reason, (map.get(reason) || 0) + 1);
    }
    return Array.from(map.entries()).map(([reason, count]) => ({ reason, count }));
  }, [data.scraps, brandFilter, sizeFilter]);

  const allPositionOptions = useMemo(() => {
    const set = new Set(data.positions.map((p) => p.posCode));
    return Array.from(set).sort((a, b) => {
      const na = parseInt(a.replace(/\D/g, ''), 10) || 0;
      const nb = parseInt(b.replace(/\D/g, ''), 10) || 0;
      return na - nb;
    });
  }, [data.positions]);

  const isDatabaseEmpty =
    data.units.length === 0 && data.tyres.length === 0 && data.brands.length === 0;

  return (
    <div className="space-y-6">
      {/* Header Branded Dashboard */}
      <div className="bg-white border border-slate-200 rounded-lg px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <img
            src="/assets/aistudio/16708313701934769148_13889839.jpg"
            alt="PT. Karunia Armada Indonesia"
            className="h-11 w-auto object-contain shrink-0"
          />
          <div className="h-9 w-px bg-slate-200 hidden sm:block" />
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900 font-display truncate">
              Dashboard Tire Maintenance (TMS)
            </h2>
            <p className="text-xs text-slate-500 truncate">
              Divisi Hauling PT. Karunia Armada Indonesia · Ringkasan Operasional Ban &amp; Armada
            </p>
          </div>
        </div>
        <div className="text-xs text-slate-500 sm:text-right shrink-0">
          <div className="font-medium text-slate-800 font-mono tabular-nums">
            {data.units.length} PM · {data.vessels.length} Vessel/Dolly
          </div>
          <div>Terakhir disinkronkan dari database</div>
        </div>
      </div>

      {isDatabaseEmpty && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900">
              Database Armada Siap Digunakan
            </h2>
            <p className="text-xs text-slate-600 max-w-2xl">
              Belum ada data Prime Mover, Vessel, maupun nomor seri (SN) ban yang terdaftar. Anda dapat memuat contoh armada hauling tambang (PM-401, PM-402, V1-101, DL-201, V2-301) untuk mencoba seluruh alur kerja, atau mendaftarkan armada sendiri melalui menu Master Data dan Unit Population.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {canManageFleet && onSeedFleet && (
              <button
                type="button"
                disabled={seeding}
                onClick={onSeedFleet}
                className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                {seeding ? 'Memuat Data Armada...' : 'Muat Contoh Armada Hauling'}
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('unit_population')}
              className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              Buka Unit Population
            </button>
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4">
        <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Dari Tanggal</label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white text-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Sampai Tanggal</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white text-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Unit (PM)</label>
            <select
              value={unitFilter}
              onChange={(e) => setUnitFilter(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white text-slate-900"
            >
              <option value="ALL">Semua Unit</option>
              {data.units.map((u) => (
                <option key={u.id} value={u.unitNo}>
                  {u.unitNo}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Vessel / Komponen</label>
            <select
              value={vesselFilter}
              onChange={(e) => setVesselFilter(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white text-slate-900"
            >
              <option value="ALL">Semua Komponen</option>
              {data.units.map((u) => (
                <option key={u.id} value={u.unitNo}>
                  {u.unitNo} (PM)
                </option>
              ))}
              {data.vessels.map((v) => (
                <option key={v.id} value={v.vesselNo}>
                  {v.vesselNo} ({v.componentType})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Merek</label>
            <select
              value={brandFilter}
              onChange={(e) => setBrandFilter(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white text-slate-900"
            >
              <option value="ALL">Semua Merek</option>
              {data.brands.map((b) => (
                <option key={b.id} value={b.name}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Ukuran Ban</label>
            <select
              value={sizeFilter}
              onChange={(e) => setSizeFilter(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white text-slate-900"
            >
              <option value="ALL">Semua Ukuran</option>
              {data.sizes.map((s) => (
                <option key={s.id} value={s.sizeCode}>
                  {s.sizeCode}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Posisi</label>
            <select
              value={posFilter}
              onChange={(e) => setPosFilter(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white text-slate-900"
            >
              <option value="ALL">Semua Posisi</option>
              {allPositionOptions.map((pos) => (
                <option key={pos} value={pos}>
                  {pos}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <KpiStatCard
          label="Total Populasi Ban"
          value={kpis.total}
          subtext={`${kpis.totalInstalledSlots} posisi armada terdaftar`}
        />
        <KpiStatCard
          label="Ban Beroperasi"
          value={kpis.running}
          subtext="Aktif di PM / V1 / DL / V2"
          accent="emerald"
        />
        <KpiStatCard
          label="Stok Ban Baru"
          value={kpis.newStock}
          subtext={`${kpis.monthlyConsumption} terpakai bulan ini`}
        />
        <KpiStatCard
          label="Stok Ban Cadangan"
          value={kpis.spare}
          subtext="Siap dipasang ke unit"
          accent="emerald"
        />
        <KpiStatCard
          label="Rata-Rata Umur Ban"
          value={`${kpis.avgLifetime.toLocaleString()} KM`}
          subtext="Akumulasi seluruh segmen"
        />
      </div>

      {/* Secondary KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <KpiStatCard
          label="Antrean Perbaikan Ban"
          value={kpis.repair}
          subtext="Menunggu & proses bengkel"
          accent="amber"
        />
        <KpiStatCard
          label="Jumlah Ban Afkir (Scrap)"
          value={kpis.scrap}
          subtext={`Rasio Scrap ${kpis.scrapRatio}%`}
          accent="rose"
        />
        <KpiStatCard
          label="Aktivitas Bongkar & Pasang"
          value={kpis.txCount}
          subtext="Total transaksi operasional"
        />
        <KpiStatCard
          label="Total Pemakaian Ban Baru"
          value={filteredConsumptions.length}
          subtext="Tercatat otomatis dari pasang baru"
        />
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Tren Konsumsi &amp; Penggantian Bulanan
              </h3>
              <p className="text-xs text-slate-500">
                Pemakaian ban baru dibandingkan total transaksi Remove &amp; Install
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('tyre_consumable')}
              className="text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
            >
              Lihat Konsumsi
            </button>
          </div>
          <div className="h-64">
            {monthlyTrend.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={monthlyTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} allowDecimals={false} />
                  <Tooltip />
                  <Line
                    type="monotone"
                    dataKey="newConsumed"
                    name="Ban Baru Terpakai"
                    stroke="#16a34a"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="swaps"
                    name="Remove & Install"
                    stroke="#0f1f38"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                Belum ada data tren bulanan yang sesuai filter
              </div>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Rata-Rata Umur Ban per Komponen (PM / V1 / DL / V2)
              </h3>
              <p className="text-xs text-slate-500">
                Rata-rata kilometer tempuh berdasarkan pembacaan odometer Prime Mover
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('tyre_running')}
              className="text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
            >
              Monitor Beroperasi
            </button>
          </div>
          <div className="h-64">
            {lifetimeByComponent.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={lifetimeByComponent}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="key" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip formatter={(v) => `${Number(v ?? 0).toLocaleString()} KM`} />
                  <Bar dataKey="avgLifetimeKm" name="Rata-Rata Umur (KM)" fill="#16a34a" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                Belum ada data umur segmen ban
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Performa Merek (Rata-Rata KM)</h3>
            <p className="text-xs text-slate-500">Rata-rata umur segmen berdasarkan merek ban</p>
          </div>
          <div className="h-56">
            {brandPerformance.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={brandPerformance} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis type="category" dataKey="key" width={85} tick={{ fontSize: 11, fill: '#334155' }} />
                  <Tooltip formatter={(v) => `${Number(v ?? 0).toLocaleString()} KM`} />
                  <Bar dataKey="avgLifetimeKm" name="Rata-Rata Umur (KM)" fill="#0f1f38" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                Belum ada data umur per merek
              </div>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Umur Ban per Posisi (POS)</h3>
            <p className="text-xs text-slate-500">Rata-rata KM pada setiap posisi roda</p>
          </div>
          <div className="h-56">
            {lifetimeByPos.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={lifetimeByPos}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="key" tick={{ fontSize: 10, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip formatter={(v) => `${Number(v ?? 0).toLocaleString()} KM`} />
                  <Bar dataKey="avgLifetimeKm" name="Rata-Rata Umur (KM)" fill="#16a34a" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                Belum ada data posisi roda
              </div>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Analisis Alasan Afkir (Scrap)</h3>
            <p className="text-xs text-slate-500">Ban afkir berdasarkan klasifikasi kerusakan</p>
          </div>
          <div className="h-56">
            {scrapReasonData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={scrapReasonData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="reason" tick={{ fontSize: 10, fill: '#64748b' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Jumlah Afkir" radius={[4, 4, 0, 0]}>
                    {scrapReasonData.map((_, i) => (
                      <Cell key={i} fill={i % 2 === 0 ? '#dc2626' : '#f59e0b'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                Belum ada catatan ban afkir (scrap)
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Tyre Size Performance + Recent Remove & Install Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Performa Ukuran Ban</h3>
            <span className="text-xs text-slate-500">{sizePerformance.length} ukuran dipantau</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left font-medium px-4 py-2.5">Ukuran Ban</th>
                  <th className="text-right font-medium px-4 py-2.5">Segmen</th>
                  <th className="text-right font-medium px-4 py-2.5">Rata-Rata Umur</th>
                  <th className="text-right font-medium px-4 py-2.5">Total KM</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sizePerformance.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-slate-400">
                      Belum ada catatan performa ukuran ban.
                    </td>
                  </tr>
                ) : (
                  sizePerformance.map((row) => (
                    <tr key={row.key} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-medium text-slate-900">{row.key}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                        {row.segments}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-emerald-700 font-medium">
                        {row.avgLifetimeKm.toLocaleString()} KM
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                        {row.totalLifetimeKm.toLocaleString()} KM
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Aktivitas Remove &amp; Install Terbaru</h3>
            <button
              type="button"
              onClick={() => onNavigate('remove_install')}
              className="text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
            >
              Buka Modul
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left font-medium px-4 py-2.5">Tanggal</th>
                  <th className="text-left font-medium px-4 py-2.5">Unit / Posisi</th>
                  <th className="text-left font-medium px-4 py-2.5">SN Pasang</th>
                  <th className="text-left font-medium px-4 py-2.5">SN Lepas</th>
                  <th className="text-left font-medium px-4 py-2.5">Tujuan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTransactions.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                      Belum ada transaksi Remove &amp; Install yang tercatat.
                    </td>
                  </tr>
                ) : (
                  filteredTransactions.slice(0, 6).map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono tabular-nums text-slate-600">
                        {tx.txDate}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-900">
                        {tx.unitNo} · {tx.componentNo} {tx.posCode}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-emerald-700">
                        {tx.installSn || '-'}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-slate-700">
                        {tx.removeSn || '-'}
                      </td>
                      <td className="px-4 py-2.5">
                        {tx.removeDestination ? (
                          <StatusLabel status={tx.removeDestination} />
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Gauge,
  Plus,
  X,
} from 'lucide-react';
import type { MasterUnit, PmMeterLog, TmsDataState, UserAccount } from '../types/tms';
import { updatePmMeterReading } from '../services/tmsService';
import { resolveCurrentPmKmForComponent } from '../utils/lifetimeEngine';
import { exportUnitKmExcel } from '../utils/unitKmImport';
import { KpiStatCard, SearchInput, StatusLabel } from '../components/UiPrimitives';
import { UnitKmImportModal } from '../components/UnitKmImportModal';

interface UpdateKmUnitViewProps {
  data: TmsDataState;
  currentUser: UserAccount;
  canOperate: boolean;
  onRefresh: () => Promise<void>;
  onNavigate?: (section: 'tyre_running') => void;
}

export const UpdateKmUnitView: React.FC<UpdateKmUnitViewProps> = ({
  data,
  currentUser,
  canOperate,
  onRefresh,
  onNavigate,
}) => {
  const [tab, setTab] = useState<'units' | 'history'>('units');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [historyUnitFilter, setHistoryUnitFilter] = useState('ALL');
  const [showImportModal, setShowImportModal] = useState(false);
  const [editingUnit, setEditingUnit] = useState<MasterUnit | null>(null);
  const [newKm, setNewKm] = useState(0);
  const [newHm, setNewHm] = useState(0);
  const [logDate, setLogDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [allowCorrection, setAllowCorrection] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [modalError, setModalError] = useState('');

  // Count how many RUNNING tyres (on PM and attached V1/DL/V2) are governed by each PM's KM
  const runningCountByPmId = useMemo(() => {
    const map = new Map<string, number>();
    const pmIdByUnitNo = new Map(data.units.map((u) => [u.unitNo, u.id]));
    for (const t of data.tyres) {
      if (t.status !== 'RUNNING') continue;
      const { pmNo } = resolveCurrentPmKmForComponent(
        t.currentComponentId || '',
        t.currentComponentType,
        t.currentUnitNo || '',
        data.units,
        data.sets,
      );
      if (!pmNo) continue;
      const pmId = pmIdByUnitNo.get(pmNo);
      if (pmId) {
        map.set(pmId, (map.get(pmId) || 0) + 1);
      }
    }
    return map;
  }, [data.tyres, data.units, data.sets]);

  const latestLogByPmId = useMemo(() => {
    const map = new Map<string, PmMeterLog>();
    for (const log of data.meterLogs) {
      const curr = map.get(log.pmId);
      if (
        !curr ||
        log.logDate > curr.logDate ||
        (log.logDate === curr.logDate && (log.createdAt || '') > (curr.createdAt || ''))
      ) {
        map.set(log.pmId, log);
      }
    }
    return map;
  }, [data.meterLogs]);

  const activeSetByPmId = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of data.sets) {
      if (s.status !== 'Active') continue;
      const parts = [s.v1No, s.dlNo, s.v2No].filter(Boolean);
      map.set(s.pmId, parts.length > 0 ? parts.join(' / ') : '-');
    }
    return map;
  }, [data.sets]);

  const currentMonth = new Date().toISOString().slice(0, 7);

  const summary = useMemo(() => {
    const totalUnits = data.units.length;
    const avgKm =
      totalUnits > 0
        ? Math.round(data.units.reduce((sum, u) => sum + (u.currentPmKm || 0), 0) / totalUnits)
        : 0;
    const updatedThisMonth = new Set(
      data.meterLogs.filter((l) => l.logDate.startsWith(currentMonth)).map((l) => l.pmId),
    ).size;
    const linkedRunningTyres = Array.from(runningCountByPmId.values()).reduce((a, b) => a + b, 0);
    return { totalUnits, avgKm, updatedThisMonth, linkedRunningTyres };
  }, [data.units, data.meterLogs, currentMonth, runningCountByPmId]);

  const filteredUnits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...data.units]
      .sort((a, b) => a.unitNo.localeCompare(b.unitNo))
      .filter((u) => {
        if (statusFilter !== 'ALL' && u.status !== statusFilter) return false;
        if (!q) return true;
        return (
          u.unitNo.toLowerCase().includes(q) ||
          (u.model || '').toLowerCase().includes(q) ||
          (activeSetByPmId.get(u.id) || '').toLowerCase().includes(q)
        );
      });
  }, [data.units, statusFilter, search, activeSetByPmId]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.meterLogs.filter((l) => {
      if (historyUnitFilter !== 'ALL' && l.pmId !== historyUnitFilter) return false;
      if (!q) return true;
      return (
        l.pmNo.toLowerCase().includes(q) ||
        (l.source || '').toLowerCase().includes(q) ||
        (l.notes || '').toLowerCase().includes(q) ||
        l.logDate.toLowerCase().includes(q)
      );
    });
  }, [data.meterLogs, historyUnitFilter, search]);

  const openUpdateModal = (unit?: MasterUnit) => {
    const target = unit || data.units[0];
    if (!target) {
      setError('Belum ada unit Prime Mover terdaftar di Unit Population.');
      return;
    }
    setModalError('');
    setEditingUnit(target);
    setNewKm(target.currentPmKm);
    setNewHm(target.currentHm || 0);
    setLogDate(new Date().toISOString().slice(0, 10));
    setNotes('');
    setAllowCorrection(false);
  };

  const handleSaveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUnit) return;
    setModalError('');
    setNotice('');
    setSaving(true);
    try {
      await updatePmMeterReading(editingUnit, newKm, newHm, logDate, notes, currentUser, {
        allowCorrection,
      });
      await onRefresh();
      const linked = runningCountByPmId.get(editingUnit.id) || 0;
      setNotice(
        `KM unit ${editingUnit.unitNo} diperbarui ke ${newKm.toLocaleString()} KM. Lifetime ${linked} ban beroperasi terkait otomatis diperbarui.`,
      );
      setEditingUnit(null);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Gagal memperbarui KM unit.');
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    exportUnitKmExcel(data.units, data.meterLogs, runningCountByPmId, latestLogByPmId);
  };

  return (
    <div className="space-y-5">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiStatCard
          label="Total Unit (PM)"
          value={summary.totalUnits}
          subtext="Prime Mover terdaftar"
        />
        <KpiStatCard
          label="Rata-Rata Odometer"
          value={`${summary.avgKm.toLocaleString()} KM`}
          subtext="Meter terkini seluruh armada"
        />
        <KpiStatCard
          label="Unit Diupdate Bulan Ini"
          value={summary.updatedThisMonth}
          subtext={`Periode ${currentMonth}`}
          accent="emerald"
        />
        <KpiStatCard
          label="Ban Beroperasi Terhubung"
          value={summary.linkedRunningTyres}
          subtext="Otomatis ikut KM PM terkini"
          accent="emerald"
        />
      </div>

      {/* Info sinkronisasi singkat */}
      <div className="bg-white border border-slate-200 rounded-lg px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-slate-600">
        <span>
          KM terakhir setiap Prime Mover terhubung otomatis ke <strong className="text-slate-900">Tyre Running</strong>, Dashboard, dan Analisis Lifetime untuk menghitung umur ban (<span className="font-mono">KM PM Terkini − KM Pasang</span>).
        </span>
        {onNavigate && (
          <button
            type="button"
            onClick={() => onNavigate('tyre_running')}
            className="text-emerald-700 font-medium hover:text-emerald-800 whitespace-nowrap shrink-0 text-left sm:text-right"
          >
            Lihat Tyre Running
          </button>
        )}
      </div>

      {/* Tabs & Toolbar */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setTab('units')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'units'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            KM Unit Terkini ({data.units.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'history'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Riwayat Update KM ({data.meterLogs.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="w-60">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder={
                tab === 'units'
                  ? 'Cari unit PM, model, vessel...'
                  : 'Cari unit PM, sumber, catatan...'
              }
            />
          </div>

          {tab === 'units' ? (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white text-slate-800"
            >
              <option value="ALL">Semua Status</option>
              <option value="Active">Active</option>
              <option value="Maintenance">Maintenance</option>
              <option value="Inactive">Inactive</option>
            </select>
          ) : (
            <select
              value={historyUnitFilter}
              onChange={(e) => setHistoryUnitFilter(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white text-slate-800"
            >
              <option value="ALL">Semua Unit PM</option>
              {data.units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.unitNo}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-slate-600" />
            Export Excel
          </button>

          {canOperate && (
            <>
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setShowImportModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-600 bg-emerald-50 text-emerald-800 text-xs font-medium hover:bg-emerald-100 whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Import Excel
              </button>

              <button
                type="button"
                onClick={() => openUpdateModal()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Update KM Unit
              </button>
            </>
          )}
        </div>
      </div>

      {notice && (
        <div className="flex items-center justify-between gap-3 bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-lg text-xs">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {notice}
          </span>
          <button
            type="button"
            onClick={() => setNotice('')}
            className="text-emerald-700 hover:text-emerald-900"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center justify-between gap-3 bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-lg text-xs">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError('')}
            className="text-rose-700 hover:text-rose-900"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TAB: KM UNIT TERKINI */}
      {tab === 'units' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto tms-scroll">
            <table className="w-full text-xs whitespace-nowrap">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left font-medium px-4 py-2.5">Unit No (PM)</th>
                  <th className="text-left font-medium px-4 py-2.5">Model</th>
                  <th className="text-left font-medium px-4 py-2.5">Set Vessel Aktif</th>
                  <th className="text-right font-medium px-4 py-2.5">Ban Beroperasi</th>
                  <th className="text-right font-medium px-4 py-2.5">KM Terkini</th>
                  <th className="text-right font-medium px-4 py-2.5">HM Terkini</th>
                  <th className="text-left font-medium px-4 py-2.5">Update Terakhir</th>
                  <th className="text-left font-medium px-4 py-2.5">Sumber</th>
                  <th className="text-left font-medium px-4 py-2.5">Status</th>
                  {canOperate && <th className="text-right font-medium px-4 py-2.5">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUnits.length === 0 ? (
                  <tr>
                    <td
                      colSpan={canOperate ? 10 : 9}
                      className="px-4 py-8 text-center text-slate-400"
                    >
                      Belum ada unit Prime Mover yang cocok dengan filter.
                    </td>
                  </tr>
                ) : (
                  filteredUnits.map((u) => {
                    const latest = latestLogByPmId.get(u.id);
                    const runningCount = runningCountByPmId.get(u.id) || 0;
                    return (
                      <tr key={u.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">
                          {u.unitNo}
                        </td>
                        <td className="px-4 py-2.5 text-slate-700">{u.model || '-'}</td>
                        <td className="px-4 py-2.5 font-mono text-slate-600">
                          {activeSetByPmId.get(u.id) || '-'}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-emerald-700 font-medium">
                          {runningCount} ban
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                          {u.currentPmKm.toLocaleString()} KM
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                          {(u.currentHm || 0).toLocaleString()}
                        </td>
                        <td className="px-4 py-2.5 font-mono tabular-nums text-slate-600">
                          {latest?.logDate || (u.updatedAt || '').slice(0, 10) || '-'}
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">{latest?.source || '-'}</td>
                        <td className="px-4 py-2.5">
                          <StatusLabel status={u.status} />
                        </td>
                        {canOperate && (
                          <td className="px-4 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => openUpdateModal(u)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 bg-white text-slate-700 text-[11px] font-medium hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-800 whitespace-nowrap"
                            >
                              <Gauge className="w-3.5 h-3.5" />
                              Update KM
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: RIWAYAT LOG KM */}
      {tab === 'history' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto tms-scroll">
            <table className="w-full text-xs whitespace-nowrap">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left font-medium px-4 py-2.5">Tanggal Log</th>
                  <th className="text-left font-medium px-4 py-2.5">Unit No (PM)</th>
                  <th className="text-right font-medium px-4 py-2.5">KM</th>
                  <th className="text-right font-medium px-4 py-2.5">HM</th>
                  <th className="text-left font-medium px-4 py-2.5">Sumber</th>
                  <th className="text-left font-medium px-4 py-2.5">Catatan</th>
                  <th className="text-left font-medium px-4 py-2.5">Waktu Input</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      Belum ada riwayat pembaruan KM unit.
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((l) => (
                    <tr key={l.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono tabular-nums text-slate-700">
                        {l.logDate}
                      </td>
                      <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">
                        {l.pmNo}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-medium text-slate-900">
                        {l.km.toLocaleString()} KM
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">
                        {(l.hm || 0).toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">{l.source || '-'}</td>
                      <td className="px-4 py-2.5 text-slate-600 max-w-xs truncate">
                        {l.notes || '-'}
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-slate-500">
                        {(l.createdAt || '').slice(0, 19).replace('T', ' ')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Update KM Manual */}
      {editingUnit && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveManual}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Update Odometer PM
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Perubahan KM otomatis menyinkronkan{' '}
                  {runningCountByPmId.get(editingUnit.id) || 0} ban beroperasi terkait.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingUnit(null)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalError && (
              <div className="bg-rose-50 border border-rose-200 text-rose-800 px-3 py-2 rounded-md text-xs">
                {modalError}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Pilih Prime Mover
                </label>
                <select
                  value={editingUnit.id}
                  onChange={(e) => {
                    const next = data.units.find((u) => u.id === e.target.value);
                    if (next) {
                      setEditingUnit(next);
                      setNewKm(next.currentPmKm);
                      setNewHm(next.currentHm || 0);
                      setModalError('');
                    }
                  }}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  {data.units.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.unitNo} (Saat ini: {u.currentPmKm.toLocaleString()} KM)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    KM Baru
                  </label>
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
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    HM Baru
                  </label>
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
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Tanggal Log
                </label>
                <input
                  type="date"
                  required
                  value={logDate}
                  onChange={(e) => setLogDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Catatan
                </label>
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Contoh: Pembacaan KM shift pagi"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={allowCorrection}
                  onChange={(e) => setAllowCorrection(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600"
                />
                Izinkan koreksi KM lebih rendah (perbaiki salah input)
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setEditingUnit(null)}
                className="px-4 py-2 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
              >
                {saving ? 'Menyimpan...' : 'Simpan KM Baru'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Import Modal */}
      {showImportModal && (
        <UnitKmImportModal
          units={data.units}
          currentUser={currentUser}
          onClose={() => setShowImportModal(false)}
          onSuccess={async (msg) => {
            await onRefresh();
            setNotice(msg);
          }}
        />
      )}
    </div>
  );
};

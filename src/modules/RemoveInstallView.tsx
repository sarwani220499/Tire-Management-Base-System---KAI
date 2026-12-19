import React, { useEffect, useMemo, useState } from 'react';
import { Plus, X, ArrowDownUp, Download, FileSpreadsheet, Pencil, Trash2, CheckCircle2 } from 'lucide-react';
import * as XLSX from 'xlsx';
import type {
  InstallSource,
  RemoveDestination,
  TmsDataState,
  TyreTransaction,
  UserAccount,
} from '../types/tms';
import {
  deleteRemoveAndInstallTransaction,
  executeRemoveAndInstall,
  updateRemoveAndInstallTransaction,
} from '../services/tmsService';
import { SearchInput, StatusLabel } from '../components/UiPrimitives';
import { RemoveInstallImportModal } from '../components/RemoveInstallImportModal';

interface RemoveInstallViewProps {
  data: TmsDataState;
  currentUser: UserAccount;
  canOperate: boolean;
  onRefresh: () => Promise<void>;
}

function calcDurationHours(start: string, finish: string): number {
  if (!start || !finish) return 0;
  const [sh, sm] = start.split(':').map(Number);
  const [fh, fm] = finish.split(':').map(Number);
  if ([sh, sm, fh, fm].some(Number.isNaN)) return 0;
  let mins = fh * 60 + fm - (sh * 60 + sm);
  if (mins < 0) mins += 24 * 60;
  return Number((mins / 60).toFixed(2));
}

export const RemoveInstallView: React.FC<RemoveInstallViewProps> = ({
  data,
  currentUser,
  canOperate,
  onRefresh,
}) => {
  const [showModal, setShowModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [editingTx, setEditingTx] = useState<TyreTransaction | null>(null);
  const [deletingTx, setDeletingTx] = useState<TyreTransaction | null>(null);
  const [search, setSearch] = useState('');
  const [unitFilter, setUnitFilter] = useState('ALL');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [editError, setEditError] = useState('');
  const [success, setSuccess] = useState('');

  // Edit transaction form state
  const [editTxDate, setEditTxDate] = useState('');
  const [editStartTime, setEditStartTime] = useState('08:00');
  const [editFinishTime, setEditFinishTime] = useState('09:00');
  const [editJobRemarks, setEditJobRemarks] = useState('');
  const [editHm, setEditHm] = useState(0);
  const [editKm, setEditKm] = useState(0);
  const [editInstallRtDr, setEditInstallRtDr] = useState(0);
  const [editInstallRtDl, setEditInstallRtDl] = useState(0);
  const [editInstallPattern, setEditInstallPattern] = useState('');
  const [editInstallBrand, setEditInstallBrand] = useState('');
  const [editInstallSize, setEditInstallSize] = useState('');
  const [editInstallOtd, setEditInstallOtd] = useState(0);
  const [editInstallWornPct, setEditInstallWornPct] = useState(0);
  const [editInstallTire, setEditInstallTire] = useState('');
  const [editInstallTube, setEditInstallTube] = useState('');
  const [editInstallFlap, setEditInstallFlap] = useState('');
  const [editInstallWheelRim, setEditInstallWheelRim] = useState('');
  const [editInstallRemarks, setEditInstallRemarks] = useState('');
  const [editIfCannibal, setEditIfCannibal] = useState('No');
  const [editRemoveRtDl, setEditRemoveRtDl] = useState(0);
  const [editRemoveRtDr, setEditRemoveRtDr] = useState(0);
  const [editRemovePattern, setEditRemovePattern] = useState('');
  const [editRemoveBrand, setEditRemoveBrand] = useState('');
  const [editRemoveSize, setEditRemoveSize] = useState('');
  const [editRemoveOtd, setEditRemoveOtd] = useState(0);
  const [editRemoveWornPct, setEditRemoveWornPct] = useState(0);
  const [editTyreReason, setEditTyreReason] = useState('');
  const [editRemarksTyre, setEditRemarksTyre] = useState('');
  const [editPosisiDamage, setEditPosisiDamage] = useState('');
  const [editTagVelg, setEditTagVelg] = useState('');
  const [editVelgReason, setEditVelgReason] = useState('');
  const [editRemoveDestination, setEditRemoveDestination] = useState<RemoveDestination>('SPARE');

  // Form states
  const [txDate, setTxDate] = useState(new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('08:00');
  const [finishTime, setFinishTime] = useState('09:15');
  const [jobRemarks, setJobRemarks] = useState('Scheduled tyre replacement');
  const [pmId, setPmId] = useState(data.units[0]?.id || '');
  const [componentId, setComponentId] = useState(data.units[0]?.id || '');
  const [positionId, setPositionId] = useState('');
  const [hm, setHm] = useState(data.units[0]?.currentHm || 0);
  const [km, setKm] = useState(data.units[0]?.currentPmKm || 0);

  // Install state
  const [doInstall, setDoInstall] = useState(true);
  const [installSource, setInstallSource] = useState<InstallSource>('New Tyre');
  const [installSn, setInstallSn] = useState('');
  const [installRtDr, setInstallRtDr] = useState(24);
  const [installRtDl, setInstallRtDl] = useState(24);
  const [installPattern, setInstallPattern] = useState('');
  const [installBrand, setInstallBrand] = useState('');
  const [installSize, setInstallSize] = useState('');
  const [installOtd, setInstallOtd] = useState(24);
  const [installWornPct, setInstallWornPct] = useState(0);
  const [installTire, setInstallTire] = useState('OK');
  const [installTube, setInstallTube] = useState('Tubeless');
  const [installFlap, setInstallFlap] = useState('N/A');
  const [installWheelRim, setInstallWheelRim] = useState('OK');
  const [installRemarks, setInstallRemarks] = useState('');
  const [ifCannibal, setIfCannibal] = useState('No');

  // Remove state
  const [doRemove, setDoRemove] = useState(false);
  const [removeSn, setRemoveSn] = useState('');
  const [removeRtDl, setRemoveRtDl] = useState(0);
  const [removeRtDr, setRemoveRtDr] = useState(0);
  const [removePattern, setRemovePattern] = useState('');
  const [removeBrand, setRemoveBrand] = useState('');
  const [removeSize, setRemoveSize] = useState('');
  const [removeOtd, setRemoveOtd] = useState(0);
  const [removeWornPct, setRemoveWornPct] = useState(0);
  const [tyreReason, setTyreReason] = useState('Worn Out');
  const [remarksTyre, setRemarksTyre] = useState('');
  const [posisiDamage, setPosisiDamage] = useState('Center Tread');
  const [tagVelg, setTagVelg] = useState('OK');
  const [velgReason, setVelgReason] = useState('Normal');
  const [removeDestination, setRemoveDestination] = useState<RemoveDestination>('SPARE');

  const selectedPm = useMemo(
    () => data.units.find((u) => u.id === pmId),
    [data.units, pmId],
  );

  const availableComponentsForPm = useMemo(() => {
    const activeSet = data.sets.find((s) => s.pmId === pmId && s.status === 'Active');
    const comps: Array<{ id: string; no: string; type: string }> = [];
    if (selectedPm) {
      comps.push({ id: selectedPm.id, no: selectedPm.unitNo, type: 'PM' });
    }
    if (activeSet) {
      if (activeSet.v1Id && activeSet.v1No)
        comps.push({ id: activeSet.v1Id, no: activeSet.v1No, type: 'V1' });
      if (activeSet.dlId && activeSet.dlNo)
        comps.push({ id: activeSet.dlId, no: activeSet.dlNo, type: 'DL' });
      if (activeSet.v2Id && activeSet.v2No)
        comps.push({ id: activeSet.v2Id, no: activeSet.v2No, type: 'V2' });
    }
    // Also allow selecting standalone vessels if needed
    for (const v of data.vessels) {
      if (!comps.some((c) => c.id === v.id)) {
        comps.push({ id: v.id, no: v.vesselNo, type: v.componentType });
      }
    }
    return comps;
  }, [data.sets, data.vessels, pmId, selectedPm]);

  const positionsForComponent = useMemo(() => {
    return data.positions
      .filter((p) => p.componentId === componentId && p.isActive)
      .sort((a, b) => a.posOrder - b.posOrder);
  }, [data.positions, componentId]);

  const selectedPosition = useMemo(
    () => positionsForComponent.find((p) => p.id === positionId),
    [positionsForComponent, positionId],
  );

  const eligibleInstallTyres = useMemo(() => {
    if (installSource === 'New Tyre') {
      return data.tyres.filter((t) => t.status === 'NEW_STOCK');
    }
    if (installSource === 'Spare Tyre' || installSource === 'Repaired Tyre') {
      return data.tyres.filter((t) => t.status === 'SPARE');
    }
    return data.tyres.filter((t) => t.status === 'TRANSFERRED' || t.status === 'SPARE');
  }, [data.tyres, installSource]);

  // Sync PM defaults when modal opens
  useEffect(() => {
    if (!pmId && data.units.length > 0) {
      const firstPm = data.units[0];
      setPmId(firstPm.id);
      setComponentId(firstPm.id);
      setKm(firstPm.currentPmKm);
      setHm(firstPm.currentHm || 0);
    }
  }, [data.units, pmId]);

  // Auto-populate Remove group when position has a mounted tyre
  useEffect(() => {
    if (!selectedPosition) return;
    if (selectedPosition.activeTyreSn) {
      const t = data.tyres.find((ty) => ty.sn === selectedPosition.activeTyreSn);
      setDoRemove(true);
      setRemoveSn(selectedPosition.activeTyreSn);
      if (t) {
        setRemoveBrand(t.brand);
        setRemovePattern(t.pattern);
        setRemoveSize(t.size);
        setRemoveOtd(t.currentTreadDepth ?? t.otd);
        setRemoveRtDl(t.rtDl ?? t.currentTreadDepth ?? 0);
        setRemoveRtDr(t.rtDr ?? t.currentTreadDepth ?? 0);
        setRemoveWornPct(t.wornPct ?? 0);
      }
    } else {
      setDoRemove(false);
      setRemoveSn('');
    }
  }, [selectedPosition, data.tyres]);

  // Auto-populate Install details when installSn selected
  useEffect(() => {
    if (!installSn) return;
    const t = data.tyres.find((ty) => ty.sn === installSn);
    if (t) {
      setInstallBrand(t.brand);
      setInstallPattern(t.pattern);
      setInstallSize(t.size);
      setInstallOtd(t.currentTreadDepth ?? t.otd);
      setInstallRtDr(t.rtDr ?? t.currentTreadDepth ?? t.otd);
      setInstallRtDl(t.rtDl ?? t.currentTreadDepth ?? t.otd);
      setInstallWornPct(t.wornPct ?? 0);
    }
  }, [installSn, data.tyres]);

  const durHours = useMemo(() => calcDurationHours(startTime, finishTime), [startTime, finishTime]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!selectedPm || !selectedPosition) {
      setError('Select a Prime Mover, Component, and Position.');
      return;
    }

    setSaving(true);
    try {
      await executeRemoveAndInstall(
        {
          txDate,
          startTime,
          finishTime,
          durHours,
          jobRemarks,
          unitNo: selectedPm.unitNo,
          unitNoSecondary: selectedPosition.componentNo,
          pmId: selectedPm.id,
          position: selectedPosition,
          hm,
          km,
          doInstall,
          installSource,
          installSn,
          installRtDr,
          installRtDl,
          installPattern,
          installBrand,
          installSize,
          installOtd,
          installWornPct,
          installTire,
          installTube,
          installFlap,
          installWheelRim,
          installRemarks,
          ifCannibal,
          doRemove,
          removeSn,
          removeRtDl,
          removeRtDr,
          removePattern,
          removeBrand,
          removeSize,
          removeOtd,
          removeWornPct,
          tyreReason,
          remarksTyre,
          posisiDamage,
          tagVelg,
          velgReason,
          removeDestination,
        },
        data,
        currentUser,
      );
      await onRefresh();
      setShowModal(false);
      setInstallSn('');
      setSuccess(
        `Transaction recorded for ${selectedPm.unitNo} (${selectedPosition.componentNo} ${selectedPosition.posCode}). Stock, lifetime segments, and dashboard synced automatically.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transaction validation failed.');
    } finally {
      setSaving(false);
    }
  };

  const filteredTransactions = useMemo(() => {
    const q = search.toLowerCase();
    return data.transactions.filter((tx) => {
      if (unitFilter !== 'ALL' && tx.unitNo !== unitFilter) return false;
      if (!q) return true;
      return (
        tx.unitNo.toLowerCase().includes(q) ||
        (tx.componentNo || '').toLowerCase().includes(q) ||
        (tx.installSn || '').toLowerCase().includes(q) ||
        (tx.removeSn || '').toLowerCase().includes(q) ||
        tx.posCode.toLowerCase().includes(q) ||
        (tx.jobRemarks || '').toLowerCase().includes(q)
      );
    });
  }, [data.transactions, unitFilter, search]);

  const editDurHours = useMemo(
    () => calcDurationHours(editStartTime, editFinishTime),
    [editStartTime, editFinishTime],
  );

  const openEditModal = (tx: TyreTransaction) => {
    setEditError('');
    setEditingTx(tx);
    setEditTxDate(tx.txDate);
    setEditStartTime(tx.startTime || '08:00');
    setEditFinishTime(tx.finishTime || '09:00');
    setEditJobRemarks(tx.jobRemarks || '');
    setEditHm(tx.hm || 0);
    setEditKm(tx.km || 0);
    setEditInstallRtDr(tx.installRtDr ?? 0);
    setEditInstallRtDl(tx.installRtDl ?? 0);
    setEditInstallPattern(tx.installPattern || '');
    setEditInstallBrand(tx.installBrand || '');
    setEditInstallSize(tx.installSize || '');
    setEditInstallOtd(tx.installOtd ?? 0);
    setEditInstallWornPct(tx.installWornPct ?? 0);
    setEditInstallTire(tx.installTire || '');
    setEditInstallTube(tx.installTube || '');
    setEditInstallFlap(tx.installFlap || '');
    setEditInstallWheelRim(tx.installWheelRim || '');
    setEditInstallRemarks(tx.installRemarks || '');
    setEditIfCannibal(tx.ifCannibal || 'No');
    setEditRemoveRtDl(tx.removeRtDl ?? 0);
    setEditRemoveRtDr(tx.removeRtDr ?? 0);
    setEditRemovePattern(tx.removePattern || '');
    setEditRemoveBrand(tx.removeBrand || '');
    setEditRemoveSize(tx.removeSize || '');
    setEditRemoveOtd(tx.removeOtd ?? 0);
    setEditRemoveWornPct(tx.removeWornPct ?? 0);
    setEditTyreReason(tx.tyreReason || '');
    setEditRemarksTyre(tx.remarksTyre || '');
    setEditPosisiDamage(tx.posisiDamage || '');
    setEditTagVelg(tx.tagVelg || '');
    setEditVelgReason(tx.velgReason || '');
    setEditRemoveDestination((tx.removeDestination as RemoveDestination) || 'SPARE');
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTx) return;
    setEditError('');
    setSuccess('');
    setSaving(true);
    try {
      await updateRemoveAndInstallTransaction(
        editingTx,
        {
          txDate: editTxDate,
          startTime: editStartTime,
          finishTime: editFinishTime,
          durHours: editDurHours,
          jobRemarks: editJobRemarks,
          hm: editHm,
          km: editKm,
          installRtDr: editInstallRtDr,
          installRtDl: editInstallRtDl,
          installPattern: editInstallPattern,
          installBrand: editInstallBrand,
          installSize: editInstallSize,
          installOtd: editInstallOtd,
          installWornPct: editInstallWornPct,
          installTire: editInstallTire,
          installTube: editInstallTube,
          installFlap: editInstallFlap,
          installWheelRim: editInstallWheelRim,
          installRemarks: editInstallRemarks,
          ifCannibal: editIfCannibal,
          removeRtDl: editRemoveRtDl,
          removeRtDr: editRemoveRtDr,
          removePattern: editRemovePattern,
          removeBrand: editRemoveBrand,
          removeSize: editRemoveSize,
          removeOtd: editRemoveOtd,
          removeWornPct: editRemoveWornPct,
          tyreReason: editTyreReason,
          remarksTyre: editRemarksTyre,
          posisiDamage: editPosisiDamage,
          tagVelg: editTagVelg,
          velgReason: editVelgReason,
          removeDestination: editRemoveDestination,
        },
        data,
        currentUser,
      );
      await onRefresh();
      setSuccess(
        `Transaction ${editingTx.id} (${editingTx.unitNo} ${editingTx.componentNo || ''} ${editingTx.posCode}) updated and synchronized.`,
      );
      setEditingTx(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to update transaction.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingTx) return;
    setError('');
    setSuccess('');
    setSaving(true);
    try {
      await deleteRemoveAndInstallTransaction(deletingTx, data, currentUser);
      await onRefresh();
      setSuccess(
        `Transaction ${deletingTx.id} deleted and tyre/position records reverted automatically.`,
      );
      setDeletingTx(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete transaction.');
      setDeletingTx(null);
    } finally {
      setSaving(false);
    }
  };

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();
    const rows = filteredTransactions.map((tx) => ({
      Date: tx.txDate,
      Start: tx.startTime || '',
      Finish: tx.finishTime || '',
      'DUR (JAM)': tx.durHours ?? 0,
      'Job Remarks': tx.jobRemarks || '',
      'PM Unit No': tx.unitNo,
      'Component / Vessel No': tx.unitNoSecondary || tx.componentNo || '',
      POS: tx.posCode,
      HM: tx.hm ?? 0,
      KM: tx.km,
      'Install Source': tx.installSource || '',
      'Install SN': tx.installSn || '',
      'Install RT DR': tx.installSn ? tx.installRtDr ?? 0 : '',
      'Install RT DL': tx.installSn ? tx.installRtDl ?? 0 : '',
      'Install Pattern': tx.installPattern || '',
      'Install Brand': tx.installBrand || '',
      'Install Tire Size': tx.installSize || '',
      'Install OTD': tx.installSn ? tx.installOtd ?? 0 : '',
      'Install Worn %': tx.installSn ? tx.installWornPct ?? 0 : '',
      'Install Tire': tx.installTire || '',
      'Install Tube': tx.installTube || '',
      'Install Flap': tx.installFlap || '',
      'Install Wheel Rim': tx.installWheelRim || '',
      'Install Remarks': tx.installRemarks || '',
      'If Cannibal': tx.ifCannibal || '',
      'Remove SN': tx.removeSn || '',
      'Remove RT DL': tx.removeSn ? tx.removeRtDl ?? 0 : '',
      'Remove RT DR': tx.removeSn ? tx.removeRtDr ?? 0 : '',
      'Remove Pattern': tx.removePattern || '',
      'Remove Brand': tx.removeBrand || '',
      'Remove Tire Size': tx.removeSize || '',
      'Remove OTD': tx.removeSn ? tx.removeOtd ?? 0 : '',
      'Remove Worn %': tx.removeSn ? tx.removeWornPct ?? 0 : '',
      'Tyre Reason': tx.tyreReason || '',
      'Remarks Tyre': tx.remarksTyre || '',
      'Posisi Damage': tx.posisiDamage || '',
      'Tag Velg': tx.tagVelg || '',
      'Velg Reason': tx.velgReason || '',
      'Remove Destination': tx.removeDestination || '',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = Array(39).fill({ wch: 15 });
    XLSX.utils.book_append_sheet(wb, ws, 'Remove & Install');
    XLSX.writeFile(wb, `Remove_Install_Ledger_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-64">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search SN, unit, position, remarks..."
            />
          </div>
          <select
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white text-slate-800"
          >
            <option value="ALL">All Units</option>
            {data.units.map((u) => (
              <option key={u.id} value={u.unitNo}>
                {u.unitNo}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors whitespace-nowrap"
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
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-600 bg-emerald-50 text-emerald-800 text-xs font-medium hover:bg-emerald-100 transition-colors whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Import Excel
              </button>

              <button
                type="button"
                onClick={() => {
                  setError('');
                  setShowModal(true);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                New Remove & Install Entry
              </button>
            </>
          )}
        </div>
      </div>

      {success && (
        <div className="flex items-center justify-between gap-3 bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-lg text-xs">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {success}
          </span>
          <button
            type="button"
            onClick={() => setSuccess('')}
            className="text-emerald-700 hover:text-emerald-900"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && !showModal && (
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

      {/* Excel-Format Grouped Transaction Ledger */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ArrowDownUp className="w-4 h-4 text-emerald-700" />
            <h3 className="text-sm font-semibold text-slate-900">
              Remove & Install Tyre Ledger (Excel Operational Format)
            </h3>
          </div>
          <span className="text-xs font-mono text-slate-500">
            {filteredTransactions.length} transactions
          </span>
        </div>

        <div className="overflow-x-auto tms-scroll">
          <table className="w-max min-w-full text-[11px] border-collapse">
            <thead>
              {/* Grouped Headers */}
              <tr className="text-white text-center font-semibold tracking-wide">
                <th colSpan={10} className="bg-[#0F1F38] px-3 py-2 border-r border-slate-700">
                  TIME PROGRESS
                </th>
                <th colSpan={14} className="bg-emerald-700 px-3 py-2 border-r border-emerald-800">
                  INSTALL
                </th>
                <th colSpan={14} className="bg-slate-800 px-3 py-2">
                  REMOVE
                </th>
                {canOperate && (
                  <th
                    rowSpan={2}
                    className="bg-slate-900 px-3 py-2 text-center border-l border-slate-700 align-middle"
                  >
                    ACTIONS
                  </th>
                )}
              </tr>
              {/* Sub-columns in exact operational order */}
              <tr className="bg-slate-100 text-slate-700 border-b border-slate-200 whitespace-nowrap">
                {/* TIME PROGRESS (10 cols) */}
                <th className="px-2.5 py-2 text-left font-medium border-r border-slate-200">Date</th>
                <th className="px-2.5 py-2 text-left font-medium border-r border-slate-200">Start</th>
                <th className="px-2.5 py-2 text-left font-medium border-r border-slate-200">Finish</th>
                <th className="px-2.5 py-2 text-right font-medium border-r border-slate-200">DUR (JAM)</th>
                <th className="px-2.5 py-2 text-left font-medium border-r border-slate-200">Job Remarks</th>
                <th className="px-2.5 py-2 text-left font-medium border-r border-slate-200">Unit No</th>
                <th className="px-2.5 py-2 text-left font-medium border-r border-slate-200">Unit No</th>
                <th className="px-2.5 py-2 text-left font-medium border-r border-slate-200">POS</th>
                <th className="px-2.5 py-2 text-right font-medium border-r border-slate-200">HM</th>
                <th className="px-2.5 py-2 text-right font-medium border-r border-slate-300">KM</th>

                {/* INSTALL (14 cols) */}
                <th className="px-2.5 py-2 text-left font-medium border-r border-slate-200">Serial Number</th>
                <th className="px-2.5 py-2 text-right font-medium border-r border-slate-200">RT DR</th>
                <th className="px-2.5 py-2 text-right font-medium border-r border-slate-200">RT DL</th>
                <th className="px-2.5 py-2 text-left font-medium border-r border-slate-200">Pattern</th>
                <th className="px-2.5 py-2 text-left font-medium border-r border-slate-200">Brand</th>
                <th className="px-2.5 py-2 text-left font-medium border-r border-slate-200">Tire Size</th>
                <th className="px-2.5 py-2 text-right font-medium border-r border-slate-200">OTD</th>
                <th className="px-2.5 py-2 text-right font-medium border-r border-slate-200">Worn %</th>
                <th className="px-2.5 py-2 text-left font-medium border-r border-slate-200">Tire</th>
                <th className="px-2.5 py-2 text-left font-medium border-r border-slate-200">Tube</th>
                <th className="px-2.5 py-2 text-left font-medium border-r border-slate-200">Flap</th>
                <th className="px-2.5 py-2 text-left font-medium border-r border-slate-200">Wheel Rim</th>
                <th className="px-2.5 py-2 text-left font-medium border-r border-slate-200">Remarks</th>
                <th className="px-2.5 py-2 text-left font-medium border-r border-slate-300">If Cannibal</th>

                {/* REMOVE (13 + Dest cols) */}
                <th className="px-2.5 py-2 text-left font-medium border-r border-slate-200">SN</th>
                <th className="px-2.5 py-2 text-right font-medium border-r border-slate-200">RT DL</th>
                <th className="px-2.5 py-2 text-right font-medium border-r border-slate-200">RT DR</th>
                <th className="px-2.5 py-2 text-left font-medium border-r border-slate-200">Pattern</th>
                <th className="px-2.5 py-2 text-left font-medium border-r border-slate-200">Brand</th>
                <th className="px-2.5 py-2 text-left font-medium border-r border-slate-200">Tire Size</th>
                <th className="px-2.5 py-2 text-right font-medium border-r border-slate-200">OTD</th>
                <th className="px-2.5 py-2 text-right font-medium border-r border-slate-200">Worn %</th>
                <th className="px-2.5 py-2 text-left font-medium border-r border-slate-200">Tyre Reason</th>
                <th className="px-2.5 py-2 text-left font-medium border-r border-slate-200">Remarks Tyre</th>
                <th className="px-2.5 py-2 text-left font-medium border-r border-slate-200">Posisi Damage</th>
                <th className="px-2.5 py-2 text-left font-medium border-r border-slate-200">Tag Velg</th>
                <th className="px-2.5 py-2 text-left font-medium border-r border-slate-200">Velg Reason</th>
                <th className="px-2.5 py-2 text-left font-medium">Destination</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 whitespace-nowrap">
              {filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan={canOperate ? 39 : 38} className="px-6 py-10 text-center text-slate-400">
                    No Remove & Install transactions yet. Click &ldquo;New Remove & Install Entry&rdquo; to log an operational tyre change.
                  </td>
                </tr>
              ) : (
                filteredTransactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50">
                    {/* TIME PROGRESS */}
                    <td className="px-2.5 py-2 font-mono tabular-nums border-r border-slate-100">{tx.txDate}</td>
                    <td className="px-2.5 py-2 font-mono tabular-nums border-r border-slate-100">{tx.startTime || '-'}</td>
                    <td className="px-2.5 py-2 font-mono tabular-nums border-r border-slate-100">{tx.finishTime || '-'}</td>
                    <td className="px-2.5 py-2 text-right font-mono tabular-nums border-r border-slate-100">{tx.durHours ?? 0}</td>
                    <td className="px-2.5 py-2 border-r border-slate-100 max-w-[160px] truncate">{tx.jobRemarks || '-'}</td>
                    <td className="px-2.5 py-2 font-mono font-semibold text-slate-900 border-r border-slate-100">{tx.unitNo}</td>
                    <td className="px-2.5 py-2 font-mono text-slate-700 border-r border-slate-100">{tx.unitNoSecondary || tx.componentNo || '-'}</td>
                    <td className="px-2.5 py-2 font-mono font-medium border-r border-slate-100">{tx.posCode}</td>
                    <td className="px-2.5 py-2 text-right font-mono tabular-nums border-r border-slate-100">{(tx.hm || 0).toLocaleString()}</td>
                    <td className="px-2.5 py-2 text-right font-mono tabular-nums font-medium border-r border-slate-200">{tx.km.toLocaleString()}</td>

                    {/* INSTALL */}
                    <td className="px-2.5 py-2 font-mono font-semibold text-emerald-700 border-r border-slate-100">{tx.installSn || '-'}</td>
                    <td className="px-2.5 py-2 text-right font-mono tabular-nums border-r border-slate-100">{tx.installSn ? tx.installRtDr ?? '-' : '-'}</td>
                    <td className="px-2.5 py-2 text-right font-mono tabular-nums border-r border-slate-100">{tx.installSn ? tx.installRtDl ?? '-' : '-'}</td>
                    <td className="px-2.5 py-2 border-r border-slate-100">{tx.installPattern || '-'}</td>
                    <td className="px-2.5 py-2 border-r border-slate-100">{tx.installBrand || '-'}</td>
                    <td className="px-2.5 py-2 border-r border-slate-100">{tx.installSize || '-'}</td>
                    <td className="px-2.5 py-2 text-right font-mono tabular-nums border-r border-slate-100">{tx.installSn ? tx.installOtd ?? '-' : '-'}</td>
                    <td className="px-2.5 py-2 text-right font-mono tabular-nums border-r border-slate-100">{tx.installSn ? `${tx.installWornPct ?? 0}%` : '-'}</td>
                    <td className="px-2.5 py-2 border-r border-slate-100">{tx.installTire || '-'}</td>
                    <td className="px-2.5 py-2 border-r border-slate-100">{tx.installTube || '-'}</td>
                    <td className="px-2.5 py-2 border-r border-slate-100">{tx.installFlap || '-'}</td>
                    <td className="px-2.5 py-2 border-r border-slate-100">{tx.installWheelRim || '-'}</td>
                    <td className="px-2.5 py-2 border-r border-slate-100 max-w-[140px] truncate">{tx.installRemarks || '-'}</td>
                    <td className="px-2.5 py-2 border-r border-slate-200">{tx.ifCannibal || '-'}</td>

                    {/* REMOVE */}
                    <td className="px-2.5 py-2 font-mono font-semibold text-slate-900 border-r border-slate-100">{tx.removeSn || '-'}</td>
                    <td className="px-2.5 py-2 text-right font-mono tabular-nums border-r border-slate-100">{tx.removeSn ? tx.removeRtDl ?? '-' : '-'}</td>
                    <td className="px-2.5 py-2 text-right font-mono tabular-nums border-r border-slate-100">{tx.removeSn ? tx.removeRtDr ?? '-' : '-'}</td>
                    <td className="px-2.5 py-2 border-r border-slate-100">{tx.removePattern || '-'}</td>
                    <td className="px-2.5 py-2 border-r border-slate-100">{tx.removeBrand || '-'}</td>
                    <td className="px-2.5 py-2 border-r border-slate-100">{tx.removeSize || '-'}</td>
                    <td className="px-2.5 py-2 text-right font-mono tabular-nums border-r border-slate-100">{tx.removeSn ? tx.removeOtd ?? '-' : '-'}</td>
                    <td className="px-2.5 py-2 text-right font-mono tabular-nums border-r border-slate-100">{tx.removeSn ? `${tx.removeWornPct ?? 0}%` : '-'}</td>
                    <td className="px-2.5 py-2 border-r border-slate-100">{tx.tyreReason || '-'}</td>
                    <td className="px-2.5 py-2 border-r border-slate-100 max-w-[140px] truncate">{tx.remarksTyre || '-'}</td>
                    <td className="px-2.5 py-2 border-r border-slate-100">{tx.posisiDamage || '-'}</td>
                    <td className="px-2.5 py-2 border-r border-slate-100">{tx.tagVelg || '-'}</td>
                    <td className="px-2.5 py-2 border-r border-slate-100">{tx.velgReason || '-'}</td>
                    <td className="px-2.5 py-2">
                      {tx.removeDestination ? <StatusLabel status={tx.removeDestination} /> : '-'}
                    </td>
                    {canOperate && (
                      <td className="px-2.5 py-2 border-l border-slate-200 text-center">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(tx)}
                            title="Edit transaction"
                            className="p-1.5 rounded-md text-slate-600 hover:text-emerald-700 hover:bg-emerald-50"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingTx(tx)}
                            title="Delete transaction"
                            className="p-1.5 rounded-md text-slate-600 hover:text-rose-700 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Transaction Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSubmit}
            className="bg-white border border-slate-200 rounded-xl max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-[#0F1F38] text-white">
              <div>
                <h3 className="text-base font-semibold">
                  Remove & Install Tyre Transaction
                </h3>
                <p className="text-xs text-slate-300">
                  One transaction automatically updates stock, consumables, lifetime segments, repair, scrap, and dashboard
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6">
              {error && (
                <div className="bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-lg text-xs">
                  {error}
                </div>
              )}

              {/* Section 1: TIME PROGRESS & UNIT INFO */}
              <div className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  1. Time Progress & Unit Information
                </h4>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Date</label>
                    <input
                      type="date"
                      required
                      value={txDate}
                      onChange={(e) => setTxDate(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Start</label>
                    <input
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Finish</label>
                    <input
                      type="time"
                      value={finishTime}
                      onChange={(e) => setFinishTime(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">DUR (JAM)</label>
                    <input
                      readOnly
                      value={durHours}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-slate-50 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Job Remarks</label>
                    <input
                      value={jobRemarks}
                      onChange={(e) => setJobRemarks(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Unit No (PM)</label>
                    <select
                      required
                      value={pmId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        const nextPm = data.units.find((u) => u.id === nextId);
                        setPmId(nextId);
                        setComponentId(nextId);
                        setPositionId('');
                        if (nextPm) {
                          setKm(nextPm.currentPmKm);
                          setHm(nextPm.currentHm || 0);
                        }
                      }}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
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
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Component / Vessel (Unit No)
                    </label>
                    <select
                      required
                      value={componentId}
                      onChange={(e) => {
                        setComponentId(e.target.value);
                        setPositionId('');
                      }}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                    >
                      <option value="">Select Component</option>
                      {availableComponentsForPm.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.no} ({c.type})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">POS</label>
                    <select
                      required
                      value={positionId}
                      onChange={(e) => setPositionId(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                    >
                      <option value="">Select Position</option>
                      {positionsForComponent.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.posCode} {p.activeTyreSn ? `(Mounted: ${p.activeTyreSn})` : '(Empty)'}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">HM</label>
                    <input
                      type="number"
                      min={0}
                      value={hm}
                      onChange={(e) => setHm(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">PM KM</label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={km}
                      onChange={(e) => setKm(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Section 2: REMOVE */}
              <div className="border border-slate-200 rounded-lg p-4 space-y-3 bg-slate-50/70">
                <div className="flex items-center justify-between">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={doRemove}
                      onChange={(e) => setDoRemove(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-600"
                    />
                    2. REMOVE TYRE (Auto-closes active segment & routes destination)
                  </label>
                  {selectedPosition?.activeTyreSn && (
                    <span className="text-xs font-mono text-amber-700">
                      Mounted at slot: {selectedPosition.activeTyreSn}
                    </span>
                  )}
                </div>

                {doRemove && (
                  <div className="grid grid-cols-2 md:grid-cols-5 gap-3 pt-1">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">SN (Removed)</label>
                      <input
                        required
                        value={removeSn}
                        onChange={(e) => setRemoveSn(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Destination (Required)
                      </label>
                      <select
                        required
                        value={removeDestination}
                        onChange={(e) => setRemoveDestination(e.target.value as RemoveDestination)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white font-medium"
                      >
                        <option value="SPARE">Spare / Stock</option>
                        <option value="REPAIR">Repair</option>
                        <option value="SCRAP">Scrap</option>
                        <option value="TRANSFERRED">Transfer</option>
                        <option value="INSPECTION">Inspection / Hold</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">RT DL (mm)</label>
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        value={removeRtDl}
                        onChange={(e) => setRemoveRtDl(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">RT DR (mm)</label>
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        value={removeRtDr}
                        onChange={(e) => setRemoveRtDr(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">OTD / Tread</label>
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        value={removeOtd}
                        onChange={(e) => setRemoveOtd(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Worn %</label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={removeWornPct}
                        onChange={(e) => setRemoveWornPct(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Tyre Reason</label>
                      <input
                        value={tyreReason}
                        onChange={(e) => setTyreReason(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Posisi Damage</label>
                      <input
                        value={posisiDamage}
                        onChange={(e) => setPosisiDamage(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Tag Velg</label>
                      <input
                        value={tagVelg}
                        onChange={(e) => setTagVelg(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Velg Reason</label>
                      <input
                        value={velgReason}
                        onChange={(e) => setVelgReason(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                      />
                    </div>
                    <div className="md:col-span-5">
                      <label className="block text-xs font-medium text-slate-600 mb-1">Remarks Tyre</label>
                      <input
                        value={remarksTyre}
                        onChange={(e) => setRemarksTyre(e.target.value)}
                        placeholder="Condition observations..."
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Section 3: INSTALL */}
              <div className="border border-emerald-200 rounded-lg p-4 space-y-3 bg-emerald-50/30">
                <div className="flex items-center justify-between">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={doInstall}
                      onChange={(e) => setDoInstall(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-600"
                    />
                    3. INSTALL TYRE (Auto-opens lifetime segment & logs New Tyre Consumption)
                  </label>
                </div>

                {doInstall && (
                  <div className="grid grid-cols-2 md:grid-cols-5 gap-3 pt-1">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Tyre Source
                      </label>
                      <select
                        value={installSource}
                        onChange={(e) => {
                          setInstallSource(e.target.value as InstallSource);
                          setInstallSn('');
                        }}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                      >
                        <option value="New Tyre">New Tyre</option>
                        <option value="Spare Tyre">Spare Tyre</option>
                        <option value="Repaired Tyre">Repaired Tyre</option>
                        <option value="Transferred Tyre">Transferred Tyre</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Serial Number
                      </label>
                      <select
                        required
                        value={installSn}
                        onChange={(e) => setInstallSn(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white font-mono"
                      >
                        <option value="">Select eligible SN ({eligibleInstallTyres.length})</option>
                        {eligibleInstallTyres.map((t) => (
                          <option key={t.sn} value={t.sn}>
                            {t.sn} · {t.brand} {t.size}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Brand</label>
                      <input
                        value={installBrand}
                        onChange={(e) => setInstallBrand(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Tire Size</label>
                      <input
                        value={installSize}
                        onChange={(e) => setInstallSize(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Pattern</label>
                      <input
                        value={installPattern}
                        onChange={(e) => setInstallPattern(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">RT DR</label>
                      <input
                        type="number"
                        step="0.5"
                        value={installRtDr}
                        onChange={(e) => setInstallRtDr(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">RT DL</label>
                      <input
                        type="number"
                        step="0.5"
                        value={installRtDl}
                        onChange={(e) => setInstallRtDl(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">OTD</label>
                      <input
                        type="number"
                        step="0.5"
                        value={installOtd}
                        onChange={(e) => setInstallOtd(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Worn %</label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={installWornPct}
                        onChange={(e) => setInstallWornPct(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">If Cannibal</label>
                      <select
                        value={ifCannibal}
                        onChange={(e) => setIfCannibal(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                      >
                        <option value="No">No</option>
                        <option value="Yes">Yes</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Tire</label>
                      <input
                        value={installTire}
                        onChange={(e) => setInstallTire(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Tube</label>
                      <input
                        value={installTube}
                        onChange={(e) => setInstallTube(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Flap</label>
                      <input
                        value={installFlap}
                        onChange={(e) => setInstallFlap(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Wheel Rim</label>
                      <input
                        value={installWheelRim}
                        onChange={(e) => setInstallWheelRim(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Remarks</label>
                      <input
                        value={installRemarks}
                        onChange={(e) => setInstallRemarks(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
              >
                {saving ? 'Committing Atomic Update...' : 'Commit Remove & Install'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Import Remove & Install Modal */}
      {showImportModal && (
        <RemoveInstallImportModal
          data={data}
          currentUser={currentUser}
          onClose={() => setShowImportModal(false)}
          onSuccess={async (msg) => {
            await onRefresh();
            setSuccess(msg);
          }}
        />
      )}

      {/* Edit Transaction Modal */}
      {editingTx && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleEditSubmit}
            className="bg-white border border-slate-200 rounded-xl max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-[#0F1F38] text-white">
              <div>
                <h3 className="text-base font-semibold">
                  Edit Transaction {editingTx.id}
                </h3>
                <p className="text-xs text-slate-300">
                  {editingTx.unitNo} · {editingTx.componentNo || editingTx.unitNoSecondary || '-'} · {editingTx.posCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingTx(null)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto tms-scroll space-y-6">
              {editError && (
                <div className="bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-lg text-xs">
                  {editError}
                </div>
              )}

              <div className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  1. Time Progress & Meter Information
                </h4>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Date</label>
                    <input
                      type="date"
                      required
                      value={editTxDate}
                      onChange={(e) => setEditTxDate(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Start</label>
                    <input
                      type="time"
                      value={editStartTime}
                      onChange={(e) => setEditStartTime(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Finish</label>
                    <input
                      type="time"
                      value={editFinishTime}
                      onChange={(e) => setEditFinishTime(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">DUR (JAM)</label>
                    <input
                      readOnly
                      value={editDurHours}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-slate-50 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">HM</label>
                    <input
                      type="number"
                      min={0}
                      value={editHm}
                      onChange={(e) => setEditHm(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">PM KM</label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={editKm}
                      onChange={(e) => setEditKm(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md font-mono"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs font-medium text-slate-600 mb-1">Job Remarks</label>
                    <input
                      value={editJobRemarks}
                      onChange={(e) => setEditJobRemarks(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md"
                    />
                  </div>
                </div>
              </div>

              {editingTx.removeSn && (
                <div className="border border-slate-200 rounded-lg p-4 space-y-3 bg-slate-50/70">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900">
                      2. REMOVE TYRE ({editingTx.removeSn})
                    </span>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Destination</label>
                      <select
                        value={editRemoveDestination}
                        onChange={(e) => setEditRemoveDestination(e.target.value as RemoveDestination)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                      >
                        <option value="SPARE">Spare / Stock</option>
                        <option value="REPAIR">Repair</option>
                        <option value="SCRAP">Scrap</option>
                        <option value="TRANSFERRED">Transfer</option>
                        <option value="INSPECTION">Inspection / Hold</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Brand</label>
                      <input
                        value={editRemoveBrand}
                        onChange={(e) => setEditRemoveBrand(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Tire Size</label>
                      <input
                        value={editRemoveSize}
                        onChange={(e) => setEditRemoveSize(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Pattern</label>
                      <input
                        value={editRemovePattern}
                        onChange={(e) => setEditRemovePattern(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Worn %</label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={editRemoveWornPct}
                        onChange={(e) => setEditRemoveWornPct(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">RT DL (mm)</label>
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        value={editRemoveRtDl}
                        onChange={(e) => setEditRemoveRtDl(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">RT DR (mm)</label>
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        value={editRemoveRtDr}
                        onChange={(e) => setEditRemoveRtDr(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">OTD</label>
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        value={editRemoveOtd}
                        onChange={(e) => setEditRemoveOtd(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Tyre Reason</label>
                      <input
                        value={editTyreReason}
                        onChange={(e) => setEditTyreReason(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Posisi Damage</label>
                      <input
                        value={editPosisiDamage}
                        onChange={(e) => setEditPosisiDamage(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Tag Velg</label>
                      <input
                        value={editTagVelg}
                        onChange={(e) => setEditTagVelg(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Velg Reason</label>
                      <input
                        value={editVelgReason}
                        onChange={(e) => setEditVelgReason(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                      />
                    </div>
                    <div className="md:col-span-3">
                      <label className="block text-xs font-medium text-slate-600 mb-1">Remarks Tyre</label>
                      <input
                        value={editRemarksTyre}
                        onChange={(e) => setEditRemarksTyre(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                      />
                    </div>
                  </div>
                </div>
              )}

              {editingTx.installSn && (
                <div className="border border-emerald-200 rounded-lg p-4 space-y-3 bg-emerald-50/30">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900">
                      3. INSTALL TYRE ({editingTx.installSn} · {editingTx.installSource || '-'})
                    </span>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Brand</label>
                      <input
                        value={editInstallBrand}
                        onChange={(e) => setEditInstallBrand(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Tire Size</label>
                      <input
                        value={editInstallSize}
                        onChange={(e) => setEditInstallSize(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Pattern</label>
                      <input
                        value={editInstallPattern}
                        onChange={(e) => setEditInstallPattern(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">RT DR</label>
                      <input
                        type="number"
                        step="0.5"
                        value={editInstallRtDr}
                        onChange={(e) => setEditInstallRtDr(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">RT DL</label>
                      <input
                        type="number"
                        step="0.5"
                        value={editInstallRtDl}
                        onChange={(e) => setEditInstallRtDl(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">OTD</label>
                      <input
                        type="number"
                        step="0.5"
                        value={editInstallOtd}
                        onChange={(e) => setEditInstallOtd(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Worn %</label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={editInstallWornPct}
                        onChange={(e) => setEditInstallWornPct(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">If Cannibal</label>
                      <select
                        value={editIfCannibal}
                        onChange={(e) => setEditIfCannibal(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                      >
                        <option value="No">No</option>
                        <option value="Yes">Yes</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Tire</label>
                      <input
                        value={editInstallTire}
                        onChange={(e) => setEditInstallTire(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Tube</label>
                      <input
                        value={editInstallTube}
                        onChange={(e) => setEditInstallTube(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Flap</label>
                      <input
                        value={editInstallFlap}
                        onChange={(e) => setEditInstallFlap(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Wheel Rim</label>
                      <input
                        value={editInstallWheelRim}
                        onChange={(e) => setEditInstallWheelRim(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                      />
                    </div>
                    <div className="md:col-span-3">
                      <label className="block text-xs font-medium text-slate-600 mb-1">Remarks</label>
                      <input
                        value={editInstallRemarks}
                        onChange={(e) => setEditInstallRemarks(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={saving}
                onClick={() => setEditingTx(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
              >
                {saving ? 'Updating...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Transaction Confirmation Modal */}
      {deletingTx && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="space-y-1.5">
              <h3 className="text-base font-semibold text-slate-900">
                Delete Remove &amp; Install Transaction?
              </h3>
              <p className="text-xs text-slate-600">
                Transaction <span className="font-mono font-semibold">{deletingTx.id}</span> ({deletingTx.txDate} ·{' '}
                {deletingTx.unitNo} / {deletingTx.componentNo || deletingTx.unitNoSecondary || '-'} ·{' '}
                {deletingTx.posCode}) will be permanently deleted.
              </p>
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs text-slate-600 space-y-1">
                <div>
                  Install SN: <span className="font-mono text-slate-900">{deletingTx.installSn || '-'}</span>
                </div>
                <div>
                  Remove SN: <span className="font-mono text-slate-900">{deletingTx.removeSn || '-'}</span>
                </div>
                <p className="text-[11px] text-slate-500 pt-1">
                  Linked lifetime segments, stock movements, consumables, and repair/scrap records from this transaction will be reverted automatically.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setDeletingTx(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirmDelete}
                className="px-4 py-2 text-xs font-medium text-white bg-rose-600 rounded-lg hover:bg-rose-700 disabled:opacity-50"
              >
                {saving ? 'Deleting...' : 'Delete Transaction'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

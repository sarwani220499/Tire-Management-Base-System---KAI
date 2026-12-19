import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import type {
  MasterBrand,
  MasterTyre,
  MasterTyreSize,
  TmsDataState,
  TyreStatus,
  UserAccount,
} from '../types/tms';
import {
  deleteMasterBrand,
  deleteMasterTyreRecord,
  deleteMasterTyreSize,
  saveMasterBrand,
  saveMasterTyreRecord,
  saveMasterTyreSize,
  seedStarterMiningFleet,
} from '../services/tmsService';
import { SearchInput, StatusLabel } from '../components/UiPrimitives';
import { MasterDataImportModal } from '../components/MasterDataImportModal';

interface MasterDataViewProps {
  data: TmsDataState;
  currentUser: UserAccount;
  canManage: boolean;
  onRefresh: () => Promise<void>;
}

const EDITABLE_TYRE_STATUSES: TyreStatus[] = [
  'NEW_STOCK',
  'SPARE',
  'INSPECTION',
  'HOLD',
  'RESERVED',
  'REPAIR',
  'SCRAP',
  'TRANSFERRED',
];

type DeleteTarget =
  | { kind: 'brand'; item: MasterBrand }
  | { kind: 'size'; item: MasterTyreSize }
  | { kind: 'tyre'; item: MasterTyre };

export const MasterDataView: React.FC<MasterDataViewProps> = ({
  data,
  currentUser,
  canManage,
  onRefresh,
}) => {
  const [tab, setTab] = useState<'brands' | 'sizes' | 'tyres' | 'audit'>('brands');
  const [search, setSearch] = useState('');
  const [showImportModal, setShowImportModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Brand form state
  const [editingBrandId, setEditingBrandId] = useState<string | null>(null);
  const [brandName, setBrandName] = useState('');
  const [brandCode, setBrandCode] = useState('');
  const [brandCountry, setBrandCountry] = useState('');
  const [brandIsActive, setBrandIsActive] = useState(true);

  // Size form state
  const [editingSizeId, setEditingSizeId] = useState<string | null>(null);
  const [sizeCode, setSizeCode] = useState('');
  const [rimSize, setRimSize] = useState('');
  const [nominalOtd, setNominalOtd] = useState(24);
  const [patternDefault, setPatternDefault] = useState('');
  const [plyRating, setPlyRating] = useState('20PR');
  const [sizeIsActive, setSizeIsActive] = useState(true);

  // Tyre form state
  const [editingTyreSn, setEditingTyreSn] = useState<string | null>(null);
  const [tyreSn, setTyreSn] = useState('');
  const [tyreBrand, setTyreBrand] = useState('');
  const [tyreSize, setTyreSize] = useState('');
  const [tyrePattern, setTyrePattern] = useState('');
  const [tyreOtd, setTyreOtd] = useState(24);
  const [tyreCurrentTread, setTyreCurrentTread] = useState(24);
  const [tyreStatus, setTyreStatus] = useState<TyreStatus>('NEW_STOCK');
  const [tyreLifetimeKm, setTyreLifetimeKm] = useState(0);
  const [tyreUnitCost, setTyreUnitCost] = useState(0);
  const [tyreNotes, setTyreNotes] = useState('');

  const resetBrandForm = () => {
    setEditingBrandId(null);
    setBrandName('');
    setBrandCode('');
    setBrandCountry('');
    setBrandIsActive(true);
  };

  const resetSizeForm = () => {
    setEditingSizeId(null);
    setSizeCode('');
    setRimSize('');
    setNominalOtd(24);
    setPatternDefault('');
    setPlyRating('20PR');
    setSizeIsActive(true);
  };

  const resetTyreForm = () => {
    setEditingTyreSn(null);
    setTyreSn('');
    setTyreBrand('');
    setTyreSize('');
    setTyrePattern('');
    setTyreOtd(24);
    setTyreCurrentTread(24);
    setTyreStatus('NEW_STOCK');
    setTyreLifetimeKm(0);
    setTyreUnitCost(0);
    setTyreNotes('');
  };

  const startEditBrand = (b: MasterBrand) => {
    setError('');
    setEditingBrandId(b.id);
    setBrandName(b.name);
    setBrandCode(b.code);
    setBrandCountry(b.country || '');
    setBrandIsActive(b.isActive);
  };

  const startEditSize = (s: MasterTyreSize) => {
    setError('');
    setEditingSizeId(s.id);
    setSizeCode(s.sizeCode);
    setRimSize(s.rimSize || '');
    setNominalOtd(s.nominalOtd);
    setPatternDefault(s.patternDefault || '');
    setPlyRating(s.plyRating || '');
    setSizeIsActive(s.isActive);
  };

  const startEditTyre = (t: MasterTyre) => {
    setError('');
    setEditingTyreSn(t.sn);
    setTyreSn(t.sn);
    setTyreBrand(t.brand);
    setTyreSize(t.size);
    setTyrePattern(t.pattern);
    setTyreOtd(t.otd);
    setTyreCurrentTread(t.currentTreadDepth ?? t.otd);
    setTyreStatus(t.status);
    setTyreLifetimeKm(t.accumulatedLifetimeKm || 0);
    setTyreUnitCost(t.unitCost || 0);
    setTyreNotes(t.notes || '');
  };

  const handleSaveBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSaving(true);
    try {
      await saveMasterBrand(
        {
          id: editingBrandId || undefined,
          name: brandName,
          code: brandCode,
          country: brandCountry,
          isActive: brandIsActive,
        },
        currentUser,
      );
      await onRefresh();
      setNotice(
        editingBrandId
          ? `Brand "${brandName}" updated.`
          : `Brand "${brandName}" added.`,
      );
      resetBrandForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save brand.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSize = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSaving(true);
    try {
      await saveMasterTyreSize(
        {
          id: editingSizeId || undefined,
          sizeCode,
          rimSize,
          nominalOtd,
          patternDefault,
          plyRating,
          isActive: sizeIsActive,
        },
        currentUser,
      );
      await onRefresh();
      setNotice(
        editingSizeId
          ? `Tyre size "${sizeCode}" updated.`
          : `Tyre size "${sizeCode}" added.`,
      );
      resetSizeForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save tyre size.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTyre = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSaving(true);
    try {
      const existing = editingTyreSn
        ? data.tyres.find((t) => t.sn === editingTyreSn)
        : data.tyres.find((t) => t.sn.toUpperCase() === tyreSn.trim().toUpperCase());
      await saveMasterTyreRecord(
        {
          sn: tyreSn,
          brand: tyreBrand,
          size: tyreSize,
          pattern: tyrePattern,
          otd: tyreOtd,
          currentTreadDepth: tyreCurrentTread,
          status: tyreStatus,
          accumulatedLifetimeKm: tyreLifetimeKm,
          unitCost: tyreUnitCost,
          notes: tyreNotes,
        },
        existing,
        currentUser,
      );
      await onRefresh();
      setNotice(
        editingTyreSn
          ? `Tyre SN "${tyreSn.toUpperCase()}" updated.`
          : `Tyre SN "${tyreSn.toUpperCase()}" saved.`,
      );
      resetTyreForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save tyre record.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setError('');
    setNotice('');
    setSaving(true);
    try {
      if (deleteTarget.kind === 'brand') {
        await deleteMasterBrand(deleteTarget.item, currentUser);
        if (editingBrandId === deleteTarget.item.id) resetBrandForm();
        setNotice(`Brand "${deleteTarget.item.name}" deleted.`);
      } else if (deleteTarget.kind === 'size') {
        await deleteMasterTyreSize(deleteTarget.item, currentUser);
        if (editingSizeId === deleteTarget.item.id) resetSizeForm();
        setNotice(`Tyre size "${deleteTarget.item.sizeCode}" deleted.`);
      } else {
        await deleteMasterTyreRecord(deleteTarget.item, currentUser);
        if (editingTyreSn === deleteTarget.item.sn) resetTyreForm();
        setNotice(`Tyre SN "${deleteTarget.item.sn}" deleted.`);
      }
      await onRefresh();
      setDeleteTarget(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete record.');
      setDeleteTarget(null);
    } finally {
      setSaving(false);
    }
  };

  const handleSeed = async () => {
    setError('');
    setNotice('');
    setSaving(true);
    try {
      await seedStarterMiningFleet(currentUser);
      await onRefresh();
      setNotice('Starter mining fleet data initialized.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load starter fleet data.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();
    const brandRows = data.brands.map((b) => ({
      Code: b.code,
      'Brand Name': b.name,
      Country: b.country || '',
      Status: b.isActive ? 'Active' : 'Inactive',
    }));
    const sizeRows = data.sizes.map((s) => ({
      'Size Code': s.sizeCode,
      'Rim Size': s.rimSize || '',
      'Nominal OTD (mm)': s.nominalOtd,
      'Default Pattern': s.patternDefault || '',
      'Ply Rating': s.plyRating || '',
      Status: s.isActive ? 'Active' : 'Inactive',
    }));
    const tyreRows = data.tyres.map((t) => ({
      SN: t.sn,
      Brand: t.brand,
      Size: t.size,
      Pattern: t.pattern,
      'OTD (mm)': t.otd,
      'Current Tread (mm)': t.currentTreadDepth ?? t.otd,
      Status: t.status,
      'Source Type': t.sourceType || '',
      Condition: t.condition || '',
      'Lifetime KM': t.accumulatedLifetimeKm || 0,
      'Unit Cost': t.unitCost || 0,
      'Received Date': t.receivedDate || '',
      'Current Unit': t.currentUnitNo || '',
      'Current Component': t.currentComponentNo || '',
      'Current POS': t.currentPosCode || '',
      Notes: t.notes || '',
    }));

    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(brandRows), 'Master Brands');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sizeRows), 'Tyre Sizes');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(tyreRows), 'Master Tyres');
    XLSX.writeFile(wb, `Master_Data_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const q = search.trim().toLowerCase();

  const filteredBrands = useMemo(
    () =>
      data.brands.filter(
        (b) =>
          !q ||
          b.code.toLowerCase().includes(q) ||
          b.name.toLowerCase().includes(q) ||
          (b.country || '').toLowerCase().includes(q),
      ),
    [data.brands, q],
  );

  const filteredSizes = useMemo(
    () =>
      data.sizes.filter(
        (s) =>
          !q ||
          s.sizeCode.toLowerCase().includes(q) ||
          (s.rimSize || '').toLowerCase().includes(q) ||
          (s.patternDefault || '').toLowerCase().includes(q) ||
          (s.plyRating || '').toLowerCase().includes(q),
      ),
    [data.sizes, q],
  );

  const filteredTyres = useMemo(
    () =>
      data.tyres.filter(
        (t) =>
          !q ||
          t.sn.toLowerCase().includes(q) ||
          t.brand.toLowerCase().includes(q) ||
          t.size.toLowerCase().includes(q) ||
          t.pattern.toLowerCase().includes(q) ||
          t.status.toLowerCase().includes(q) ||
          (t.currentComponentNo || '').toLowerCase().includes(q),
      ),
    [data.tyres, q],
  );

  const filteredAudit = useMemo(
    () =>
      data.auditLogs.filter(
        (a) =>
          !q ||
          a.module.toLowerCase().includes(q) ||
          a.action.toLowerCase().includes(q) ||
          a.summary.toLowerCase().includes(q) ||
          (a.actorEmail || '').toLowerCase().includes(q),
      ),
    [data.auditLogs, q],
  );

  const editingRunningTyre =
    editingTyreSn !== null &&
    data.tyres.find((t) => t.sn === editingTyreSn)?.status === 'RUNNING';

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit overflow-x-auto max-w-full">
          {[
            { id: 'brands', label: `Master Brands (${data.brands.length})` },
            { id: 'sizes', label: `Tyre Sizes (${data.sizes.length})` },
            { id: 'tyres', label: `Master Tyres (${data.tyres.length})` },
            { id: 'audit', label: `Audit Trail (${data.auditLogs.length})` },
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
          <div className="w-60">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search brand, size, SN, audit..."
            />
          </div>

          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-slate-600" />
            Export Excel
          </button>

          {canManage && (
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
                disabled={saving}
                onClick={handleSeed}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
              >
                <Database className="w-3.5 h-3.5 text-emerald-700" />
                {saving ? 'Initializing...' : 'Load Starter Fleet Data'}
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

      {/* BRANDS TAB */}
      {tab === 'brands' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {canManage && (
            <form
              onSubmit={handleSaveBrand}
              className="bg-white border border-slate-200 rounded-lg p-5 space-y-3 h-fit"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">
                  {editingBrandId ? 'Edit Tyre Brand' : 'Add Tyre Brand'}
                </h3>
                {editingBrandId && (
                  <button
                    type="button"
                    onClick={resetBrandForm}
                    className="text-xs text-slate-500 hover:text-slate-800"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Brand Name</label>
                <input
                  required
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  placeholder="e.g. Yokohama"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Code</label>
                <input
                  required
                  value={brandCode}
                  onChange={(e) => setBrandCode(e.target.value)}
                  placeholder="e.g. YKH"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Country</label>
                <input
                  value={brandCountry}
                  onChange={(e) => setBrandCountry(e.target.value)}
                  placeholder="e.g. Japan"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={brandIsActive}
                  onChange={(e) => setBrandIsActive(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600"
                />
                Active Brand
              </label>
              <button
                type="submit"
                disabled={saving}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                {editingBrandId ? 'Update Brand' : 'Save Brand'}
              </button>
            </form>
          )}

          <div
            className={`${
              canManage ? 'lg:col-span-2' : 'lg:col-span-3'
            } bg-white border border-slate-200 rounded-lg overflow-hidden`}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="text-left font-medium px-4 py-2.5">Code</th>
                    <th className="text-left font-medium px-4 py-2.5">Brand Name</th>
                    <th className="text-left font-medium px-4 py-2.5">Country</th>
                    <th className="text-left font-medium px-4 py-2.5">Status</th>
                    {canManage && <th className="text-right font-medium px-4 py-2.5">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredBrands.length === 0 ? (
                    <tr>
                      <td
                        colSpan={canManage ? 5 : 4}
                        className="px-4 py-8 text-center text-slate-400"
                      >
                        No brand records match your filter.
                      </td>
                    </tr>
                  ) : (
                    filteredBrands.map((b) => (
                      <tr key={b.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">
                          {b.code}
                        </td>
                        <td className="px-4 py-2.5 font-medium">{b.name}</td>
                        <td className="px-4 py-2.5 text-slate-600">{b.country || '-'}</td>
                        <td className="px-4 py-2.5">
                          <StatusLabel status={b.isActive ? 'Active' : 'Inactive'} />
                        </td>
                        {canManage && (
                          <td className="px-4 py-2.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => startEditBrand(b)}
                                title="Edit brand"
                                className="p-1.5 rounded-md text-slate-600 hover:text-emerald-700 hover:bg-emerald-50"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget({ kind: 'brand', item: b })}
                                title="Delete brand"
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
        </div>
      )}

      {/* TYRE SIZES TAB */}
      {tab === 'sizes' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {canManage && (
            <form
              onSubmit={handleSaveSize}
              className="bg-white border border-slate-200 rounded-lg p-5 space-y-3 h-fit"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">
                  {editingSizeId ? 'Edit Tyre Size' : 'Add Tyre Size'}
                </h3>
                {editingSizeId && (
                  <button
                    type="button"
                    onClick={resetSizeForm}
                    className="text-xs text-slate-500 hover:text-slate-800"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Size Code</label>
                <input
                  required
                  value={sizeCode}
                  onChange={(e) => setSizeCode(e.target.value)}
                  placeholder="e.g. 11.00R20"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Rim Size</label>
                  <input
                    value={rimSize}
                    onChange={(e) => setRimSize(e.target.value)}
                    placeholder="8.0-20"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Nominal OTD (mm)
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    step="0.5"
                    value={nominalOtd}
                    onChange={(e) => setNominalOtd(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Default Pattern
                  </label>
                  <input
                    value={patternDefault}
                    onChange={(e) => setPatternDefault(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Ply Rating
                  </label>
                  <input
                    value={plyRating}
                    onChange={(e) => setPlyRating(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={sizeIsActive}
                  onChange={(e) => setSizeIsActive(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600"
                />
                Active Tyre Size
              </label>
              <button
                type="submit"
                disabled={saving}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                {editingSizeId ? 'Update Tyre Size' : 'Save Tyre Size'}
              </button>
            </form>
          )}

          <div
            className={`${
              canManage ? 'lg:col-span-2' : 'lg:col-span-3'
            } bg-white border border-slate-200 rounded-lg overflow-hidden`}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="text-left font-medium px-4 py-2.5">Size Code</th>
                    <th className="text-left font-medium px-4 py-2.5">Rim</th>
                    <th className="text-right font-medium px-4 py-2.5">Nominal OTD</th>
                    <th className="text-left font-medium px-4 py-2.5">Default Pattern</th>
                    <th className="text-left font-medium px-4 py-2.5">Ply</th>
                    <th className="text-left font-medium px-4 py-2.5">Status</th>
                    {canManage && <th className="text-right font-medium px-4 py-2.5">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSizes.length === 0 ? (
                    <tr>
                      <td
                        colSpan={canManage ? 7 : 6}
                        className="px-4 py-8 text-center text-slate-400"
                      >
                        No tyre sizes match your filter.
                      </td>
                    </tr>
                  ) : (
                    filteredSizes.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">
                          {s.sizeCode}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-slate-600">
                          {s.rimSize || '-'}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                          {s.nominalOtd} mm
                        </td>
                        <td className="px-4 py-2.5">{s.patternDefault || '-'}</td>
                        <td className="px-4 py-2.5 font-mono">{s.plyRating || '-'}</td>
                        <td className="px-4 py-2.5">
                          <StatusLabel status={s.isActive ? 'Active' : 'Inactive'} />
                        </td>
                        {canManage && (
                          <td className="px-4 py-2.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => startEditSize(s)}
                                title="Edit size"
                                className="p-1.5 rounded-md text-slate-600 hover:text-emerald-700 hover:bg-emerald-50"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget({ kind: 'size', item: s })}
                                title="Delete size"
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
        </div>
      )}

      {/* MASTER TYRES (SN) TAB */}
      {tab === 'tyres' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {canManage && (
            <form
              onSubmit={handleSaveTyre}
              className="bg-white border border-slate-200 rounded-lg p-5 space-y-3 h-fit"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">
                  {editingTyreSn ? `Edit Tyre ${editingTyreSn}` : 'Register Tyre SN'}
                </h3>
                {editingTyreSn && (
                  <button
                    type="button"
                    onClick={resetTyreForm}
                    className="text-xs text-slate-500 hover:text-slate-800"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Serial Number (SN)
                </label>
                <input
                  required
                  disabled={Boolean(editingTyreSn)}
                  value={tyreSn}
                  onChange={(e) => setTyreSn(e.target.value)}
                  placeholder="e.g. BRG-240901"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono uppercase disabled:bg-slate-100"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Brand</label>
                  <input
                    required
                    list="master-brand-options"
                    value={tyreBrand}
                    onChange={(e) => setTyreBrand(e.target.value)}
                    placeholder="Bridgestone"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                  <datalist id="master-brand-options">
                    {data.brands.map((b) => (
                      <option key={b.id} value={b.name} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Size</label>
                  <input
                    required
                    list="master-size-options"
                    value={tyreSize}
                    onChange={(e) => setTyreSize(e.target.value)}
                    placeholder="11.00R20"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
                  />
                  <datalist id="master-size-options">
                    {data.sizes.map((s) => (
                      <option key={s.id} value={s.sizeCode} />
                    ))}
                  </datalist>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Pattern</label>
                  <input
                    value={tyrePattern}
                    onChange={(e) => setTyrePattern(e.target.value)}
                    placeholder="M840 / LUG"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Status</label>
                  {editingRunningTyre ? (
                    <input
                      readOnly
                      value="RUNNING (Unit Mounted)"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-slate-100 text-slate-700"
                    />
                  ) : (
                    <select
                      value={tyreStatus}
                      onChange={(e) => setTyreStatus(e.target.value as TyreStatus)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      {EDITABLE_TYRE_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    OTD (mm)
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    step="0.5"
                    value={tyreOtd}
                    onChange={(e) => setTyreOtd(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Current Tread (mm)
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    step="0.5"
                    value={tyreCurrentTread}
                    onChange={(e) => setTyreCurrentTread(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Lifetime KM
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={tyreLifetimeKm}
                    onChange={(e) => setTyreLifetimeKm(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Unit Cost
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={tyreUnitCost}
                    onChange={(e) => setTyreUnitCost(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Notes</label>
                <input
                  value={tyreNotes}
                  onChange={(e) => setTyreNotes(e.target.value)}
                  placeholder="Optional remarks..."
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                {editingTyreSn ? 'Update Tyre SN' : 'Save Tyre SN'}
              </button>
            </form>
          )}

          <div
            className={`${
              canManage ? 'lg:col-span-2' : 'lg:col-span-3'
            } bg-white border border-slate-200 rounded-lg overflow-hidden`}
          >
            <div className="overflow-x-auto tms-scroll">
              <table className="w-full text-xs whitespace-nowrap">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="text-left font-medium px-3 py-2.5">SN</th>
                    <th className="text-left font-medium px-3 py-2.5">Brand</th>
                    <th className="text-left font-medium px-3 py-2.5">Size</th>
                    <th className="text-left font-medium px-3 py-2.5">Pattern</th>
                    <th className="text-right font-medium px-3 py-2.5">Tread / OTD</th>
                    <th className="text-right font-medium px-3 py-2.5">Lifetime KM</th>
                    <th className="text-left font-medium px-3 py-2.5">Location</th>
                    <th className="text-left font-medium px-3 py-2.5">Status</th>
                    {canManage && <th className="text-right font-medium px-3 py-2.5">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTyres.length === 0 ? (
                    <tr>
                      <td
                        colSpan={canManage ? 9 : 8}
                        className="px-4 py-8 text-center text-slate-400"
                      >
                        No master tyre SN records match your filter.
                      </td>
                    </tr>
                  ) : (
                    filteredTyres.map((t) => (
                      <tr key={t.sn} className="hover:bg-slate-50">
                        <td className="px-3 py-2.5 font-mono font-semibold text-slate-900">
                          {t.sn}
                        </td>
                        <td className="px-3 py-2.5">{t.brand}</td>
                        <td className="px-3 py-2.5 font-mono">{t.size}</td>
                        <td className="px-3 py-2.5 text-slate-600">{t.pattern || '-'}</td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                          {t.currentTreadDepth ?? t.otd} / {t.otd} mm
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                          {(t.accumulatedLifetimeKm || 0).toLocaleString()}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-slate-600">
                          {t.currentComponentNo
                            ? `${t.currentComponentNo} ${t.currentPosCode || ''}`
                            : '-'}
                        </td>
                        <td className="px-3 py-2.5">
                          <StatusLabel status={t.status} />
                        </td>
                        {canManage && (
                          <td className="px-3 py-2.5 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => startEditTyre(t)}
                                title="Edit tyre"
                                className="p-1.5 rounded-md text-slate-600 hover:text-emerald-700 hover:bg-emerald-50"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={t.status === 'RUNNING'}
                                onClick={() => setDeleteTarget({ kind: 'tyre', item: t })}
                                title={
                                  t.status === 'RUNNING'
                                    ? 'Remove mounted tyre before deleting'
                                    : 'Delete tyre'
                                }
                                className="p-1.5 rounded-md text-slate-600 hover:text-rose-700 hover:bg-rose-50 disabled:opacity-30 disabled:pointer-events-none"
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
        </div>
      )}

      {/* AUDIT TRAIL TAB */}
      {tab === 'audit' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto tms-scroll">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left font-medium px-4 py-2.5">Timestamp</th>
                  <th className="text-left font-medium px-4 py-2.5">Module</th>
                  <th className="text-left font-medium px-4 py-2.5">Action</th>
                  <th className="text-left font-medium px-4 py-2.5">Actor</th>
                  <th className="text-left font-medium px-4 py-2.5">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAudit.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                      No audit log entries found.
                    </td>
                  </tr>
                ) : (
                  filteredAudit.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {(a.createdAt || '').slice(0, 19).replace('T', ' ')}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                        {a.module}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-slate-700 whitespace-nowrap">
                        {a.action}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">
                        {a.actorEmail || a.actorUid} ({a.actorRole || '-'})
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">{a.summary}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Import Master Data Modal */}
      {showImportModal && (
        <MasterDataImportModal
          data={data}
          currentUser={currentUser}
          onClose={() => setShowImportModal(false)}
          onSuccess={async (msg) => {
            await onRefresh();
            setNotice(msg);
          }}
        />
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-slate-900">Confirm Deletion</h3>
              <p className="text-xs text-slate-600">
                {deleteTarget.kind === 'brand' &&
                  `Delete brand "${deleteTarget.item.name}" (${deleteTarget.item.code})?`}
                {deleteTarget.kind === 'size' &&
                  `Delete tyre size "${deleteTarget.item.sizeCode}"?`}
                {deleteTarget.kind === 'tyre' &&
                  `Delete tyre Serial Number "${deleteTarget.item.sn}" (${deleteTarget.item.brand} ${deleteTarget.item.size}) from Master Tyres?`}
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setDeleteTarget(null)}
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
                {saving ? 'Deleting...' : 'Delete Record'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

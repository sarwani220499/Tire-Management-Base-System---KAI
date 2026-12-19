import React, { useMemo, useState } from 'react';
import { Plus, Layers, Truck, Grid, FileSpreadsheet, Download, CheckCircle2 } from 'lucide-react';
import * as XLSX from 'xlsx';
import type {
  MasterPosition,
  MasterSet,
  MasterUnit,
  MasterVessel,
  TmsDataState,
  UserAccount,
} from '../types/tms';
import {
  saveMasterSet,
  saveMasterUnitWithPositions,
  saveMasterVesselWithPositions,
} from '../services/tmsService';
import { KpiStatCard, SearchInput, StatusLabel } from '../components/UiPrimitives';
import { UnitPopulationImportModal } from '../components/UnitPopulationImportModal';

interface UnitPopulationViewProps {
  data: TmsDataState;
  currentUser: UserAccount;
  canEdit: boolean;
  onRefresh: () => Promise<void>;
}

export const UnitPopulationView: React.FC<UnitPopulationViewProps> = ({
  data,
  currentUser,
  canEdit,
  onRefresh,
}) => {
  const [tab, setTab] = useState<'sets' | 'units' | 'vessels' | 'positions'>('sets');
  const [search, setSearch] = useState('');
  const [selectedComponentId, setSelectedComponentId] = useState<string>('ALL');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showImportModal, setShowImportModal] = useState(false);

  // Form modals
  const [showUnitForm, setShowUnitForm] = useState(false);
  const [unitForm, setUnitForm] = useState<{
    id?: string;
    unitNo: string;
    model: string;
    currentPmKm: number;
    currentHm: number;
    positionsCount: number;
    axleConfig: string;
    status: 'Active' | 'Inactive' | 'Maintenance';
  }>({
    unitNo: '',
    model: 'Volvo FH16 Hauler',
    currentPmKm: 0,
    currentHm: 0,
    positionsCount: 10,
    axleConfig: '6x4 (2 Steer + 8 Drive)',
    status: 'Active',
  });

  const [showVesselForm, setShowVesselForm] = useState(false);
  const [vesselForm, setVesselForm] = useState<{
    id?: string;
    vesselNo: string;
    componentType: 'V1' | 'DL' | 'V2';
    model: string;
    positionsCount: number;
    axleConfig: string;
    status: 'Active' | 'Inactive' | 'Maintenance';
  }>({
    vesselNo: '',
    componentType: 'V1',
    model: 'Side Tipper 65T',
    positionsCount: 12,
    axleConfig: 'Tri-Axle Dual',
    status: 'Active',
  });

  const [showSetForm, setShowSetForm] = useState(false);
  const [setForm, setSetForm] = useState<{
    id?: string;
    setCode: string;
    pmId: string;
    v1Id: string;
    dlId: string;
    v2Id: string;
    status: 'Active' | 'Inactive';
  }>({
    setCode: '',
    pmId: '',
    v1Id: '',
    dlId: '',
    v2Id: '',
    status: 'Active',
  });

  const populationTotals = useMemo(() => {
    const activeUnits = data.units.filter((u) => u.status === 'Active');
    const pmPositions = activeUnits.reduce((sum, u) => sum + u.positionsCount, 0);
    const v1Positions = data.vessels
      .filter((v) => v.componentType === 'V1' && v.status === 'Active')
      .reduce((sum, v) => sum + v.positionsCount, 0);
    const dlPositions = data.vessels
      .filter((v) => v.componentType === 'DL' && v.status === 'Active')
      .reduce((sum, v) => sum + v.positionsCount, 0);
    const v2Positions = data.vessels
      .filter((v) => v.componentType === 'V2' && v.status === 'Active')
      .reduce((sum, v) => sum + v.positionsCount, 0);
    const installedCount = data.positions.filter((p) => Boolean(p.activeTyreSn)).length;

    return {
      totalFleetPositions: pmPositions + v1Positions + dlPositions + v2Positions,
      pmPositions,
      v1Positions,
      dlPositions,
      v2Positions,
      installedCount,
    };
  }, [data.units, data.vessels, data.positions]);

  const filteredSets = useMemo(() => {
    const q = search.toLowerCase();
    return data.sets.filter(
      (s) =>
        s.setCode.toLowerCase().includes(q) ||
        s.pmNo.toLowerCase().includes(q) ||
        (s.v1No || '').toLowerCase().includes(q) ||
        (s.dlNo || '').toLowerCase().includes(q) ||
        (s.v2No || '').toLowerCase().includes(q),
    );
  }, [data.sets, search]);

  const filteredUnits = useMemo(() => {
    const q = search.toLowerCase();
    return data.units.filter(
      (u) => u.unitNo.toLowerCase().includes(q) || (u.model || '').toLowerCase().includes(q),
    );
  }, [data.units, search]);

  const filteredVessels = useMemo(() => {
    const q = search.toLowerCase();
    return data.vessels.filter(
      (v) =>
        v.vesselNo.toLowerCase().includes(q) ||
        v.componentType.toLowerCase().includes(q) ||
        (v.model || '').toLowerCase().includes(q),
    );
  }, [data.vessels, search]);

  const filteredPositions = useMemo(() => {
    const q = search.toLowerCase();
    return data.positions
      .filter((p) => {
        if (selectedComponentId !== 'ALL' && p.componentId !== selectedComponentId) return false;
        if (!q) return true;
        return (
          p.componentNo.toLowerCase().includes(q) ||
          p.posCode.toLowerCase().includes(q) ||
          (p.activeTyreSn || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.componentNo.localeCompare(b.componentNo) || a.posOrder - b.posOrder);
  }, [data.positions, selectedComponentId, search]);

  const handleSaveUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await saveMasterUnitWithPositions(unitForm, data.positions, currentUser);
      await onRefresh();
      setShowUnitForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save Prime Mover');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveVessel = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await saveMasterVesselWithPositions(vesselForm, data.positions, currentUser);
      await onRefresh();
      setShowVesselForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save Vessel');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSet = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const pm = data.units.find((u) => u.id === setForm.pmId);
    if (!pm) {
      setError('Select a Prime Mover for this fleet combination.');
      return;
    }
    setSaving(true);
    try {
      await saveMasterSet(
        {
          id: setForm.id,
          setCode: setForm.setCode,
          pm,
          v1: data.vessels.find((v) => v.id === setForm.v1Id),
          dl: data.vessels.find((v) => v.id === setForm.dlId),
          v2: data.vessels.find((v) => v.id === setForm.v2Id),
          status: setForm.status,
        },
        currentUser,
      );
      await onRefresh();
      setShowSetForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save Vehicle Set');
    } finally {
      setSaving(false);
    }
  };

  const handleExportPopulationExcel = () => {
    const wb = XLSX.utils.book_new();
    const setsSheet = XLSX.utils.json_to_sheet(
      data.sets.map((s) => ({
        'Set Code': s.setCode,
        'Prime Mover (PM)': s.pmNo,
        'Vessel 1 (V1)': s.v1No || '',
        'Dolly (DL)': s.dlNo || '',
        'Vessel 2 (V2)': s.v2No || '',
        'Effective Date': s.effectiveDate || '',
        Status: s.status,
      })),
    );
    const pmSheet = XLSX.utils.json_to_sheet(
      data.units.map((u) => ({
        'PM Unit No': u.unitNo,
        Model: u.model || '',
        'Axle Config': u.axleConfig || '',
        Positions: u.positionsCount,
        'Current KM': u.currentPmKm,
        'Current HM': u.currentHm || 0,
        Status: u.status,
        Notes: u.notes || '',
      })),
    );
    const vesselSheet = XLSX.utils.json_to_sheet(
      data.vessels.map((v) => ({
        'Vessel / Dolly ID': v.vesselNo,
        Type: v.componentType,
        Model: v.model || '',
        'Axle Config': v.axleConfig || '',
        Positions: v.positionsCount,
        Status: v.status,
        Notes: v.notes || '',
      })),
    );
    XLSX.utils.book_append_sheet(wb, setsSheet, 'Fleet Combinations');
    XLSX.utils.book_append_sheet(wb, pmSheet, 'Prime Movers');
    XLSX.utils.book_append_sheet(wb, vesselSheet, 'Vessels & Dollies');
    XLSX.writeFile(wb, `Unit_Population_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <div className="space-y-6">
      {/* Fleet Tyre Population Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        <KpiStatCard
          label="Total Fleet Positions"
          value={populationTotals.totalFleetPositions}
          subtext={`${populationTotals.installedCount} tyres mounted`}
          accent="emerald"
        />
        <KpiStatCard
          label="Prime Mover (PM)"
          value={`${data.units.length} units`}
          subtext={`${populationTotals.pmPositions} tyre positions`}
        />
        <KpiStatCard
          label="Vessel 1 (V1)"
          value={`${data.vessels.filter((v) => v.componentType === 'V1').length} units`}
          subtext={`${populationTotals.v1Positions} tyre positions`}
        />
        <KpiStatCard
          label="Dolly (DL)"
          value={`${data.vessels.filter((v) => v.componentType === 'DL').length} units`}
          subtext={`${populationTotals.dlPositions} tyre positions`}
        />
        <KpiStatCard
          label="Vessel 2 (V2)"
          value={`${data.vessels.filter((v) => v.componentType === 'V2').length} units`}
          subtext={`${populationTotals.v2Positions} tyre positions`}
        />
        <KpiStatCard
          label="Configured Sets"
          value={data.sets.filter((s) => s.status === 'Active').length}
          subtext={`${data.sets.length} total combinations`}
        />
      </div>

      {/* Controls & Tabs */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit max-w-full overflow-x-auto">
            {[
              { id: 'sets', label: 'Fleet Combinations (Sets)' },
              { id: 'units', label: 'Prime Movers (PM)' },
              { id: 'vessels', label: 'Vessels & Dollies (V1/DL/V2)' },
              { id: 'positions', label: 'Axle & Position Map' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as typeof tab)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  tab === item.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="w-full lg:w-64 shrink-0">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search unit, vessel, set, SN..."
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleExportPopulationExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export Excel
          </button>
          {canEdit && (
            <>
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setNotice('');
                  setShowImportModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-600/30 bg-emerald-50 text-emerald-800 text-xs font-medium hover:bg-emerald-100/70 whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Import Excel
              </button>
              <button
                type="button"
                onClick={() => {
                  setUnitForm({
                    unitNo: '',
                    model: 'Volvo FH16 Hauler',
                    currentPmKm: 0,
                    currentHm: 0,
                    positionsCount: 10,
                    axleConfig: '6x4 (2 Steer + 8 Drive)',
                    status: 'Active',
                  });
                  setShowUnitForm(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 whitespace-nowrap"
              >
                <Truck className="w-3.5 h-3.5" />
                Add PM
              </button>
              <button
                type="button"
                onClick={() => {
                  setVesselForm({
                    vesselNo: '',
                    componentType: 'V1',
                    model: 'Side Tipper 65T',
                    positionsCount: 12,
                    axleConfig: 'Tri-Axle Dual',
                    status: 'Active',
                  });
                  setShowVesselForm(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 whitespace-nowrap"
              >
                <Layers className="w-3.5 h-3.5" />
                Add V1 / DL / V2
              </button>
              <button
                type="button"
                onClick={() => {
                  setSetForm({
                    setCode: '',
                    pmId: data.units[0]?.id || '',
                    v1Id: '',
                    dlId: '',
                    v2Id: '',
                    status: 'Active',
                  });
                  setShowSetForm(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Configure Set
              </button>
            </>
          )}
        </div>
      </div>

      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-lg text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-lg text-xs">
          {error}
        </div>
      )}

      {/* TAB 1: Fleet Combinations (Sets) */}
      {tab === 'sets' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left font-medium px-4 py-3">Set Code</th>
                  <th className="text-left font-medium px-4 py-3">Prime Mover (PM)</th>
                  <th className="text-left font-medium px-4 py-3">Vessel 1 (V1)</th>
                  <th className="text-left font-medium px-4 py-3">Dolly (DL)</th>
                  <th className="text-left font-medium px-4 py-3">Vessel 2 (V2)</th>
                  <th className="text-right font-medium px-4 py-3">Total Tyre Pos</th>
                  <th className="text-right font-medium px-4 py-3">Mounted</th>
                  <th className="text-left font-medium px-4 py-3">Effective Date</th>
                  <th className="text-left font-medium px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSets.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                      No vehicle combinations configured yet.
                    </td>
                  </tr>
                ) : (
                  filteredSets.map((s) => {
                    const compIds = [s.pmId, s.v1Id, s.dlId, s.v2Id].filter(Boolean);
                    const mounted = data.positions.filter(
                      (p) => compIds.includes(p.componentId) && Boolean(p.activeTyreSn),
                    ).length;
                    return (
                      <tr key={s.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-semibold text-slate-900">{s.setCode}</td>
                        <td className="px-4 py-3 font-mono text-slate-800">{s.pmNo}</td>
                        <td className="px-4 py-3 font-mono text-slate-700">{s.v1No || '-'}</td>
                        <td className="px-4 py-3 font-mono text-slate-700">{s.dlNo || '-'}</td>
                        <td className="px-4 py-3 font-mono text-slate-700">{s.v2No || '-'}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                          {s.totalPositions}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700 font-medium">
                          {mounted} / {s.totalPositions}
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums text-slate-600">
                          {s.effectiveDate || '-'}
                        </td>
                        <td className="px-4 py-3">
                          <StatusLabel status={s.status} />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: Prime Movers */}
      {tab === 'units' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left font-medium px-4 py-3">PM Unit No</th>
                  <th className="text-left font-medium px-4 py-3">Model</th>
                  <th className="text-left font-medium px-4 py-3">Axle Config</th>
                  <th className="text-right font-medium px-4 py-3">Positions</th>
                  <th className="text-right font-medium px-4 py-3">Current KM</th>
                  <th className="text-right font-medium px-4 py-3">Current HM</th>
                  <th className="text-left font-medium px-4 py-3">Status</th>
                  {canEdit && <th className="text-right font-medium px-4 py-3">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUnits.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                      No Prime Movers registered.
                    </td>
                  </tr>
                ) : (
                  filteredUnits.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-semibold font-mono text-slate-900">{u.unitNo}</td>
                      <td className="px-4 py-3 text-slate-700">{u.model || '-'}</td>
                      <td className="px-4 py-3 text-slate-600">{u.axleConfig || '-'}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">
                        {u.positionsCount} (POS 1–{u.positionsCount})
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">
                        {u.currentPmKm.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600">
                        {(u.currentHm || 0).toLocaleString()}
                      </td>
                      <td className="px-4 py-3">
                        <StatusLabel status={u.status} />
                      </td>
                      {canEdit && (
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setUnitForm({
                                id: u.id,
                                unitNo: u.unitNo,
                                model: u.model || '',
                                currentPmKm: u.currentPmKm,
                                currentHm: u.currentHm || 0,
                                positionsCount: u.positionsCount,
                                axleConfig: u.axleConfig || '',
                                status: u.status,
                              });
                              setShowUnitForm(true);
                            }}
                            className="text-emerald-700 hover:text-emerald-800 font-medium"
                          >
                            Edit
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
      )}

      {/* TAB 3: Vessels & Dollies */}
      {tab === 'vessels' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left font-medium px-4 py-3">Vessel / Dolly ID</th>
                  <th className="text-left font-medium px-4 py-3">Type</th>
                  <th className="text-left font-medium px-4 py-3">Model</th>
                  <th className="text-left font-medium px-4 py-3">Axle Config</th>
                  <th className="text-right font-medium px-4 py-3">Positions</th>
                  <th className="text-left font-medium px-4 py-3">Coupled PM</th>
                  <th className="text-left font-medium px-4 py-3">Status</th>
                  {canEdit && <th className="text-right font-medium px-4 py-3">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredVessels.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                      No Vessels or Dollies registered.
                    </td>
                  </tr>
                ) : (
                  filteredVessels.map((v) => {
                    const coupledSet = data.sets.find(
                      (s) =>
                        s.status === 'Active' &&
                        (s.v1Id === v.id || s.dlId === v.id || s.v2Id === v.id),
                    );
                    return (
                      <tr key={v.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-semibold font-mono text-slate-900">
                          {v.vesselNo}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-700">{v.componentType}</td>
                        <td className="px-4 py-3 text-slate-600">{v.model || '-'}</td>
                        <td className="px-4 py-3 text-slate-600">{v.axleConfig || '-'}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">
                          {v.positionsCount} (POS 1–{v.positionsCount})
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-700">
                          {coupledSet ? `${coupledSet.pmNo} (${coupledSet.setCode})` : 'Independent'}
                        </td>
                        <td className="px-4 py-3">
                          <StatusLabel status={v.status} />
                        </td>
                        {canEdit && (
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setVesselForm({
                                  id: v.id,
                                  vesselNo: v.vesselNo,
                                  componentType: v.componentType,
                                  model: v.model || '',
                                  positionsCount: v.positionsCount,
                                  axleConfig: v.axleConfig || '',
                                  status: v.status,
                                });
                                setShowVesselForm(true);
                              }}
                              className="text-emerald-700 hover:text-emerald-800 font-medium"
                            >
                              Edit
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

      {/* TAB 4: Axle & Position Map */}
      {tab === 'positions' && (
        <div className="space-y-4">
          <div className="flex items-center gap-3 bg-white border border-slate-200 rounded-lg p-3">
            <Grid className="w-4 h-4 text-slate-500" />
            <span className="text-xs font-medium text-slate-600">Filter Component:</span>
            <select
              value={selectedComponentId}
              onChange={(e) => setSelectedComponentId(e.target.value)}
              className="px-3 py-1.5 text-xs border border-slate-200 rounded-md bg-white text-slate-900"
            >
              <option value="ALL">All Components</option>
              {data.units.map((u) => (
                <option key={u.id} value={u.id}>
                  PM · {u.unitNo}
                </option>
              ))}
              {data.vessels.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.componentType} · {v.vesselNo}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="text-left font-medium px-4 py-2.5">Component</th>
                    <th className="text-left font-medium px-4 py-2.5">Type</th>
                    <th className="text-left font-medium px-4 py-2.5">Position</th>
                    <th className="text-right font-medium px-4 py-2.5">Axle</th>
                    <th className="text-left font-medium px-4 py-2.5">Side / Wheel</th>
                    <th className="text-left font-medium px-4 py-2.5">Mounted Tyre SN</th>
                    <th className="text-left font-medium px-4 py-2.5">State</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPositions.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2 font-mono font-medium text-slate-900">
                        {p.componentNo}
                      </td>
                      <td className="px-4 py-2 text-slate-600">{p.componentType}</td>
                      <td className="px-4 py-2 font-mono font-semibold text-slate-900">
                        {p.posCode}
                      </td>
                      <td className="px-4 py-2 text-right font-mono tabular-nums text-slate-600">
                        Axle {p.axleNo || 1}
                      </td>
                      <td className="px-4 py-2 text-slate-600">
                        {p.side || '-'} · {p.wheelPosition || '-'}
                      </td>
                      <td className="px-4 py-2 font-mono font-medium text-emerald-700">
                        {p.activeTyreSn || <span className="text-slate-400">Empty Slot</span>}
                      </td>
                      <td className="px-4 py-2">
                        <StatusLabel status={p.activeTyreSn ? 'RUNNING' : 'Available'} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Prime Mover */}
      {showUnitForm && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveUnit}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900">
              {unitForm.id ? 'Edit Prime Mover' : 'Register Prime Mover (PM)'}
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">PM Unit No</label>
                <input
                  required
                  value={unitForm.unitNo}
                  onChange={(e) => setUnitForm({ ...unitForm, unitNo: e.target.value })}
                  placeholder="e.g. PM-403"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">Model</label>
                <input
                  value={unitForm.model}
                  onChange={(e) => setUnitForm({ ...unitForm, model: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Positions (POS 1–N)
                </label>
                <input
                  type="number"
                  min={2}
                  max={24}
                  required
                  value={unitForm.positionsCount}
                  onChange={(e) =>
                    setUnitForm({ ...unitForm, positionsCount: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Status</label>
                <select
                  value={unitForm.status}
                  onChange={(e) =>
                    setUnitForm({
                      ...unitForm,
                      status: e.target.value as 'Active' | 'Inactive' | 'Maintenance',
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                >
                  <option value="Active">Active</option>
                  <option value="Maintenance">Maintenance</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Current KM</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={unitForm.currentPmKm}
                  onChange={(e) =>
                    setUnitForm({ ...unitForm, currentPmKm: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Current HM</label>
                <input
                  type="number"
                  min={0}
                  value={unitForm.currentHm}
                  onChange={(e) =>
                    setUnitForm({ ...unitForm, currentHm: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">Axle Config</label>
                <input
                  value={unitForm.axleConfig}
                  onChange={(e) => setUnitForm({ ...unitForm, axleConfig: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowUnitForm(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Prime Mover'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Vessel / Dolly */}
      {showVesselForm && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveVessel}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900">
              {vesselForm.id ? 'Edit Vessel / Dolly' : 'Register Vessel / Dolly (Independent)'}
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Component Type
                </label>
                <select
                  value={vesselForm.componentType}
                  onChange={(e) =>
                    setVesselForm({
                      ...vesselForm,
                      componentType: e.target.value as 'V1' | 'DL' | 'V2',
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                >
                  <option value="V1">Vessel 1 (V1)</option>
                  <option value="DL">Dolly (DL)</option>
                  <option value="V2">Vessel 2 (V2)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Vessel / Dolly ID
                </label>
                <input
                  required
                  value={vesselForm.vesselNo}
                  onChange={(e) => setVesselForm({ ...vesselForm, vesselNo: e.target.value })}
                  placeholder="e.g. V1-103"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Positions (POS 1–N)
                </label>
                <input
                  type="number"
                  min={2}
                  max={24}
                  required
                  value={vesselForm.positionsCount}
                  onChange={(e) =>
                    setVesselForm({ ...vesselForm, positionsCount: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Status</label>
                <select
                  value={vesselForm.status}
                  onChange={(e) =>
                    setVesselForm({
                      ...vesselForm,
                      status: e.target.value as 'Active' | 'Inactive' | 'Maintenance',
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                >
                  <option value="Active">Active</option>
                  <option value="Maintenance">Maintenance</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">Model</label>
                <input
                  value={vesselForm.model}
                  onChange={(e) => setVesselForm({ ...vesselForm, model: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">Axle Config</label>
                <input
                  value={vesselForm.axleConfig}
                  onChange={(e) => setVesselForm({ ...vesselForm, axleConfig: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowVesselForm(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Component'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Vehicle Set */}
      {showSetForm && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveSet}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900">
              Configure Vehicle Set (PM + V1 + DL + V2)
            </h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Set Code</label>
                <input
                  required
                  value={setForm.setCode}
                  onChange={(e) => setSetForm({ ...setForm, setCode: e.target.value })}
                  placeholder="e.g. RT-03"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Prime Mover (PM)</label>
                <select
                  required
                  value={setForm.pmId}
                  onChange={(e) => setSetForm({ ...setForm, pmId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                >
                  <option value="">Select Prime Mover</option>
                  {data.units.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.unitNo} ({u.positionsCount} pos)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Vessel 1 (V1)</label>
                <select
                  value={setForm.v1Id}
                  onChange={(e) => setSetForm({ ...setForm, v1Id: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                >
                  <option value="">None</option>
                  {data.vessels
                    .filter((v) => v.componentType === 'V1')
                    .map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.vesselNo} ({v.positionsCount} pos)
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Dolly (DL)</label>
                <select
                  value={setForm.dlId}
                  onChange={(e) => setSetForm({ ...setForm, dlId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                >
                  <option value="">None</option>
                  {data.vessels
                    .filter((v) => v.componentType === 'DL')
                    .map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.vesselNo} ({v.positionsCount} pos)
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Vessel 2 (V2)</label>
                <select
                  value={setForm.v2Id}
                  onChange={(e) => setSetForm({ ...setForm, v2Id: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                >
                  <option value="">None</option>
                  {data.vessels
                    .filter((v) => v.componentType === 'V2')
                    .map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.vesselNo} ({v.positionsCount} pos)
                      </option>
                    ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowSetForm(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Configuration'}
              </button>
            </div>
          </form>
        </div>
      )}
      {showImportModal && (
        <UnitPopulationImportModal
          data={data}
          currentUser={currentUser}
          onClose={() => setShowImportModal(false)}
          onSuccess={async (summaryMsg) => {
            await onRefresh();
            setNotice(summaryMsg);
          }}
        />
      )}
    </div>
  );
};

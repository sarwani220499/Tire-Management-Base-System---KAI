import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import type { TmsDataState, UserAccount } from '../types/tms';
import {
  downloadUnitPopulationTemplate,
  parseUnitPopulationExcel,
  type UnitPopulationImportPreview,
} from '../utils/unitPopulationImport';
import { importUnitPopulationBatch } from '../services/tmsService';
import { StatusLabel } from './UiPrimitives';

interface UnitPopulationImportModalProps {
  data: TmsDataState;
  currentUser: UserAccount;
  onClose: () => void;
  onSuccess: (summaryMsg: string) => Promise<void>;
}

export const UnitPopulationImportModal: React.FC<UnitPopulationImportModalProps> = ({
  data,
  currentUser,
  onClose,
  onSuccess,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<UnitPopulationImportPreview | null>(null);
  const [previewTab, setPreviewTab] = useState<'sets' | 'units' | 'vessels'>('sets');

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    setParsing(true);
    try {
      const parsed = await parseUnitPopulationExcel(file, data);
      setPreview(parsed);
      if (parsed.sets.length > 0) {
        setPreviewTab('sets');
      } else if (parsed.units.length > 0) {
        setPreviewTab('units');
      } else if (parsed.vessels.length > 0) {
        setPreviewTab('vessels');
      }
    } catch (err) {
      setPreview(null);
      setError(err instanceof Error ? err.message : 'Failed to parse Excel file.');
    } finally {
      setParsing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const totalRecords = preview
    ? preview.sets.length + preview.units.length + preview.vessels.length
    : 0;

  const handleConfirmImport = async () => {
    if (!preview || totalRecords === 0) return;
    setError('');
    setImporting(true);
    try {
      const result = await importUnitPopulationBatch(preview, data, currentUser);
      await onSuccess(
        `Imported ${result.unitsSaved} Prime Movers, ${result.vesselsSaved} Vessels/Dollies, ${result.setsSaved} Sets (${result.positionsSaved} tyre positions synchronized).`,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save imported records.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 shrink-0">
          <div className="space-y-0.5">
            <h3 className="text-base font-semibold text-slate-900">
              Import Unit Population from Excel
            </h3>
            <p className="text-xs text-slate-500">
              Supports multi-sheet workbooks (Fleet Combinations, Prime Movers, Vessels &amp; Dollies) or single-sheet fleet lists (.xlsx, .xls, .csv).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={importing}
            aria-label="Close import modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto tms-scroll space-y-5 flex-1">
          {/* Template & Upload Controls */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
            <div className="text-xs text-slate-600 space-y-0.5">
              <div className="font-medium text-slate-800">Need the exact workbook format?</div>
              <div>Download the ready-to-fill Excel template with Fleet Sets, PM, and V1/DL/V2 sheets.</div>
            </div>
            <button
              type="button"
              onClick={downloadUnitPopulationTemplate}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Download Template (.xlsx)
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={(e) => handleFile(e.target.files?.[0])}
            className="hidden"
          />

          {!preview ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                handleFile(e.dataTransfer.files?.[0]);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-colors ${
                dragging
                  ? 'border-emerald-500 bg-emerald-50/50'
                  : 'border-slate-200 hover:border-slate-300 bg-slate-50/50'
              }`}
            >
              <FileSpreadsheet className="w-9 h-9 text-emerald-600 mx-auto mb-3" />
              <div className="text-sm font-medium text-slate-900">
                {parsing ? 'Reading Excel workbook...' : 'Drop your Excel file here, or click to browse'}
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Accepted formats: .xlsx, .xls, .csv · Maximum size 10 MB · Existing tyre serial numbers mounted on positions are preserved
              </p>
              <button
                type="button"
                disabled={parsing}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
                Select Excel File
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* File info & re-upload */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-lg px-4 py-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="font-semibold text-slate-900">{preview.fileName}</span>
                  <span aria-hidden="true">·</span>
                  <span>Sheets: {preview.detectedSheets.join(', ')}</span>
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={importing}
                  className="text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
                >
                  Choose another file
                </button>
              </div>

              {/* Counts Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="border border-slate-200 rounded-lg p-3">
                  <div className="text-xs text-slate-500">Fleet Sets</div>
                  <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                    {preview.sets.length}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {preview.sets.filter((s) => s.mode === 'New').length} new ·{' '}
                    {preview.sets.filter((s) => s.mode === 'Update').length} update
                  </div>
                </div>
                <div className="border border-slate-200 rounded-lg p-3">
                  <div className="text-xs text-slate-500">Prime Movers (PM)</div>
                  <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                    {preview.units.length}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {preview.units.filter((u) => u.mode === 'New').length} new ·{' '}
                    {preview.units.filter((u) => u.mode === 'Update').length} update
                  </div>
                </div>
                <div className="border border-slate-200 rounded-lg p-3">
                  <div className="text-xs text-slate-500">Vessels &amp; Dollies</div>
                  <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                    {preview.vessels.length}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {preview.vessels.filter((v) => v.componentType === 'V1').length} V1 ·{' '}
                    {preview.vessels.filter((v) => v.componentType === 'DL').length} DL ·{' '}
                    {preview.vessels.filter((v) => v.componentType === 'V2').length} V2
                  </div>
                </div>
                <div className="border border-slate-200 rounded-lg p-3">
                  <div className="text-xs text-slate-500">Tyre Positions Map</div>
                  <div className="text-xl font-semibold font-mono tabular-nums text-emerald-700 mt-0.5">
                    {preview.totalPositionsGenerated}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">Auto-mapped POS 1–N</div>
                </div>
              </div>

              {/* Warnings / Row Validation Errors */}
              {preview.warnings.length > 0 && (
                <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-lg px-4 py-3 text-xs space-y-1">
                  {preview.warnings.map((w, i) => (
                    <div key={i} className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}

              {preview.errors.length > 0 && (
                <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-lg px-4 py-3 text-xs space-y-1.5">
                  <div className="font-semibold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    {preview.errors.length} row(s) skipped due to validation issues:
                  </div>
                  <ul className="list-disc pl-5 space-y-0.5 max-h-28 overflow-y-auto tms-scroll">
                    {preview.errors.map((e, idx) => (
                      <li key={idx}>
                        <span className="font-mono">
                          {e.sheet} row {e.row}:
                        </span>{' '}
                        {e.message}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Preview Tabs */}
              {totalRecords > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
                    <button
                      type="button"
                      onClick={() => setPreviewTab('sets')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        previewTab === 'sets'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Fleet Sets ({preview.sets.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewTab('units')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        previewTab === 'units'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Prime Movers ({preview.units.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewTab('vessels')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        previewTab === 'vessels'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Vessels &amp; Dollies ({preview.vessels.length})
                    </button>
                  </div>

                  <div className="border border-slate-200 rounded-lg overflow-hidden">
                    <div className="overflow-x-auto max-h-64 overflow-y-auto tms-scroll">
                      {previewTab === 'sets' && (
                        <table className="w-full text-xs">
                          <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
                            <tr>
                              <th className="text-left font-medium px-3 py-2">Action</th>
                              <th className="text-left font-medium px-3 py-2">Set Code</th>
                              <th className="text-left font-medium px-3 py-2">PM</th>
                              <th className="text-left font-medium px-3 py-2">V1</th>
                              <th className="text-left font-medium px-3 py-2">DL</th>
                              <th className="text-left font-medium px-3 py-2">V2</th>
                              <th className="text-right font-medium px-3 py-2">Total Pos</th>
                              <th className="text-left font-medium px-3 py-2">Effective Date</th>
                              <th className="text-left font-medium px-3 py-2">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {preview.sets.length === 0 ? (
                              <tr>
                                <td colSpan={9} className="px-3 py-6 text-center text-slate-400">
                                  No Fleet Combination rows in this file.
                                </td>
                              </tr>
                            ) : (
                              preview.sets.map((s) => (
                                <tr key={s.id} className="hover:bg-slate-50">
                                  <td className="px-3 py-2 font-medium text-slate-700">
                                    {s.mode === 'Update' ? 'Update' : 'New'}
                                  </td>
                                  <td className="px-3 py-2 font-semibold text-slate-900">{s.setCode}</td>
                                  <td className="px-3 py-2 font-mono text-slate-800">{s.pmNo}</td>
                                  <td className="px-3 py-2 font-mono text-slate-700">{s.v1No || '-'}</td>
                                  <td className="px-3 py-2 font-mono text-slate-700">{s.dlNo || '-'}</td>
                                  <td className="px-3 py-2 font-mono text-slate-700">{s.v2No || '-'}</td>
                                  <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold">
                                    {s.totalPositions}
                                  </td>
                                  <td className="px-3 py-2 font-mono tabular-nums text-slate-600">
                                    {s.effectiveDate}
                                  </td>
                                  <td className="px-3 py-2">
                                    <StatusLabel status={s.status} />
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      )}

                      {previewTab === 'units' && (
                        <table className="w-full text-xs">
                          <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
                            <tr>
                              <th className="text-left font-medium px-3 py-2">Action</th>
                              <th className="text-left font-medium px-3 py-2">PM Unit No</th>
                              <th className="text-left font-medium px-3 py-2">Model</th>
                              <th className="text-left font-medium px-3 py-2">Axle Config</th>
                              <th className="text-right font-medium px-3 py-2">Positions</th>
                              <th className="text-right font-medium px-3 py-2">Current KM</th>
                              <th className="text-right font-medium px-3 py-2">Current HM</th>
                              <th className="text-left font-medium px-3 py-2">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {preview.units.length === 0 ? (
                              <tr>
                                <td colSpan={8} className="px-3 py-6 text-center text-slate-400">
                                  No Prime Mover rows in this file.
                                </td>
                              </tr>
                            ) : (
                              preview.units.map((u) => (
                                <tr key={u.id} className="hover:bg-slate-50">
                                  <td className="px-3 py-2 font-medium text-slate-700">{u.mode}</td>
                                  <td className="px-3 py-2 font-mono font-semibold text-slate-900">
                                    {u.unitNo}
                                  </td>
                                  <td className="px-3 py-2 text-slate-700">{u.model || '-'}</td>
                                  <td className="px-3 py-2 text-slate-600">{u.axleConfig || '-'}</td>
                                  <td className="px-3 py-2 text-right font-mono tabular-nums">
                                    {u.positionsCount}
                                  </td>
                                  <td className="px-3 py-2 text-right font-mono tabular-nums">
                                    {u.currentPmKm.toLocaleString()}
                                  </td>
                                  <td className="px-3 py-2 text-right font-mono tabular-nums">
                                    {u.currentHm.toLocaleString()}
                                  </td>
                                  <td className="px-3 py-2">
                                    <StatusLabel status={u.status} />
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      )}

                      {previewTab === 'vessels' && (
                        <table className="w-full text-xs">
                          <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
                            <tr>
                              <th className="text-left font-medium px-3 py-2">Action</th>
                              <th className="text-left font-medium px-3 py-2">Vessel / Dolly ID</th>
                              <th className="text-left font-medium px-3 py-2">Type</th>
                              <th className="text-left font-medium px-3 py-2">Model</th>
                              <th className="text-left font-medium px-3 py-2">Axle Config</th>
                              <th className="text-right font-medium px-3 py-2">Positions</th>
                              <th className="text-left font-medium px-3 py-2">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {preview.vessels.length === 0 ? (
                              <tr>
                                <td colSpan={7} className="px-3 py-6 text-center text-slate-400">
                                  No Vessel or Dolly rows in this file.
                                </td>
                              </tr>
                            ) : (
                              preview.vessels.map((v) => (
                                <tr key={v.id} className="hover:bg-slate-50">
                                  <td className="px-3 py-2 font-medium text-slate-700">{v.mode}</td>
                                  <td className="px-3 py-2 font-mono font-semibold text-slate-900">
                                    {v.vesselNo}
                                  </td>
                                  <td className="px-3 py-2 font-medium text-slate-700">
                                    {v.componentType}
                                  </td>
                                  <td className="px-3 py-2 text-slate-700">{v.model || '-'}</td>
                                  <td className="px-3 py-2 text-slate-600">{v.axleConfig || '-'}</td>
                                  <td className="px-3 py-2 text-right font-mono tabular-nums">
                                    {v.positionsCount}
                                  </td>
                                  <td className="px-3 py-2">
                                    <StatusLabel status={v.status} />
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {error && (
            <div className="bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-lg text-xs">
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-200 bg-slate-50 shrink-0">
          <div className="text-xs text-slate-500">
            {preview && totalRecords > 0 ? (
              <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Ready to import {totalRecords} fleet records &amp; {preview.totalPositionsGenerated} tyre positions
              </span>
            ) : (
              <span>Upload an .xlsx, .xls, or .csv file to preview records</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={importing}
              className="px-4 py-2 text-xs font-medium text-slate-600 border border-slate-200 bg-white rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={importing || !preview || totalRecords === 0}
              onClick={handleConfirmImport}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              {importing ? 'Importing to Database...' : `Import ${totalRecords || ''} Records`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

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
  downloadMasterDataTemplate,
  parseMasterDataExcel,
  type MasterDataImportPreview,
} from '../utils/masterDataImport';
import { importMasterDataBatch } from '../services/tmsService';
import { StatusLabel } from './UiPrimitives';

interface MasterDataImportModalProps {
  data: TmsDataState;
  currentUser: UserAccount;
  onClose: () => void;
  onSuccess: (msg: string) => Promise<void>;
}

export const MasterDataImportModal: React.FC<MasterDataImportModalProps> = ({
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
  const [preview, setPreview] = useState<MasterDataImportPreview | null>(null);
  const [previewTab, setPreviewTab] = useState<'brands' | 'sizes' | 'tyres'>('brands');

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    setParsing(true);
    try {
      const parsed = await parseMasterDataExcel(file, data);
      setPreview(parsed);
      if (parsed.brands.length > 0) setPreviewTab('brands');
      else if (parsed.sizes.length > 0) setPreviewTab('sizes');
      else if (parsed.tyres.length > 0) setPreviewTab('tyres');
    } catch (err) {
      setPreview(null);
      setError(err instanceof Error ? err.message : 'Failed to parse Master Data Excel.');
    } finally {
      setParsing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const totalRecords = preview
    ? preview.brands.length + preview.sizes.length + preview.tyres.length
    : 0;

  const handleConfirmImport = async () => {
    if (!preview || totalRecords === 0) return;
    setError('');
    setImporting(true);
    try {
      const res = await importMasterDataBatch(preview, data, currentUser);
      await onSuccess(
        `Imported ${res.brandsSaved} Brands, ${res.sizesSaved} Tyre Sizes, and ${res.tyresSaved} Tyre SN records.`,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import Master Data.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 shrink-0">
          <div className="space-y-0.5">
            <h3 className="text-base font-semibold text-slate-900">
              Import Master Data from Excel
            </h3>
            <p className="text-xs text-slate-500">
              Import Master Brands, Tyre Sizes, and Master Tyre Serial Numbers in a single workbook (.xlsx, .xls, .csv).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={importing}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto tms-scroll space-y-5 flex-1">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
            <div className="text-xs text-slate-600 space-y-0.5">
              <div className="font-medium text-slate-800">Download Excel Import Format</div>
              <div>Includes sheets for Master Brands, Tyre Sizes, and Master Tyres (SN).</div>
            </div>
            <button
              type="button"
              onClick={downloadMasterDataTemplate}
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
                {parsing ? 'Parsing Excel workbook...' : 'Drop Excel file here, or click to browse'}
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Accepted formats: .xlsx, .xls, .csv · Maximum 10 MB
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

              <div className="grid grid-cols-3 gap-3">
                <div className="border border-slate-200 rounded-lg p-3">
                  <div className="text-xs text-slate-500">Master Brands</div>
                  <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                    {preview.brands.length}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {preview.brands.filter((b) => b.mode === 'New').length} new ·{' '}
                    {preview.brands.filter((b) => b.mode === 'Update').length} update
                  </div>
                </div>
                <div className="border border-slate-200 rounded-lg p-3">
                  <div className="text-xs text-slate-500">Tyre Sizes</div>
                  <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                    {preview.sizes.length}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {preview.sizes.filter((s) => s.mode === 'New').length} new ·{' '}
                    {preview.sizes.filter((s) => s.mode === 'Update').length} update
                  </div>
                </div>
                <div className="border border-slate-200 rounded-lg p-3">
                  <div className="text-xs text-slate-500">Master Tyres (SN)</div>
                  <div className="text-xl font-semibold font-mono tabular-nums text-emerald-700 mt-0.5">
                    {preview.tyres.length}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {preview.tyres.filter((t) => t.mode === 'New').length} new ·{' '}
                    {preview.tyres.filter((t) => t.mode === 'Update').length} update
                  </div>
                </div>
              </div>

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
                    {preview.errors.length} row(s) skipped due to validation errors:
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

              {totalRecords > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
                    <button
                      type="button"
                      onClick={() => setPreviewTab('brands')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        previewTab === 'brands'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Brands ({preview.brands.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewTab('sizes')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        previewTab === 'sizes'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Tyre Sizes ({preview.sizes.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewTab('tyres')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        previewTab === 'tyres'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Master Tyres ({preview.tyres.length})
                    </button>
                  </div>

                  <div className="border border-slate-200 rounded-lg overflow-hidden">
                    <div className="overflow-x-auto max-h-60 overflow-y-auto tms-scroll">
                      {previewTab === 'brands' && (
                        <table className="w-full text-xs">
                          <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
                            <tr>
                              <th className="text-left font-medium px-3 py-2">Action</th>
                              <th className="text-left font-medium px-3 py-2">Code</th>
                              <th className="text-left font-medium px-3 py-2">Brand Name</th>
                              <th className="text-left font-medium px-3 py-2">Country</th>
                              <th className="text-left font-medium px-3 py-2">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {preview.brands.length === 0 ? (
                              <tr>
                                <td colSpan={5} className="px-3 py-6 text-center text-slate-400">
                                  No Brand rows in this file.
                                </td>
                              </tr>
                            ) : (
                              preview.brands.map((b) => (
                                <tr key={b.id} className="hover:bg-slate-50">
                                  <td className="px-3 py-2 font-medium text-slate-700">{b.mode}</td>
                                  <td className="px-3 py-2 font-mono font-semibold text-slate-900">
                                    {b.code}
                                  </td>
                                  <td className="px-3 py-2 font-medium">{b.name}</td>
                                  <td className="px-3 py-2 text-slate-600">{b.country || '-'}</td>
                                  <td className="px-3 py-2">
                                    <StatusLabel status={b.isActive ? 'Active' : 'Inactive'} />
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      )}

                      {previewTab === 'sizes' && (
                        <table className="w-full text-xs">
                          <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
                            <tr>
                              <th className="text-left font-medium px-3 py-2">Action</th>
                              <th className="text-left font-medium px-3 py-2">Size Code</th>
                              <th className="text-left font-medium px-3 py-2">Rim</th>
                              <th className="text-right font-medium px-3 py-2">Nominal OTD</th>
                              <th className="text-left font-medium px-3 py-2">Pattern</th>
                              <th className="text-left font-medium px-3 py-2">Ply</th>
                              <th className="text-left font-medium px-3 py-2">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {preview.sizes.length === 0 ? (
                              <tr>
                                <td colSpan={7} className="px-3 py-6 text-center text-slate-400">
                                  No Tyre Size rows in this file.
                                </td>
                              </tr>
                            ) : (
                              preview.sizes.map((s) => (
                                <tr key={s.id} className="hover:bg-slate-50">
                                  <td className="px-3 py-2 font-medium text-slate-700">{s.mode}</td>
                                  <td className="px-3 py-2 font-mono font-semibold text-slate-900">
                                    {s.sizeCode}
                                  </td>
                                  <td className="px-3 py-2 font-mono text-slate-600">
                                    {s.rimSize || '-'}
                                  </td>
                                  <td className="px-3 py-2 text-right font-mono tabular-nums">
                                    {s.nominalOtd} mm
                                  </td>
                                  <td className="px-3 py-2">{s.patternDefault || '-'}</td>
                                  <td className="px-3 py-2 font-mono">{s.plyRating || '-'}</td>
                                  <td className="px-3 py-2">
                                    <StatusLabel status={s.isActive ? 'Active' : 'Inactive'} />
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      )}

                      {previewTab === 'tyres' && (
                        <table className="w-full text-xs">
                          <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
                            <tr>
                              <th className="text-left font-medium px-3 py-2">Action</th>
                              <th className="text-left font-medium px-3 py-2">SN</th>
                              <th className="text-left font-medium px-3 py-2">Brand</th>
                              <th className="text-left font-medium px-3 py-2">Size</th>
                              <th className="text-left font-medium px-3 py-2">Pattern</th>
                              <th className="text-right font-medium px-3 py-2">OTD / Tread</th>
                              <th className="text-left font-medium px-3 py-2">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {preview.tyres.length === 0 ? (
                              <tr>
                                <td colSpan={7} className="px-3 py-6 text-center text-slate-400">
                                  No Master Tyre SN rows in this file.
                                </td>
                              </tr>
                            ) : (
                              preview.tyres.map((t) => (
                                <tr key={t.sn} className="hover:bg-slate-50">
                                  <td className="px-3 py-2 font-medium text-slate-700">{t.mode}</td>
                                  <td className="px-3 py-2 font-mono font-semibold text-slate-900">
                                    {t.sn}
                                  </td>
                                  <td className="px-3 py-2">{t.brand}</td>
                                  <td className="px-3 py-2 font-mono">{t.size}</td>
                                  <td className="px-3 py-2">{t.pattern}</td>
                                  <td className="px-3 py-2 text-right font-mono tabular-nums">
                                    {t.currentTreadDepth} / {t.otd} mm
                                  </td>
                                  <td className="px-3 py-2">
                                    <StatusLabel status={t.status} />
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

        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-200 bg-slate-50 shrink-0">
          <div className="text-xs text-slate-500">
            {preview && totalRecords > 0 ? (
              <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Ready to import {totalRecords} master records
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
              {importing ? 'Importing...' : `Import ${totalRecords || ''} Records`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

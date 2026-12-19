import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import type { MasterUnit, UserAccount } from '../types/tms';
import {
  downloadUnitKmTemplate,
  parseUnitKmExcel,
  type UnitKmImportPreview,
} from '../utils/unitKmImport';
import { importUnitKmBatch } from '../services/tmsService';

interface UnitKmImportModalProps {
  units: MasterUnit[];
  currentUser: UserAccount;
  onClose: () => void;
  onSuccess: (msg: string) => Promise<void>;
}

export const UnitKmImportModal: React.FC<UnitKmImportModalProps> = ({
  units,
  currentUser,
  onClose,
  onSuccess,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastFileRef = useRef<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [allowCorrection, setAllowCorrection] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<UnitKmImportPreview | null>(null);

  const runParse = async (file: File, allowCorr: boolean) => {
    setError('');
    setParsing(true);
    try {
      const parsed = await parseUnitKmExcel(file, units, allowCorr);
      setPreview(parsed);
    } catch (err) {
      setPreview(null);
      setError(err instanceof Error ? err.message : 'Gagal membaca file Excel KM Unit.');
    } finally {
      setParsing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    lastFileRef.current = file;
    await runParse(file, allowCorrection);
  };

  const handleToggleCorrection = async (checked: boolean) => {
    setAllowCorrection(checked);
    if (lastFileRef.current) {
      await runParse(lastFileRef.current, checked);
    }
  };

  const handleConfirmImport = async () => {
    if (!preview || preview.rows.length === 0) return;
    setError('');
    setImporting(true);
    try {
      const res = await importUnitKmBatch(preview, units, currentUser);
      await onSuccess(
        `Berhasil mengimpor ${res.logsSaved} log KM dan memperbarui ${res.unitsUpdated} unit Prime Mover. Data Tyre Running & Lifetime otomatis disinkronkan.`,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan import KM Unit.');
    } finally {
      setImporting(false);
    }
  };

  const affectedUnitsCount = preview
    ? new Set(preview.rows.map((r) => r.pmId)).size
    : 0;
  const totalDeltaKm = preview
    ? preview.rows.reduce((sum, r) => sum + (r.deltaKm > 0 ? r.deltaKm : 0), 0)
    : 0;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 shrink-0">
          <div className="space-y-0.5">
            <h3 className="text-base font-semibold text-slate-900">
              Import Update KM Unit dari Excel
            </h3>
            <p className="text-xs text-slate-500">
              KM terbaru setiap Prime Mover langsung terhubung ke Tyre Running dan perhitungan lifetime ban.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={importing}
            aria-label="Tutup modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto tms-scroll space-y-5 flex-1">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
            <div className="text-xs text-slate-600 space-y-0.5">
              <div className="font-medium text-slate-800">Unduh Template Update KM (.xlsx)</div>
              <div>
                Template sudah terisi otomatis dengan daftar Unit PM saat ini dan KM terakhirnya. Cukup isi kolom &ldquo;KM Baru&rdquo; lalu unggah kembali.
              </div>
            </div>
            <button
              type="button"
              onClick={() => downloadUnitKmTemplate(units)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh Template (.xlsx)
            </button>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={allowCorrection}
              onChange={(e) => handleToggleCorrection(e.target.checked)}
              className="rounded border-slate-300 text-emerald-600"
            />
            Izinkan koreksi KM lebih rendah dari odometer saat ini (gunakan hanya jika memperbaiki salah input sebelumnya)
          </label>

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
                {parsing ? 'Membaca file Excel...' : 'Tarik file Excel ke sini, atau klik untuk memilih'}
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Format yang didukung: .xlsx, .xls, .csv · Maksimal 10 MB
              </p>
              <button
                type="button"
                disabled={parsing}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
                Pilih File Excel
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-lg px-4 py-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="font-semibold text-slate-900">{preview.fileName}</span>
                  <span aria-hidden="true">·</span>
                  <span>Sheet: {preview.sheetName}</span>
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={importing}
                  className="text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
                >
                  Pilih file lain
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="border border-slate-200 rounded-lg p-3">
                  <div className="text-xs text-slate-500">Baris Valid</div>
                  <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                    {preview.rows.length}
                  </div>
                </div>
                <div className="border border-slate-200 rounded-lg p-3">
                  <div className="text-xs text-slate-500">Unit Terdampak</div>
                  <div className="text-xl font-semibold font-mono tabular-nums text-emerald-700 mt-0.5">
                    {affectedUnitsCount}
                  </div>
                </div>
                <div className="border border-slate-200 rounded-lg p-3">
                  <div className="text-xs text-slate-500">Total Tambahan KM</div>
                  <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                    +{totalDeltaKm.toLocaleString()}
                  </div>
                </div>
                <div className="border border-slate-200 rounded-lg p-3">
                  <div className="text-xs text-slate-500">Error Dilewati</div>
                  <div className="text-xl font-semibold font-mono tabular-nums text-rose-700 mt-0.5">
                    {preview.errors.length}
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
                    {preview.errors.length} baris dilewati karena validasi:
                  </div>
                  <ul className="list-disc pl-5 space-y-0.5 max-h-28 overflow-y-auto tms-scroll">
                    {preview.errors.map((e, idx) => (
                      <li key={idx}>
                        <span className="font-mono">Baris {e.row}:</span> {e.message}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {preview.rows.length > 0 && (
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <div className="overflow-x-auto max-h-64 overflow-y-auto tms-scroll">
                    <table className="w-full text-xs whitespace-nowrap">
                      <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
                        <tr>
                          <th className="text-left font-medium px-3 py-2">Baris</th>
                          <th className="text-left font-medium px-3 py-2">Unit PM</th>
                          <th className="text-left font-medium px-3 py-2">Tanggal</th>
                          <th className="text-right font-medium px-3 py-2">KM Sebelum</th>
                          <th className="text-right font-medium px-3 py-2">KM Baru</th>
                          <th className="text-right font-medium px-3 py-2">Selisih</th>
                          <th className="text-right font-medium px-3 py-2">HM Baru</th>
                          <th className="text-left font-medium px-3 py-2">Catatan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {preview.rows.map((r) => (
                          <tr key={`${r.rowNumber}-${r.pmId}`} className="hover:bg-slate-50">
                            <td className="px-3 py-2 font-mono text-slate-500">#{r.rowNumber}</td>
                            <td className="px-3 py-2 font-mono font-semibold text-slate-900">
                              {r.pmNo}
                            </td>
                            <td className="px-3 py-2 font-mono tabular-nums">{r.logDate}</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600">
                              {r.previousKm.toLocaleString()}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-slate-900">
                              {r.newKm.toLocaleString()}
                            </td>
                            <td
                              className={`px-3 py-2 text-right font-mono tabular-nums font-medium ${
                                r.isLowerThanCurrent
                                  ? 'text-amber-700'
                                  : r.deltaKm > 0
                                    ? 'text-emerald-700'
                                    : 'text-slate-500'
                              }`}
                            >
                              {r.deltaKm >= 0 ? `+${r.deltaKm.toLocaleString()}` : r.deltaKm.toLocaleString()}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700">
                              {r.newHm.toLocaleString()}
                            </td>
                            <td className="px-3 py-2 text-slate-600">{r.notes || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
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
            {preview && preview.rows.length > 0 ? (
              <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Siap memperbarui {affectedUnitsCount} unit ({preview.rows.length} log KM)
              </span>
            ) : (
              <span>Unggah file .xlsx, .xls, atau .csv untuk pratinjau data</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={importing}
              className="px-4 py-2 text-xs font-medium text-slate-600 border border-slate-200 bg-white rounded-lg hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={importing || !preview || preview.rows.length === 0}
              onClick={handleConfirmImport}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              {importing ? 'Menyimpan...' : `Import ${preview?.rows.length || ''} Baris KM`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

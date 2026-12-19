import * as XLSX from 'xlsx';
import type { MasterUnit, PmMeterLog } from '../types/tms';

export interface ImportedUnitKmRow {
  rowNumber: number;
  pmId: string;
  pmNo: string;
  logDate: string;
  previousKm: number;
  newKm: number;
  deltaKm: number;
  previousHm: number;
  newHm: number;
  source: string;
  notes: string;
  isLowerThanCurrent: boolean;
}

export interface UnitKmImportError {
  row: number;
  message: string;
}

export interface UnitKmImportPreview {
  fileName: string;
  sheetName: string;
  rows: ImportedUnitKmRow[];
  errors: UnitKmImportError[];
  warnings: string[];
  allowCorrection: boolean;
}

function norm(v: unknown): string {
  return String(v ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function numVal(v: unknown): number | null {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const cleaned = String(v).replace(/,/g, '').replace(/\s+/g, '').replace(/km|hm/gi, '');
  if (!cleaned) return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseExcelDate(val: unknown): string {
  const fallback = new Date().toISOString().slice(0, 10);
  if (val === undefined || val === null || String(val).trim() === '') return fallback;
  if (typeof val === 'number' && Number.isFinite(val)) {
    const parsed = XLSX.SSF.parse_date_code(val);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }
  const s = String(val).trim();
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  return s.slice(0, 20);
}

type FieldKey = 'unitNo' | 'logDate' | 'newKm' | 'newHm' | 'source' | 'notes';

const HEADER_ALIASES: Array<{ field: FieldKey; keys: string[] }> = [
  {
    field: 'unitNo',
    keys: [
      'unitno',
      'nounit',
      'unit',
      'pm',
      'pmno',
      'pmunit',
      'pmunitno',
      'primemover',
      'kodeunit',
      'lambung',
      'nolambung',
    ],
  },
  {
    field: 'logDate',
    keys: [
      'tanggallog',
      'tanggalupdate',
      'tanggal',
      'tgl',
      'logdate',
      'date',
      'updatedate',
      'tglupdate',
    ],
  },
  {
    field: 'newKm',
    keys: [
      'kmbaru',
      'newkm',
      'kmupdate',
      'kmakhir',
      'kmterakhir',
      'odometer',
      'pmkm',
      'kmterkini',
      'km',
      'readingkm',
    ],
  },
  {
    field: 'newHm',
    keys: [
      'hmbaru',
      'newhm',
      'hmupdate',
      'hmakhir',
      'hmterakhir',
      'hourmeter',
      'hmterkini',
      'hm',
      'readinghm',
    ],
  },
  {
    field: 'source',
    keys: ['sumber', 'source', 'metode', 'tipeupdate'],
  },
  {
    field: 'notes',
    keys: ['catatan', 'keterangan', 'notes', 'note', 'remarks', 'remark'],
  },
];

function detectHeaderRow(matrix: unknown[][]): {
  headerIndex: number;
  columnMap: Partial<Record<FieldKey, number>>;
} | null {
  const maxScan = Math.min(matrix.length, 15);
  for (let r = 0; r < maxScan; r += 1) {
    const row = matrix[r];
    if (!Array.isArray(row)) continue;
    const map: Partial<Record<FieldKey, number>> = {};

    // First pass: exact alias matches (prioritizes "KM Baru" over "KM Terakhir")
    for (const alias of HEADER_ALIASES) {
      for (const key of alias.keys) {
        if (map[alias.field] !== undefined) break;
        const foundIdx = row.findIndex((cell) => norm(cell) === key);
        if (foundIdx !== -1) {
          map[alias.field] = foundIdx;
        }
      }
    }

    // Second pass: substring fallback if required columns still missing
    if (map.unitNo === undefined) {
      const idx = row.findIndex((cell) => {
        const n = norm(cell);
        return n.includes('unit') || n === 'pm' || n.includes('lambung');
      });
      if (idx !== -1) map.unitNo = idx;
    }

    if (map.newKm === undefined) {
      const idx = row.findIndex((cell) => {
        const n = norm(cell);
        return (n.includes('kmbaru') || n.includes('newkm') || (n.includes('km') && !n.includes('sebelum') && !n.includes('lama') && !n.includes('selisih') && !n.includes('prev')));
      });
      if (idx !== -1) map.newKm = idx;
    }

    if (map.unitNo !== undefined && map.newKm !== undefined) {
      return { headerIndex: r, columnMap: map };
    }
  }
  return null;
}

export async function parseUnitKmExcel(
  file: File,
  units: MasterUnit[],
  allowCorrection = false,
): Promise<UnitKmImportPreview> {
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Ukuran file melebihi batas maksimum 10 MB.');
  }

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
  if (workbook.SheetNames.length === 0) {
    throw new Error('File Excel tidak memiliki sheet yang dapat dibaca.');
  }

  // Prefer sheet matching template export or first sheet
  const preferredSheet =
    workbook.SheetNames.find((n) => {
      const k = norm(n);
      return k.includes('updatekm') || k.includes('kmunit') || k.includes('meter');
    }) || workbook.SheetNames[0];

  const sheet = workbook.Sheets[preferredSheet];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  const detected = detectHeaderRow(matrix);
  if (!detected) {
    throw new Error(
      `Header kolom tidak dikenali pada sheet "${preferredSheet}". Pastikan terdapat minimal kolom "Unit No" dan "KM Baru" (atau unduh template).`,
    );
  }

  const unitLookup = new Map<string, MasterUnit>();
  for (const u of units) {
    unitLookup.set(norm(u.unitNo), u);
    unitLookup.set(norm(u.id), u);
  }

  const rows: ImportedUnitKmRow[] = [];
  const errors: UnitKmImportError[] = [];
  const warnings: string[] = [];
  let lowerCount = 0;

  for (let i = detected.headerIndex + 1; i < matrix.length; i += 1) {
    const line = matrix[i];
    if (!Array.isArray(line)) continue;
    const rowNum = i + 1;

    const rawUnit = String(line[detected.columnMap.unitNo!] ?? '').trim();
    const rawKm = line[detected.columnMap.newKm!];

    // Skip fully blank lines or lines where user left KM Baru empty in the pre-filled template
    if (!rawUnit && (rawKm === undefined || rawKm === null || String(rawKm).trim() === '')) {
      continue;
    }
    if (!rawUnit) {
      errors.push({ row: rowNum, message: 'Unit No (PM) kosong.' });
      continue;
    }
    if (rawKm === undefined || rawKm === null || String(rawKm).trim() === '') {
      // Silently skip un-updated rows from pre-filled template
      continue;
    }

    const pm = unitLookup.get(norm(rawUnit));
    if (!pm) {
      errors.push({
        row: rowNum,
        message: `Unit PM "${rawUnit}" tidak ditemukan di Unit Population.`,
      });
      continue;
    }

    const parsedKm = numVal(rawKm);
    if (parsedKm === null || parsedKm < 0) {
      errors.push({
        row: rowNum,
        message: `Nilai KM "${String(rawKm)}" pada unit ${pm.unitNo} tidak valid.`,
      });
      continue;
    }

    const rawHm =
      detected.columnMap.newHm !== undefined ? line[detected.columnMap.newHm] : undefined;
    const parsedHm = numVal(rawHm);
    const nextHm = parsedHm !== null && parsedHm >= 0 ? parsedHm : pm.currentHm || 0;

    const isLower = parsedKm < pm.currentPmKm;
    if (isLower && !allowCorrection) {
      errors.push({
        row: rowNum,
        message: `KM baru (${parsedKm.toLocaleString()}) lebih rendah dari KM saat ini (${pm.currentPmKm.toLocaleString()}) untuk ${pm.unitNo}. Aktifkan opsi koreksi odometer bila memang ingin menurunkan KM.`,
      });
      continue;
    }
    if (isLower) lowerCount += 1;

    const logDate =
      detected.columnMap.logDate !== undefined
        ? parseExcelDate(line[detected.columnMap.logDate])
        : new Date().toISOString().slice(0, 10);

    const source =
      detected.columnMap.source !== undefined && String(line[detected.columnMap.source] ?? '').trim()
        ? String(line[detected.columnMap.source]).trim().slice(0, 40)
        : 'Import Excel KM';

    const notes =
      detected.columnMap.notes !== undefined
        ? String(line[detected.columnMap.notes] ?? '').trim().slice(0, 200)
        : '';

    rows.push({
      rowNumber: rowNum,
      pmId: pm.id,
      pmNo: pm.unitNo,
      logDate,
      previousKm: pm.currentPmKm,
      newKm: parsedKm,
      deltaKm: parsedKm - pm.currentPmKm,
      previousHm: pm.currentHm || 0,
      newHm: nextHm,
      source,
      notes,
      isLowerThanCurrent: isLower,
    });
  }

  if (lowerCount > 0) {
    warnings.push(
      `${lowerCount} baris memiliki KM lebih rendah dari odometer saat ini dan akan diterapkan sebagai koreksi odometer.`,
    );
  }
  if (rows.length === 0 && errors.length === 0) {
    warnings.push(
      'Tidak ada baris dengan nilai "KM Baru" yang terisi. Silakan isi kolom KM Baru pada template terlebih dahulu.',
    );
  }

  return {
    fileName: file.name,
    sheetName: preferredSheet,
    rows,
    errors,
    warnings,
    allowCorrection,
  };
}

export function downloadUnitKmTemplate(units: MasterUnit[]) {
  const wb = XLSX.utils.book_new();
  const today = new Date().toISOString().slice(0, 10);

  const templateRows =
    units.length > 0
      ? [...units]
          .sort((a, b) => a.unitNo.localeCompare(b.unitNo))
          .map((u) => ({
            'Unit No': u.unitNo,
            'Tanggal Log': today,
            'KM Terakhir': u.currentPmKm,
            'KM Baru': '',
            'HM Terakhir': u.currentHm || 0,
            'HM Baru': '',
            Sumber: 'Import Excel KM',
            Catatan: '',
          }))
      : [
          {
            'Unit No': 'PM-401',
            'Tanggal Log': today,
            'KM Terakhir': 148500,
            'KM Baru': 149250,
            'HM Terakhir': 6450,
            'HM Baru': 6480,
            Sumber: 'Import Excel KM',
            Catatan: 'Contoh pembacaan shift',
          },
        ];

  const ws = XLSX.utils.json_to_sheet(templateRows);
  ws['!cols'] = [
    { wch: 16 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 18 },
    { wch: 26 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Update KM Unit');
  XLSX.writeFile(wb, `Template_Update_KM_Unit_${today}.xlsx`);
}

export function exportUnitKmExcel(
  units: MasterUnit[],
  meterLogs: PmMeterLog[],
  runningCountByPmId: Map<string, number>,
  latestLogByPmId: Map<string, PmMeterLog>,
) {
  const wb = XLSX.utils.book_new();
  const today = new Date().toISOString().slice(0, 10);

  const currentRows = [...units]
    .sort((a, b) => a.unitNo.localeCompare(b.unitNo))
    .map((u) => {
      const latest = latestLogByPmId.get(u.id);
      return {
        'Unit No': u.unitNo,
        Model: u.model || '',
        Status: u.status,
        'KM Terkini': u.currentPmKm,
        'HM Terkini': u.currentHm || 0,
        'Tanggal Update Terakhir': latest?.logDate || (u.updatedAt || '').slice(0, 10),
        'Sumber Update': latest?.source || '-',
        'Ban Beroperasi Terkait': runningCountByPmId.get(u.id) || 0,
        Catatan: latest?.notes || u.notes || '',
      };
    });

  const historyRows = meterLogs.map((l) => ({
    'ID Log': l.id,
    'Tanggal Log': l.logDate,
    'Unit No': l.pmNo,
    KM: l.km,
    HM: l.hm || 0,
    Sumber: l.source || '-',
    Catatan: l.notes || '',
    'Waktu Input': (l.createdAt || '').slice(0, 19).replace('T', ' '),
  }));

  const ws1 = XLSX.utils.json_to_sheet(currentRows);
  ws1['!cols'] = [
    { wch: 16 },
    { wch: 18 },
    { wch: 14 },
    { wch: 14 },
    { wch: 12 },
    { wch: 20 },
    { wch: 20 },
    { wch: 22 },
    { wch: 28 },
  ];
  const ws2 = XLSX.utils.json_to_sheet(historyRows);
  ws2['!cols'] = [
    { wch: 22 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 12 },
    { wch: 20 },
    { wch: 28 },
    { wch: 20 },
  ];

  XLSX.utils.book_append_sheet(wb, ws1, 'KM Unit Terkini');
  XLSX.utils.book_append_sheet(wb, ws2, 'Riwayat Update KM');
  XLSX.writeFile(wb, `Data_KM_Unit_${today}.xlsx`);
}

import * as XLSX from 'xlsx';
import type {
  MasterBrand,
  MasterTyre,
  MasterTyreSize,
  TmsDataState,
  TyreStatus,
} from '../types/tms';

export interface ImportedBrandRow {
  rowRef: string;
  id: string;
  name: string;
  code: string;
  country: string;
  isActive: boolean;
  mode: 'New' | 'Update';
}

export interface ImportedSizeRow {
  rowRef: string;
  id: string;
  sizeCode: string;
  rimSize: string;
  nominalOtd: number;
  patternDefault: string;
  plyRating: string;
  isActive: boolean;
  mode: 'New' | 'Update';
}

export interface ImportedTyreRow {
  rowRef: string;
  sn: string;
  brand: string;
  size: string;
  pattern: string;
  otd: number;
  currentTreadDepth: number;
  status: TyreStatus;
  sourceType: string;
  condition: string;
  accumulatedLifetimeKm: number;
  unitCost: number;
  receivedDate: string;
  notes: string;
  mode: 'New' | 'Update';
}

export interface MasterDataImportError {
  sheet: string;
  row: number;
  message: string;
}

export interface MasterDataImportPreview {
  fileName: string;
  detectedSheets: string[];
  brands: ImportedBrandRow[];
  sizes: ImportedSizeRow[];
  tyres: ImportedTyreRow[];
  errors: MasterDataImportError[];
  warnings: string[];
}

function normalizeHeader(h: unknown): string {
  return String(h ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function sanitizeIdPart(raw: string, fallback: string, maxLen = 56): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  return (cleaned || fallback).slice(0, maxLen);
}

function strVal(val: unknown, maxLen: number): string {
  const s = String(val ?? '').trim();
  if (!s || s === '-') return '';
  return s.slice(0, maxLen);
}

function numVal(val: unknown, fallback: number): number {
  if (val === undefined || val === null || val === '') return fallback;
  if (typeof val === 'number') return Number.isFinite(val) ? val : fallback;
  const cleaned = String(val).replace(/,/g, '').trim();
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseBoolActive(val: unknown): boolean {
  const s = String(val ?? '').trim().toLowerCase();
  if (!s) return true;
  if (['false', '0', 'no', 'inactive', 'nonaktif', 'tidak aktif'].includes(s)) return false;
  return true;
}

function parseExcelDate(val: unknown): string {
  const s = String(val ?? '').trim();
  if (!s || s === '-') return '';
  if (typeof val === 'number' && Number.isFinite(val)) {
    const parsed = XLSX.SSF.parse_date_code(val);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`.slice(0, 20);
    }
  }
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  return s.slice(0, 20);
}

function normalizeTyreStatus(val: unknown): TyreStatus {
  const s = String(val ?? '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');
  if (['NEW_STOCK', 'NEW', 'STOCK', 'BARU'].includes(s)) return 'NEW_STOCK';
  if (['SPARE', 'READY'].includes(s)) return 'SPARE';
  if (['INSPECTION', 'HOLD_INSPECTION'].includes(s)) return 'INSPECTION';
  if (['HOLD'].includes(s)) return 'HOLD';
  if (['RESERVED'].includes(s)) return 'RESERVED';
  if (['REPAIR'].includes(s)) return 'REPAIR';
  if (['SCRAP'].includes(s)) return 'SCRAP';
  if (['TRANSFERRED', 'TRANSFER'].includes(s)) return 'TRANSFERRED';
  if (['RUNNING'].includes(s)) return 'SPARE';
  return 'NEW_STOCK';
}

function pickCell(row: Record<string, unknown>, aliases: string[]): unknown {
  for (const alias of aliases) {
    if (alias in row && row[alias] !== undefined && row[alias] !== '') {
      return row[alias];
    }
  }
  return undefined;
}

function sheetToNormalizedRows(sheet: XLSX.WorkSheet): {
  headers: string[];
  rows: { rowNumber: number; data: Record<string, unknown> }[];
} {
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
  let headerIdx = -1;
  for (let i = 0; i < Math.min(matrix.length, 15); i += 1) {
    const nonEmpty = (matrix[i] || []).filter((c) => String(c ?? '').trim() !== '');
    if (nonEmpty.length >= 2) {
      headerIdx = i;
      break;
    }
  }
  if (headerIdx === -1) return { headers: [], rows: [] };

  const rawHeaders = matrix[headerIdx] || [];
  const normHeaders = rawHeaders.map((h) => normalizeHeader(h));
  const rows: { rowNumber: number; data: Record<string, unknown> }[] = [];

  for (let r = headerIdx + 1; r < matrix.length; r += 1) {
    const line = matrix[r] || [];
    if (!line.some((c) => String(c ?? '').trim() !== '')) continue;

    const record: Record<string, unknown> = {};
    for (let c = 0; c < normHeaders.length; c += 1) {
      const key = normHeaders[c];
      if (!key) continue;
      if (!(key in record)) {
        record[key] = line[c];
      }
    }
    rows.push({ rowNumber: r + 1, data: record });
  }

  return { headers: normHeaders.filter(Boolean), rows };
}

export async function parseMasterDataExcel(
  file: File,
  existingData: TmsDataState,
): Promise<MasterDataImportPreview> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (!['xlsx', 'xls', 'csv'].includes(ext)) {
    throw new Error('Unsupported file format. Upload an .xlsx, .xls, or .csv workbook.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('File exceeds the 10 MB maximum upload limit.');
  }

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  if (workbook.SheetNames.length === 0) {
    throw new Error('Workbook contains no sheets.');
  }

  const existingBrandByCode = new Map<string, MasterBrand>(
    existingData.brands.map((b) => [b.code.trim().toUpperCase(), b]),
  );
  const existingBrandByName = new Map<string, MasterBrand>(
    existingData.brands.map((b) => [b.name.trim().toUpperCase(), b]),
  );
  const existingSizeByCode = new Map<string, MasterTyreSize>(
    existingData.sizes.map((s) => [s.sizeCode.trim().toUpperCase(), s]),
  );
  const existingTyreBySn = new Map<string, MasterTyre>(
    existingData.tyres.map((t) => [t.sn.trim().toUpperCase(), t]),
  );

  const brandMap = new Map<string, ImportedBrandRow>();
  const sizeMap = new Map<string, ImportedSizeRow>();
  const tyreMap = new Map<string, ImportedTyreRow>();
  const errors: MasterDataImportError[] = [];
  const warnings: string[] = [];

  for (const sheetName of workbook.SheetNames) {
    const sheetNorm = normalizeHeader(sheetName);
    if (sheetNorm.includes('guide') || sheetNorm.includes('instruction') || sheetNorm.includes('audit')) {
      continue;
    }

    const sheet = workbook.Sheets[sheetName];
    const { headers, rows } = sheetToNormalizedRows(sheet);
    if (rows.length === 0) continue;

    const isTyreSheet =
      sheetNorm.includes('tyre') && !sheetNorm.includes('size')
        ? true
        : headers.some((h) => ['sn', 'serialnumber', 'tyresn', 'noseri'].includes(h));

    const isSizeSheet =
      !isTyreSheet &&
      (sheetNorm.includes('size') ||
        headers.some((h) => ['sizecode', 'nominalotd', 'rimsize', 'plyrating'].includes(h)));

    const isBrandSheet =
      !isTyreSheet &&
      !isSizeSheet &&
      (sheetNorm.includes('brand') ||
        headers.some((h) => ['brandname', 'code', 'kodebrand'].includes(h)));

    if (isBrandSheet) {
      for (const { rowNumber, data } of rows) {
        const name = strVal(pickCell(data, ['brandname', 'name', 'brand', 'merk', 'namabrand']), 80);
        const rawCode = strVal(pickCell(data, ['code', 'brandcode', 'kode', 'kodebrand']), 24).toUpperCase();
        if (!name && !rawCode) continue;
        if (!name || !rawCode) {
          errors.push({
            sheet: sheetName,
            row: rowNumber,
            message: 'Brand Name and Code are both required.',
          });
          continue;
        }
        const existing = existingBrandByCode.get(rawCode) || existingBrandByName.get(name.toUpperCase());
        const id = existing?.id || `BRD-${sanitizeIdPart(rawCode, 'BRD')}`.slice(0, 64);
        brandMap.set(rawCode, {
          rowRef: `${sheetName}!${rowNumber}`,
          id,
          name,
          code: rawCode,
          country: strVal(pickCell(data, ['country', 'negara', 'origin']), 60),
          isActive: parseBoolActive(pickCell(data, ['status', 'isactive', 'active'])),
          mode: existing ? 'Update' : 'New',
        });
      }
      continue;
    }

    if (isSizeSheet) {
      for (const { rowNumber, data } of rows) {
        const sizeCode = strVal(pickCell(data, ['sizecode', 'size', 'tyresize', 'tiresize', 'ukuran']), 40);
        if (!sizeCode) {
          errors.push({ sheet: sheetName, row: rowNumber, message: 'Size Code is required.' });
          continue;
        }
        const nominalOtd = numVal(pickCell(data, ['nominalotd', 'otd', 'otdmm', 'originaltreaddepth']), 24);
        if (nominalOtd < 0) {
          errors.push({ sheet: sheetName, row: rowNumber, message: `${sizeCode}: Nominal OTD cannot be negative.` });
          continue;
        }
        const existing = existingSizeByCode.get(sizeCode.toUpperCase());
        const id = existing?.id || `SZ-${sanitizeIdPart(sizeCode, 'SZ')}`.slice(0, 64);
        sizeMap.set(sizeCode.toUpperCase(), {
          rowRef: `${sheetName}!${rowNumber}`,
          id,
          sizeCode,
          rimSize: strVal(pickCell(data, ['rimsize', 'rim', 'velg']), 32),
          nominalOtd,
          patternDefault: strVal(pickCell(data, ['defaultpattern', 'patterndefault', 'pattern', 'kembangan']), 60),
          plyRating: strVal(pickCell(data, ['plyrating', 'ply', 'pr']), 24),
          isActive: parseBoolActive(pickCell(data, ['status', 'isactive', 'active'])),
          mode: existing ? 'Update' : 'New',
        });
      }
      continue;
    }

    if (isTyreSheet) {
      for (const { rowNumber, data } of rows) {
        const rawSn = strVal(pickCell(data, ['sn', 'serialnumber', 'tyresn', 'noseri']), 64).toUpperCase();
        const sn = rawSn.replace(/[^a-zA-Z0-9_.-]/g, '');
        if (!sn) {
          errors.push({
            sheet: sheetName,
            row: rowNumber,
            message: 'Serial Number (SN) is required (alphanumeric, -, _, .).',
          });
          continue;
        }
        const brand = strVal(pickCell(data, ['brand', 'merk']), 80);
        const size = strVal(pickCell(data, ['size', 'tyresize', 'tiresize', 'ukuran']), 40);
        const pattern = strVal(pickCell(data, ['pattern', 'kembangan']), 60) || 'Standard';
        if (!brand || !size) {
          errors.push({
            sheet: sheetName,
            row: rowNumber,
            message: `SN ${sn}: Brand and Size are required.`,
          });
          continue;
        }
        const otd = numVal(pickCell(data, ['otd', 'otdmm', 'nominalotd']), 24);
        const currentTreadDepth = numVal(
          pickCell(data, ['currenttreaddepth', 'treaddepth', 'rtd', 'currentotd', 'remainingtread']),
          otd,
        );
        const accumulatedLifetimeKm = Math.max(
          0,
          numVal(pickCell(data, ['accumulatedkm', 'accumulatedlifetimekm', 'lifetimekm', 'totalkm']), 0),
        );
        const unitCost = Math.max(0, numVal(pickCell(data, ['unitcost', 'cost', 'price', 'harga']), 0));
        if (otd < 0 || currentTreadDepth < 0) {
          errors.push({ sheet: sheetName, row: rowNumber, message: `SN ${sn}: OTD cannot be negative.` });
          continue;
        }

        const existing = existingTyreBySn.get(sn);
        if (existing?.status === 'RUNNING') {
          warnings.push(`SN ${sn} is currently RUNNING on ${existing.currentComponentNo}; specs updated without unmounting.`);
        }

        tyreMap.set(sn, {
          rowRef: `${sheetName}!${rowNumber}`,
          sn,
          brand,
          size,
          pattern,
          otd,
          currentTreadDepth,
          status: existing?.status === 'RUNNING' ? 'RUNNING' : normalizeTyreStatus(pickCell(data, ['status', 'state'])),
          sourceType: strVal(pickCell(data, ['sourcetype', 'source', 'sumber']), 32) || 'New Tyre',
          condition: strVal(pickCell(data, ['condition', 'kondisi']), 40) || 'Good',
          accumulatedLifetimeKm: existing?.accumulatedLifetimeKm ?? accumulatedLifetimeKm,
          unitCost,
          receivedDate: parseExcelDate(pickCell(data, ['receiveddate', 'date', 'tanggal'])),
          notes: strVal(pickCell(data, ['notes', 'remarks', 'keterangan']), 240),
          mode: existing ? 'Update' : 'New',
        });
      }
    }
  }

  const brands = Array.from(brandMap.values());
  const sizes = Array.from(sizeMap.values());
  const tyres = Array.from(tyreMap.values());

  if (brands.length === 0 && sizes.length === 0 && tyres.length === 0 && errors.length === 0) {
    warnings.push('No Master Brands, Tyre Sizes, or Master Tyres rows were detected. Download the template to check column headers.');
  }

  return {
    fileName: file.name,
    detectedSheets: workbook.SheetNames,
    brands,
    sizes,
    tyres,
    errors,
    warnings,
  };
}

export function downloadMasterDataTemplate() {
  const wb = XLSX.utils.book_new();

  const brandsSheet = XLSX.utils.json_to_sheet([
    { 'Brand Name': 'Bridgestone', Code: 'BS', Country: 'Japan', Status: 'Active' },
    { 'Brand Name': 'Michelin', Code: 'MICH', Country: 'France', Status: 'Active' },
    { 'Brand Name': 'Goodyear', Code: 'GY', Country: 'USA', Status: 'Active' },
  ]);
  brandsSheet['!cols'] = [{ wch: 20 }, { wch: 12 }, { wch: 16 }, { wch: 12 }];

  const sizesSheet = XLSX.utils.json_to_sheet([
    {
      'Size Code': '12.00R24',
      'Rim Size': '8.5-24',
      'Nominal OTD (mm)': 24,
      'Default Pattern': 'M840 / XDY3',
      'Ply Rating': '20PR',
      Status: 'Active',
    },
    {
      'Size Code': '385/65R22.5',
      'Rim Size': '11.75x22.5',
      'Nominal OTD (mm)': 18,
      'Default Pattern': 'R168 / XTE3',
      'Ply Rating': '20PR',
      Status: 'Active',
    },
  ]);
  sizesSheet['!cols'] = [
    { wch: 16 },
    { wch: 14 },
    { wch: 18 },
    { wch: 20 },
    { wch: 12 },
    { wch: 12 },
  ];

  const tyresSheet = XLSX.utils.json_to_sheet([
    {
      SN: 'BS26-1001',
      Brand: 'Bridgestone',
      Size: '12.00R24',
      Pattern: 'M840',
      'OTD (mm)': 24,
      'Current Tread Depth': 24,
      Status: 'NEW_STOCK',
      'Source Type': 'New Tyre',
      Condition: 'New',
      'Accumulated KM': 0,
      'Unit Cost': 920,
      'Received Date': '2026-12-01',
      Notes: 'Initial stock import',
    },
    {
      SN: 'MICH-2004',
      Brand: 'Michelin',
      Size: '12.00R24',
      Pattern: 'XDY3',
      'OTD (mm)': 24,
      'Current Tread Depth': 16,
      Status: 'SPARE',
      'Source Type': 'Spare Tyre',
      Condition: 'Serviceable',
      'Accumulated KM': 22400,
      'Unit Cost': 980,
      'Received Date': '2026-08-15',
      Notes: 'Ready spare',
    },
  ]);
  tyresSheet['!cols'] = [
    { wch: 16 },
    { wch: 16 },
    { wch: 14 },
    { wch: 14 },
    { wch: 12 },
    { wch: 20 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 16 },
    { wch: 12 },
    { wch: 14 },
    { wch: 24 },
  ];

  XLSX.utils.book_append_sheet(wb, brandsSheet, 'Master Brands');
  XLSX.utils.book_append_sheet(wb, sizesSheet, 'Tyre Sizes');
  XLSX.utils.book_append_sheet(wb, tyresSheet, 'Master Tyres');
  XLSX.writeFile(wb, 'Master_Data_Import_Template.xlsx');
}

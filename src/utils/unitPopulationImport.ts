import * as XLSX from 'xlsx';
import type { MasterSet, MasterUnit, MasterVessel, TmsDataState } from '../types/tms';

export interface ImportedUnitRow {
  rowRef: string;
  id: string;
  unitNo: string;
  model: string;
  axleConfig: string;
  positionsCount: number;
  currentPmKm: number;
  currentHm: number;
  status: 'Active' | 'Inactive' | 'Maintenance';
  notes: string;
  mode: 'New' | 'Update';
}

export interface ImportedVesselRow {
  rowRef: string;
  id: string;
  vesselNo: string;
  componentType: 'V1' | 'DL' | 'V2';
  model: string;
  axleConfig: string;
  positionsCount: number;
  status: 'Active' | 'Inactive' | 'Maintenance';
  notes: string;
  mode: 'New' | 'Update';
}

export interface ImportedSetRow {
  rowRef: string;
  id: string;
  setCode: string;
  pmNo: string;
  pmId: string;
  v1No: string;
  v1Id: string;
  dlNo: string;
  dlId: string;
  v2No: string;
  v2Id: string;
  totalPositions: number;
  effectiveDate: string;
  status: 'Active' | 'Inactive';
  mode: 'New' | 'Update';
}

export interface UnitPopulationImportError {
  sheet: string;
  row: number;
  message: string;
}

export interface UnitPopulationImportPreview {
  fileName: string;
  detectedSheets: string[];
  units: ImportedUnitRow[];
  vessels: ImportedVesselRow[];
  sets: ImportedSetRow[];
  totalPositionsGenerated: number;
  errors: UnitPopulationImportError[];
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

function makeUnitDocId(unitNo: string): string {
  return `PM-${sanitizeIdPart(unitNo, 'UNIT')}`.slice(0, 64);
}

function makeVesselDocId(type: 'V1' | 'DL' | 'V2', vesselNo: string): string {
  return `${type}-${sanitizeIdPart(vesselNo, 'VESSEL')}`.slice(0, 64);
}

function makeSetDocId(setCode: string): string {
  return `SET-${sanitizeIdPart(setCode, 'SET')}`.slice(0, 64);
}

function isBlankToken(val: unknown): boolean {
  const s = String(val ?? '').trim();
  if (!s) return true;
  const up = s.toUpperCase();
  return up === '-' || up === 'NONE' || up === 'N/A' || up === 'NA' || up === 'TIDAK ADA';
}

function strVal(val: unknown, maxLen: number): string {
  if (isBlankToken(val)) return '';
  return String(val).trim().slice(0, maxLen);
}

function numVal(val: unknown, fallback: number): number {
  if (val === undefined || val === null || val === '') return fallback;
  if (typeof val === 'number') return Number.isFinite(val) ? val : fallback;
  const cleaned = String(val).replace(/,/g, '').trim();
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseExcelDate(val: unknown): string {
  if (isBlankToken(val)) return new Date().toISOString().slice(0, 10);
  if (typeof val === 'number' && Number.isFinite(val)) {
    const parsed = XLSX.SSF.parse_date_code(val);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      const mm = String(parsed.m).padStart(2, '0');
      const dd = String(parsed.d).padStart(2, '0');
      return `${parsed.y}-${mm}-${dd}`.slice(0, 20);
    }
  }
  const s = String(val).trim();
  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }
  const dmyMatch = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmyMatch) {
    return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
  }
  return s.slice(0, 20);
}

function normalizeUnitStatus(val: unknown): 'Active' | 'Inactive' | 'Maintenance' {
  const s = String(val ?? '').trim().toLowerCase();
  if (!s || s === 'active' || s === 'aktif' || s === 'ready' || s === 'running') return 'Active';
  if (s === 'inactive' || s === 'nonaktif' || s === 'tidak aktif' || s === 'retired') return 'Inactive';
  if (s === 'maintenance' || s === 'maint' || s === 'breakdown' || s === 'repair' || s === 'workshop') {
    return 'Maintenance';
  }
  return 'Active';
}

function normalizeSetStatus(val: unknown): 'Active' | 'Inactive' {
  const s = String(val ?? '').trim().toLowerCase();
  if (s === 'inactive' || s === 'nonaktif' || s === 'tidak aktif') return 'Inactive';
  return 'Active';
}

function normalizeComponentType(val: unknown): 'PM' | 'V1' | 'DL' | 'V2' | null {
  const s = String(val ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (s === 'PM' || s === 'PRIMEMOVER' || s === 'TRACTOR' || s === 'HEAD') return 'PM';
  if (s === 'V1' || s === 'VESSEL1' || s === 'TRAILER1') return 'V1';
  if (s === 'DL' || s === 'DOLLY' || s === 'CONVERTERDOLLY') return 'DL';
  if (s === 'V2' || s === 'VESSEL2' || s === 'TRAILER2') return 'V2';
  return null;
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
    const hasAnyValue = line.some((c) => String(c ?? '').trim() !== '');
    if (!hasAnyValue) continue;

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

export async function parseUnitPopulationExcel(
  file: File,
  existingData: TmsDataState,
): Promise<UnitPopulationImportPreview> {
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

  const existingUnitByNo = new Map<string, MasterUnit>(
    existingData.units.map((u) => [u.unitNo.trim().toUpperCase(), u]),
  );
  const existingVesselByKey = new Map<string, MasterVessel>(
    existingData.vessels.map((v) => [`${v.componentType}:${v.vesselNo.trim().toUpperCase()}`, v]),
  );
  const existingSetByCode = new Map<string, MasterSet>(
    existingData.sets.map((s) => [s.setCode.trim().toUpperCase(), s]),
  );

  const unitMap = new Map<string, ImportedUnitRow>();
  const vesselMap = new Map<string, ImportedVesselRow>();
  const setMap = new Map<string, ImportedSetRow>();
  const errors: UnitPopulationImportError[] = [];
  const warnings: string[] = [];

  const upsertUnit = (candidate: Omit<ImportedUnitRow, 'id' | 'mode'>): ImportedUnitRow => {
    const key = candidate.unitNo.trim().toUpperCase();
    const existingDb = existingUnitByNo.get(key);
    const id = existingDb?.id || makeUnitDocId(candidate.unitNo);
    const prev = unitMap.get(key);
    const merged: ImportedUnitRow = {
      rowRef: candidate.rowRef,
      id,
      unitNo: candidate.unitNo,
      model: candidate.model || prev?.model || existingDb?.model || '',
      axleConfig: candidate.axleConfig || prev?.axleConfig || existingDb?.axleConfig || '6x4 (2 Steer + 8 Drive)',
      positionsCount: candidate.positionsCount || prev?.positionsCount || existingDb?.positionsCount || 10,
      currentPmKm:
        candidate.currentPmKm > 0
          ? candidate.currentPmKm
          : prev?.currentPmKm ?? existingDb?.currentPmKm ?? 0,
      currentHm:
        candidate.currentHm > 0
          ? candidate.currentHm
          : prev?.currentHm ?? existingDb?.currentHm ?? 0,
      status: candidate.status || prev?.status || existingDb?.status || 'Active',
      notes: candidate.notes || prev?.notes || existingDb?.notes || '',
      mode: existingDb ? 'Update' : 'New',
    };
    unitMap.set(key, merged);
    return merged;
  };

  const upsertVessel = (candidate: Omit<ImportedVesselRow, 'id' | 'mode'>): ImportedVesselRow => {
    const key = `${candidate.componentType}:${candidate.vesselNo.trim().toUpperCase()}`;
    const existingDb = existingVesselByKey.get(key);
    const id = existingDb?.id || makeVesselDocId(candidate.componentType, candidate.vesselNo);
    const prev = vesselMap.get(key);
    const defaultPos = candidate.componentType === 'DL' ? 8 : 12;
    const defaultAxle = candidate.componentType === 'DL' ? 'Tandem Dual' : 'Tri-Axle Dual';
    const merged: ImportedVesselRow = {
      rowRef: candidate.rowRef,
      id,
      vesselNo: candidate.vesselNo,
      componentType: candidate.componentType,
      model: candidate.model || prev?.model || existingDb?.model || '',
      axleConfig: candidate.axleConfig || prev?.axleConfig || existingDb?.axleConfig || defaultAxle,
      positionsCount: candidate.positionsCount || prev?.positionsCount || existingDb?.positionsCount || defaultPos,
      status: candidate.status || prev?.status || existingDb?.status || 'Active',
      notes: candidate.notes || prev?.notes || existingDb?.notes || '',
      mode: existingDb ? 'Update' : 'New',
    };
    vesselMap.set(key, merged);
    return merged;
  };

  const deferredSetRows: {
    sheetName: string;
    rowNumber: number;
    setCode: string;
    pmNo: string;
    v1No: string;
    dlNo: string;
    v2No: string;
    effectiveDate: string;
    status: 'Active' | 'Inactive';
  }[] = [];

  for (const sheetName of workbook.SheetNames) {
    const sheetNorm = normalizeHeader(sheetName);
    if (sheetNorm.includes('guide') || sheetNorm.includes('instruction') || sheetNorm.includes('petunjuk')) {
      continue;
    }

    const sheet = workbook.Sheets[sheetName];
    const { headers, rows } = sheetToNormalizedRows(sheet);
    if (rows.length === 0) continue;

    const hasSetColumns =
      headers.some((h) => ['setcode', 'kodeset', 'fleetset', 'combinationcode'].includes(h)) ||
      headers.some((h) => ['vessel1v1', 'v1vesselno', 'v1no', 'vessel1'].includes(h)) ||
      sheetNorm.includes('set') ||
      sheetNorm.includes('combination');

    const hasComponentTypeCol = headers.some((h) =>
      ['type', 'componenttype', 'tipe', 'jenis', 'kategori'].includes(h),
    );

    const isPmSheet =
      !hasSetColumns &&
      (sheetNorm.includes('primemover') || sheetNorm === 'pm' || sheetNorm === 'units' || sheetNorm.includes('unit'));

    const isVesselSheet =
      !hasSetColumns &&
      (sheetNorm.includes('vessel') || sheetNorm.includes('dolly') || sheetNorm === 'v1' || sheetNorm === 'dl' || sheetNorm === 'v2');

    // Mode 1: Prime Movers sheet
    if (isPmSheet && !hasComponentTypeCol) {
      for (const { rowNumber, data } of rows) {
        const unitNo = strVal(
          pickCell(data, ['pmunitno', 'unitno', 'pmno', 'pm', 'primemover', 'primemoverpm', 'unit']),
          40,
        );
        if (!unitNo) {
          errors.push({ sheet: sheetName, row: rowNumber, message: 'Missing PM Unit No.' });
          continue;
        }
        const pos = Math.round(
          numVal(
            pickCell(data, ['positions', 'positionscount', 'totalpos', 'totaltyrepos', 'pos', 'jumlahban', 'tyrepositions']),
            10,
          ),
        );
        if (pos < 1 || pos > 24) {
          errors.push({
            sheet: sheetName,
            row: rowNumber,
            message: `PM ${unitNo}: Positions must be between 1 and 24 (got ${pos}).`,
          });
          continue;
        }
        const km = numVal(pickCell(data, ['currentkm', 'currentpmkm', 'pmkm', 'km', 'odometer']), 0);
        const hm = numVal(pickCell(data, ['currenthm', 'pmhm', 'hm', 'hourmeter']), 0);
        if (km < 0 || hm < 0) {
          errors.push({ sheet: sheetName, row: rowNumber, message: `PM ${unitNo}: KM/HM cannot be negative.` });
          continue;
        }
        upsertUnit({
          rowRef: `${sheetName}!${rowNumber}`,
          unitNo,
          model: strVal(pickCell(data, ['model', 'unitmodel', 'pmmodel', 'tipe']), 80),
          axleConfig: strVal(pickCell(data, ['axleconfig', 'axle', 'konfigurasiaxle', 'config']), 80),
          positionsCount: pos,
          currentPmKm: km,
          currentHm: hm,
          status: normalizeUnitStatus(pickCell(data, ['status', 'state'])),
          notes: strVal(pickCell(data, ['notes', 'remarks', 'keterangan', 'catatan']), 240),
        });
      }
      continue;
    }

    // Mode 2: Vessels & Dollies sheet OR Generic Component sheet with Type column
    if (isVesselSheet || (hasComponentTypeCol && !hasSetColumns)) {
      for (const { rowNumber, data } of rows) {
        const rawType = pickCell(data, ['type', 'componenttype', 'tipe', 'jenis', 'kategori']);
        const compType = normalizeComponentType(rawType);
        if (!compType) {
          errors.push({
            sheet: sheetName,
            row: rowNumber,
            message: `Invalid component Type "${String(rawType ?? '')}". Expected PM, V1, DL, or V2.`,
          });
          continue;
        }

        if (compType === 'PM') {
          const unitNo = strVal(
            pickCell(data, ['pmunitno', 'unitno', 'vesseldollyid', 'id', 'nomor', 'unit']),
            40,
          );
          if (!unitNo) {
            errors.push({ sheet: sheetName, row: rowNumber, message: 'Missing PM Unit No.' });
            continue;
          }
          const pos = Math.round(
            numVal(pickCell(data, ['positions', 'positionscount', 'totalpos', 'totaltyrepos', 'pos', 'jumlahban']), 10),
          );
          if (pos < 1 || pos > 24) {
            errors.push({ sheet: sheetName, row: rowNumber, message: `PM ${unitNo}: Positions must be 1–24.` });
            continue;
          }
          const km = numVal(pickCell(data, ['currentkm', 'currentpmkm', 'pmkm', 'km', 'odometer']), 0);
          const hm = numVal(pickCell(data, ['currenthm', 'pmhm', 'hm', 'hourmeter']), 0);
          if (km < 0 || hm < 0) {
            errors.push({ sheet: sheetName, row: rowNumber, message: `PM ${unitNo}: KM/HM cannot be negative.` });
            continue;
          }
          upsertUnit({
            rowRef: `${sheetName}!${rowNumber}`,
            unitNo,
            model: strVal(pickCell(data, ['model', 'unitmodel', 'tipe']), 80),
            axleConfig: strVal(pickCell(data, ['axleconfig', 'axle', 'konfigurasiaxle', 'config']), 80),
            positionsCount: pos,
            currentPmKm: km,
            currentHm: hm,
            status: normalizeUnitStatus(pickCell(data, ['status', 'state'])),
            notes: strVal(pickCell(data, ['notes', 'remarks', 'keterangan', 'catatan']), 240),
          });
        } else {
          const vesselNo = strVal(
            pickCell(data, ['vesseldollyid', 'vesselno', 'vesselid', 'dollyno', 'unitno', 'id', 'nomorvessel', 'vessel']),
            40,
          );
          if (!vesselNo) {
            errors.push({ sheet: sheetName, row: rowNumber, message: `Missing ${compType} Vessel / Dolly ID.` });
            continue;
          }
          const defaultPos = compType === 'DL' ? 8 : 12;
          const pos = Math.round(
            numVal(
              pickCell(data, ['positions', 'positionscount', 'totalpos', 'totaltyrepos', 'pos', 'jumlahban']),
              defaultPos,
            ),
          );
          if (pos < 1 || pos > 24) {
            errors.push({
              sheet: sheetName,
              row: rowNumber,
              message: `${compType} ${vesselNo}: Positions must be between 1 and 24 (got ${pos}).`,
            });
            continue;
          }
          upsertVessel({
            rowRef: `${sheetName}!${rowNumber}`,
            vesselNo,
            componentType: compType,
            model: strVal(pickCell(data, ['model', 'vesselmodel']), 80),
            axleConfig: strVal(pickCell(data, ['axleconfig', 'axle', 'konfigurasiaxle', 'config']), 80),
            positionsCount: pos,
            status: normalizeUnitStatus(pickCell(data, ['status', 'state'])),
            notes: strVal(pickCell(data, ['notes', 'remarks', 'keterangan', 'catatan']), 240),
          });
        }
      }
      continue;
    }

    // Mode 3: Fleet Combinations (Sets) sheet (also supports standalone single-sheet combined format)
    for (const { rowNumber, data } of rows) {
      const setCode = strVal(
        pickCell(data, ['setcode', 'set', 'kodeset', 'fleetset', 'combinationcode', 'roadtrain']),
        40,
      );
      const pmNo = strVal(
        pickCell(data, ['pmunitno', 'primemoverpm', 'primemover', 'pmno', 'pm', 'unitno', 'tractor']),
        40,
      );
      if (!setCode && !pmNo) continue;
      if (!pmNo) {
        errors.push({
          sheet: sheetName,
          row: rowNumber,
          message: `Set "${setCode}": Prime Mover (PM) is required.`,
        });
        continue;
      }

      const finalSetCode = setCode || `SET-${pmNo}`.slice(0, 40);
      const pmPos = Math.round(numVal(pickCell(data, ['pmpositions', 'pmpos', 'pmtyrepos', 'pospm']), 0));
      const pmKm = numVal(pickCell(data, ['pmcurrentkm', 'pmkm', 'currentkm', 'km', 'odometer']), 0);
      const pmHm = numVal(pickCell(data, ['pmcurrenthm', 'pmhm', 'currenthm', 'hm', 'hourmeter']), 0);
      if (pmKm < 0 || pmHm < 0) {
        errors.push({ sheet: sheetName, row: rowNumber, message: `PM ${pmNo}: KM/HM cannot be negative.` });
        continue;
      }
      if (pmPos !== 0 && (pmPos < 1 || pmPos > 24)) {
        errors.push({ sheet: sheetName, row: rowNumber, message: `PM ${pmNo}: Positions must be 1–24.` });
        continue;
      }

      if (!unitMap.has(pmNo.toUpperCase())) {
        upsertUnit({
          rowRef: `${sheetName}!${rowNumber}`,
          unitNo: pmNo,
          model: strVal(pickCell(data, ['pmmodel', 'primemovermodel']), 80),
          axleConfig: strVal(pickCell(data, ['pmaxleconfig', 'pmaxle']), 80),
          positionsCount: pmPos || existingUnitByNo.get(pmNo.toUpperCase())?.positionsCount || 10,
          currentPmKm: pmKm,
          currentHm: pmHm,
          status: 'Active',
          notes: '',
        });
      }

      const v1No = strVal(pickCell(data, ['v1vesselno', 'vessel1v1', 'vessel1', 'v1no', 'v1']), 40);
      const v1Pos = Math.round(numVal(pickCell(data, ['v1positions', 'v1pos', 'v1tyrepos', 'posv1']), 0));
      if (v1No) {
        if (v1Pos !== 0 && (v1Pos < 1 || v1Pos > 24)) {
          errors.push({ sheet: sheetName, row: rowNumber, message: `V1 ${v1No}: Positions must be 1–24.` });
          continue;
        }
        if (!vesselMap.has(`V1:${v1No.toUpperCase()}`)) {
          upsertVessel({
            rowRef: `${sheetName}!${rowNumber}`,
            vesselNo: v1No,
            componentType: 'V1',
            model: strVal(pickCell(data, ['v1model', 'vessel1model']), 80),
            axleConfig: '',
            positionsCount: v1Pos || existingVesselByKey.get(`V1:${v1No.toUpperCase()}`)?.positionsCount || 12,
            status: 'Active',
            notes: '',
          });
        }
      }

      const dlNo = strVal(pickCell(data, ['dldollyno', 'dollydl', 'dolly', 'dlno', 'dl']), 40);
      const dlPos = Math.round(numVal(pickCell(data, ['dlpositions', 'dlpos', 'dltyrepos', 'posdl']), 0));
      if (dlNo) {
        if (dlPos !== 0 && (dlPos < 1 || dlPos > 24)) {
          errors.push({ sheet: sheetName, row: rowNumber, message: `DL ${dlNo}: Positions must be 1–24.` });
          continue;
        }
        if (!vesselMap.has(`DL:${dlNo.toUpperCase()}`)) {
          upsertVessel({
            rowRef: `${sheetName}!${rowNumber}`,
            vesselNo: dlNo,
            componentType: 'DL',
            model: strVal(pickCell(data, ['dlmodel', 'dollymodel']), 80),
            axleConfig: '',
            positionsCount: dlPos || existingVesselByKey.get(`DL:${dlNo.toUpperCase()}`)?.positionsCount || 8,
            status: 'Active',
            notes: '',
          });
        }
      }

      const v2No = strVal(pickCell(data, ['v2vesselno', 'vessel2v2', 'vessel2', 'v2no', 'v2']), 40);
      const v2Pos = Math.round(numVal(pickCell(data, ['v2positions', 'v2pos', 'v2tyrepos', 'posv2']), 0));
      if (v2No) {
        if (v2Pos !== 0 && (v2Pos < 1 || v2Pos > 24)) {
          errors.push({ sheet: sheetName, row: rowNumber, message: `V2 ${v2No}: Positions must be 1–24.` });
          continue;
        }
        if (!vesselMap.has(`V2:${v2No.toUpperCase()}`)) {
          upsertVessel({
            rowRef: `${sheetName}!${rowNumber}`,
            vesselNo: v2No,
            componentType: 'V2',
            model: strVal(pickCell(data, ['v2model', 'vessel2model']), 80),
            axleConfig: '',
            positionsCount: v2Pos || existingVesselByKey.get(`V2:${v2No.toUpperCase()}`)?.positionsCount || 12,
            status: 'Active',
            notes: '',
          });
        }
      }

      const hasSetLink = Boolean(setCode || v1No || dlNo || v2No);
      if (hasSetLink) {
        deferredSetRows.push({
          sheetName,
          rowNumber,
          setCode: finalSetCode,
          pmNo,
          v1No,
          dlNo,
          v2No,
          effectiveDate: parseExcelDate(pickCell(data, ['effectivedate', 'date', 'tanggal', 'tanggaleffective', 'tgl'])),
          status: normalizeSetStatus(pickCell(data, ['status', 'state'])),
        });
      }
    }
  }

  // Resolve deferred sets now that PMs and Vessels from all sheets have been parsed
  for (const s of deferredSetRows) {
    const pm = unitMap.get(s.pmNo.toUpperCase());
    if (!pm) continue;

    const v1 = s.v1No ? vesselMap.get(`V1:${s.v1No.toUpperCase()}`) : undefined;
    const dl = s.dlNo ? vesselMap.get(`DL:${s.dlNo.toUpperCase()}`) : undefined;
    const v2 = s.v2No ? vesselMap.get(`V2:${s.v2No.toUpperCase()}`) : undefined;

    const existingDbSet = existingSetByCode.get(s.setCode.toUpperCase());
    const totalPositions =
      pm.positionsCount +
      (v1?.positionsCount || 0) +
      (dl?.positionsCount || 0) +
      (v2?.positionsCount || 0);

    setMap.set(s.setCode.toUpperCase(), {
      rowRef: `${s.sheetName}!${s.rowNumber}`,
      id: existingDbSet?.id || makeSetDocId(s.setCode),
      setCode: s.setCode,
      pmNo: pm.unitNo,
      pmId: pm.id,
      v1No: v1?.vesselNo || '',
      v1Id: v1?.id || '',
      dlNo: dl?.vesselNo || '',
      dlId: dl?.id || '',
      v2No: v2?.vesselNo || '',
      v2Id: v2?.id || '',
      totalPositions,
      effectiveDate: s.effectiveDate,
      status: s.status,
      mode: existingDbSet ? 'Update' : 'New',
    });
  }

  const units = Array.from(unitMap.values());
  const vessels = Array.from(vesselMap.values());
  const sets = Array.from(setMap.values());

  if (units.length === 0 && vessels.length === 0 && sets.length === 0 && errors.length === 0) {
    warnings.push(
      'No matching Unit Population rows were detected. Download the template to check expected column headers.',
    );
  }

  const totalPositionsGenerated =
    units.reduce((sum, u) => sum + u.positionsCount, 0) +
    vessels.reduce((sum, v) => sum + v.positionsCount, 0);

  return {
    fileName: file.name,
    detectedSheets: workbook.SheetNames,
    units,
    vessels,
    sets,
    totalPositionsGenerated,
    errors,
    warnings,
  };
}

export function downloadUnitPopulationTemplate() {
  const wb = XLSX.utils.book_new();

  const setsSheet = XLSX.utils.json_to_sheet([
    {
      'Set Code': 'RT-01',
      'Prime Mover (PM)': 'PMSC K039',
      'Vessel 1 (V1)': 'V1-101',
      'Dolly (DL)': 'DL-201',
      'Vessel 2 (V2)': 'V2-301',
      'Effective Date': '2026-12-01',
      Status: 'Active',
    },
    {
      'Set Code': 'RT-02',
      'Prime Mover (PM)': 'PMSC K038',
      'Vessel 1 (V1)': 'V1-102',
      'Dolly (DL)': 'DL-202',
      'Vessel 2 (V2)': 'V2-302',
      'Effective Date': '2026-12-01',
      Status: 'Active',
    },
  ]);
  setsSheet['!cols'] = [
    { wch: 14 },
    { wch: 20 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 12 },
  ];

  const pmSheet = XLSX.utils.json_to_sheet([
    {
      'PM Unit No': 'PMSC K039',
      Model: 'Scania R620 Mining',
      'Axle Config': '6x4 (2 Steer + 8 Drive)',
      Positions: 10,
      'Current KM': 124500,
      'Current HM': 5320,
      Status: 'Active',
      Notes: 'Primary coal hauling tractor',
    },
    {
      'PM Unit No': 'PMSC K038',
      Model: 'Scania R620 Mining',
      'Axle Config': '6x4 (2 Steer + 8 Drive)',
      Positions: 10,
      'Current KM': 118900,
      'Current HM': 5010,
      Status: 'Active',
      Notes: '',
    },
  ]);
  pmSheet['!cols'] = [
    { wch: 16 },
    { wch: 22 },
    { wch: 26 },
    { wch: 12 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 28 },
  ];

  const vesselsSheet = XLSX.utils.json_to_sheet([
    {
      'Vessel / Dolly ID': 'V1-101',
      Type: 'V1',
      Model: 'Side Tipper 65T',
      'Axle Config': 'Tri-Axle Dual',
      Positions: 12,
      Status: 'Active',
      Notes: '',
    },
    {
      'Vessel / Dolly ID': 'DL-201',
      Type: 'DL',
      Model: 'Heavy Converter Dolly',
      'Axle Config': 'Tandem Dual',
      Positions: 8,
      Status: 'Active',
      Notes: '',
    },
    {
      'Vessel / Dolly ID': 'V2-301',
      Type: 'V2',
      Model: 'Rear Tipper 65T',
      'Axle Config': 'Tri-Axle Dual',
      Positions: 12,
      Status: 'Active',
      Notes: '',
    },
    {
      'Vessel / Dolly ID': 'V1-102',
      Type: 'V1',
      Model: 'Side Tipper 65T',
      'Axle Config': 'Tri-Axle Dual',
      Positions: 12,
      Status: 'Active',
      Notes: '',
    },
    {
      'Vessel / Dolly ID': 'DL-202',
      Type: 'DL',
      Model: 'Heavy Converter Dolly',
      'Axle Config': 'Tandem Dual',
      Positions: 8,
      Status: 'Active',
      Notes: '',
    },
    {
      'Vessel / Dolly ID': 'V2-302',
      Type: 'V2',
      Model: 'Rear Tipper 65T',
      'Axle Config': 'Tri-Axle Dual',
      Positions: 12,
      Status: 'Active',
      Notes: '',
    },
  ]);
  vesselsSheet['!cols'] = [
    { wch: 20 },
    { wch: 10 },
    { wch: 24 },
    { wch: 18 },
    { wch: 12 },
    { wch: 14 },
    { wch: 24 },
  ];

  XLSX.utils.book_append_sheet(wb, setsSheet, 'Fleet Combinations');
  XLSX.utils.book_append_sheet(wb, pmSheet, 'Prime Movers');
  XLSX.utils.book_append_sheet(wb, vesselsSheet, 'Vessels & Dollies');
  XLSX.writeFile(wb, 'Unit_Population_Import_Template.xlsx');
}

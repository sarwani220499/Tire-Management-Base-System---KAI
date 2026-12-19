import * as XLSX from 'xlsx';
import type {
  InstallSource,
  MasterPosition,
  MasterUnit,
  RemoveDestination,
  TmsDataState,
} from '../types/tms';

export interface ImportedRemoveInstallRow {
  rowNumber: number;
  txDate: string;
  startTime: string;
  finishTime: string;
  durHours: number;
  jobRemarks: string;
  pmId: string;
  unitNo: string;
  unitNoSecondary: string;
  position: MasterPosition;
  hm: number;
  km: number;

  doInstall: boolean;
  installSource: InstallSource;
  installSn: string;
  installRtDr: number;
  installRtDl: number;
  installPattern: string;
  installBrand: string;
  installSize: string;
  installOtd: number;
  installWornPct: number;
  installTire: string;
  installTube: string;
  installFlap: string;
  installWheelRim: string;
  installRemarks: string;
  ifCannibal: string;
  autoCreateInstallTyre: boolean;

  doRemove: boolean;
  removeSn: string;
  removeRtDl: number;
  removeRtDr: number;
  removePattern: string;
  removeBrand: string;
  removeSize: string;
  removeOtd: number;
  removeWornPct: number;
  tyreReason: string;
  remarksTyre: string;
  posisiDamage: string;
  tagVelg: string;
  velgReason: string;
  removeDestination: RemoveDestination;
  autoCreateRemoveTyre: boolean;
}

export interface RemoveInstallImportError {
  sheet: string;
  row: number;
  message: string;
}

export interface RemoveInstallImportPreview {
  fileName: string;
  sheetName: string;
  rows: ImportedRemoveInstallRow[];
  errors: RemoveInstallImportError[];
  warnings: string[];
}

function norm(v: unknown): string {
  return String(v ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function isBlank(v: unknown): boolean {
  const s = String(v ?? '').trim();
  if (!s) return true;
  const up = s.toUpperCase();
  return up === '-' || up === 'NONE' || up === 'N/A' || up === 'NA';
}

function strVal(v: unknown, maxLen: number): string {
  if (isBlank(v)) return '';
  return String(v).trim().slice(0, maxLen);
}

function numVal(v: unknown, fallback: number): number {
  if (v === undefined || v === null || v === '') return fallback;
  if (typeof v === 'number') return Number.isFinite(v) ? v : fallback;
  const parsed = Number(String(v).replace(/,/g, '').replace('%', '').trim());
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseExcelDate(val: unknown): string {
  if (isBlank(val)) return new Date().toISOString().slice(0, 10);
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

function parseExcelTime(val: unknown, fallback: string): string {
  if (isBlank(val)) return fallback;
  if (typeof val === 'number' && Number.isFinite(val)) {
    const totalMins = Math.round((val % 1) * 24 * 60);
    const hh = String(Math.floor(totalMins / 60) % 24).padStart(2, '0');
    const mm = String(totalMins % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  }
  const s = String(val).trim();
  const m = s.match(/^(\d{1,2}):(\d{2})/);
  if (m) return `${m[1].padStart(2, '0')}:${m[2]}`;
  return s.slice(0, 16);
}

function calcDurHours(start: string, finish: string): number {
  const [sh, sm] = start.split(':').map(Number);
  const [fh, fm] = finish.split(':').map(Number);
  if ([sh, sm, fh, fm].some(Number.isNaN)) return 0;
  let mins = fh * 60 + fm - (sh * 60 + sm);
  if (mins < 0) mins += 24 * 60;
  return Number((mins / 60).toFixed(2));
}

function normalizeInstallSource(val: unknown, fallback: InstallSource): InstallSource {
  const s = norm(val);
  if (!s) return fallback;
  if (s.includes('new') || s.includes('baru')) return 'New Tyre';
  if (s.includes('repair') || s.includes('vulcan')) return 'Repaired Tyre';
  if (s.includes('transfer')) return 'Transferred Tyre';
  if (s.includes('spare') || s.includes('stock')) return 'Spare Tyre';
  return fallback;
}

function normalizeRemoveDestination(val: unknown): RemoveDestination {
  const s = norm(val);
  if (!s || s.includes('spare') || s.includes('stock')) return 'SPARE';
  if (s.includes('scrap') || s.includes('afkir') || s.includes('buang')) return 'SCRAP';
  if (s.includes('repair') || s.includes('perbaik')) return 'REPAIR';
  if (s.includes('transfer') || s.includes('pindah')) return 'TRANSFERRED';
  if (s.includes('inspect') || s.includes('hold')) return 'INSPECTION';
  return 'SPARE';
}

function parsePosOrder(rawPos: string): number | null {
  const m = rawPos.match(/(\d+)/);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) && n >= 1 ? n : null;
}

export async function parseRemoveInstallExcel(
  file: File,
  existingData: TmsDataState,
): Promise<RemoveInstallImportPreview> {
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

  // Pick first non-guide sheet (or one matching remove/install/tx)
  const targetSheetName =
    workbook.SheetNames.find((n) => {
      const k = norm(n);
      return k.includes('remove') || k.includes('install') || k.includes('ledger') || k.includes('tx');
    }) ||
    workbook.SheetNames.find((n) => !norm(n).includes('guide') && !norm(n).includes('instruction')) ||
    workbook.SheetNames[0];

  const sheet = workbook.Sheets[targetSheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });

  // Detect optional 2-row grouped header vs 1-row flat header
  let groupRowIdx = -1;
  let headerRowIdx = -1;
  for (let i = 0; i < Math.min(matrix.length, 10); i += 1) {
    const rowNorms = (matrix[i] || []).map((c) => norm(c));
    if (
      rowNorms.some((c) => c === 'timeprogress') ||
      (rowNorms.includes('install') && rowNorms.includes('remove'))
    ) {
      groupRowIdx = i;
      headerRowIdx = i + 1;
      break;
    }
    const nonEmpty = (matrix[i] || []).filter((c) => String(c ?? '').trim() !== '');
    if (nonEmpty.length >= 4 && headerRowIdx === -1) {
      headerRowIdx = i;
    }
  }

  if (headerRowIdx === -1 || headerRowIdx >= matrix.length) {
    throw new Error(`Could not detect transaction columns in sheet "${targetSheetName}".`);
  }

  // Build column map: assign each column index to semantic field name
  const subHeaders = (matrix[headerRowIdx] || []).map((c) => norm(c));
  const groups: Array<'TIME' | 'INSTALL' | 'REMOVE' | ''> = [];
  if (groupRowIdx >= 0) {
    let activeGroup: 'TIME' | 'INSTALL' | 'REMOVE' | '' = '';
    const grpRow = matrix[groupRowIdx] || [];
    for (let c = 0; c < subHeaders.length; c += 1) {
      const g = norm(grpRow[c]);
      if (g.includes('timeprogress') || g === 'time') activeGroup = 'TIME';
      else if (g === 'install') activeGroup = 'INSTALL';
      else if (g === 'remove') activeGroup = 'REMOVE';
      groups[c] = activeGroup;
    }
  }

  const colMap = new Map<string, number>();
  let seenUnitNoCount = 0;

  for (let c = 0; c < subHeaders.length; c += 1) {
    const h = subHeaders[c];
    if (!h) continue;
    const grp = groups[c] || '';

    // Explicit prefixed headers first
    if (['date', 'txdate', 'tanggal', 'tgl'].includes(h) && !colMap.has('txDate')) colMap.set('txDate', c);
    else if (['start', 'starttime', 'mulai'].includes(h)) colMap.set('startTime', c);
    else if (['finish', 'finishtime', 'selesai', 'end'].includes(h)) colMap.set('finishTime', c);
    else if (['durjam', 'dur', 'duration', 'durhours'].includes(h)) colMap.set('durHours', c);
    else if (['jobremarks', 'jobremark', 'pekerjaan'].includes(h)) colMap.set('jobRemarks', c);
    else if (['pmunitno', 'pmno', 'pm', 'primemover'].includes(h)) colMap.set('unitNo', c);
    else if (['componentvesselno', 'componentno', 'vesselno', 'unitnosecondary', 'component'].includes(h))
      colMap.set('unitNoSecondary', c);
    else if (h === 'unitno') {
      if (seenUnitNoCount === 0) colMap.set('unitNo', c);
      else colMap.set('unitNoSecondary', c);
      seenUnitNoCount += 1;
    } else if (['pos', 'poscode', 'position', 'posisi'].includes(h)) colMap.set('posCode', c);
    else if (h === 'hm' || h === 'hourmeter') colMap.set('hm', c);
    else if (h === 'km' || h === 'pmkm' || h === 'odometer') colMap.set('km', c);
    // Install explicit
    else if (['installsource', 'source', 'sumber'].includes(h)) colMap.set('installSource', c);
    else if (['installsn', 'installserialnumber'].includes(h)) colMap.set('installSn', c);
    else if (h === 'installrtdr') colMap.set('installRtDr', c);
    else if (h === 'installrtdl') colMap.set('installRtDl', c);
    else if (h === 'installpattern') colMap.set('installPattern', c);
    else if (h === 'installbrand') colMap.set('installBrand', c);
    else if (['installsize', 'installtiresize', 'installtyresize'].includes(h)) colMap.set('installSize', c);
    else if (h === 'installotd') colMap.set('installOtd', c);
    else if (['installworn', 'installwornpct'].includes(h)) colMap.set('installWornPct', c);
    else if (h === 'installtire' || h === 'tire') colMap.set('installTire', c);
    else if (h === 'installtube' || h === 'tube') colMap.set('installTube', c);
    else if (h === 'installflap' || h === 'flap') colMap.set('installFlap', c);
    else if (h === 'installwheelrim' || h === 'wheelrim') colMap.set('installWheelRim', c);
    else if (h === 'installremarks') colMap.set('installRemarks', c);
    else if (h === 'ifcannibal' || h === 'cannibal') colMap.set('ifCannibal', c);
    // Remove explicit
    else if (['removesn', 'removeserialnumber'].includes(h)) colMap.set('removeSn', c);
    else if (h === 'removertdl') colMap.set('removeRtDl', c);
    else if (h === 'removertdr') colMap.set('removeRtDr', c);
    else if (h === 'removepattern') colMap.set('removePattern', c);
    else if (h === 'removebrand') colMap.set('removeBrand', c);
    else if (['removesize', 'removetiresize', 'removetyresize'].includes(h)) colMap.set('removeSize', c);
    else if (h === 'removeotd') colMap.set('removeOtd', c);
    else if (['removeworn', 'removewornpct'].includes(h)) colMap.set('removeWornPct', c);
    else if (['tyrereason', 'reason', 'alasan'].includes(h)) colMap.set('tyreReason', c);
    else if (h === 'remarkstyre') colMap.set('remarksTyre', c);
    else if (['posisidamage', 'damageposition', 'damage'].includes(h)) colMap.set('posisiDamage', c);
    else if (h === 'tagvelg') colMap.set('tagVelg', c);
    else if (h === 'velgreason') colMap.set('velgReason', c);
    else if (['removedestination', 'destination', 'tujuan'].includes(h)) colMap.set('removeDestination', c);
    // Grouped ambiguous headers (when 2-row header or duplicated sub-column names)
    else if (h === 'serialnumber' || h === 'sn') {
      if (grp === 'REMOVE' || (grp === '' && colMap.has('installSn'))) colMap.set('removeSn', c);
      else colMap.set('installSn', c);
    } else if (h === 'rtdr') {
      if (grp === 'REMOVE' || (grp === '' && colMap.has('installRtDr'))) colMap.set('removeRtDr', c);
      else colMap.set('installRtDr', c);
    } else if (h === 'rtdl') {
      if (grp === 'REMOVE' || (grp === '' && colMap.has('installRtDl'))) colMap.set('removeRtDl', c);
      else colMap.set('installRtDl', c);
    } else if (h === 'pattern') {
      if (grp === 'REMOVE' || (grp === '' && colMap.has('installPattern'))) colMap.set('removePattern', c);
      else colMap.set('installPattern', c);
    } else if (h === 'brand') {
      if (grp === 'REMOVE' || (grp === '' && colMap.has('installBrand'))) colMap.set('removeBrand', c);
      else colMap.set('installBrand', c);
    } else if (h === 'tiresize' || h === 'tyresize' || h === 'size') {
      if (grp === 'REMOVE' || (grp === '' && colMap.has('installSize'))) colMap.set('removeSize', c);
      else colMap.set('installSize', c);
    } else if (h === 'otd') {
      if (grp === 'REMOVE' || (grp === '' && colMap.has('installOtd'))) colMap.set('removeOtd', c);
      else colMap.set('installOtd', c);
    } else if (h === 'worn' || h === 'wornpct') {
      if (grp === 'REMOVE' || (grp === '' && colMap.has('installWornPct'))) colMap.set('removeWornPct', c);
      else colMap.set('installWornPct', c);
    } else if (h === 'remarks') {
      colMap.set('installRemarks', c);
    }
  }

  const unitByNo = new Map<string, MasterUnit>(
    existingData.units.map((u) => [u.unitNo.trim().toUpperCase(), u]),
  );
  const vesselByNo = new Map(
    existingData.vessels.map((v) => [v.vesselNo.trim().toUpperCase(), v]),
  );
  const existingTyreSet = new Set(existingData.tyres.map((t) => t.sn.trim().toUpperCase()));
  const existingTyreBySn = new Map(existingData.tyres.map((t) => [t.sn.trim().toUpperCase(), t]));

  const rows: ImportedRemoveInstallRow[] = [];
  const errors: RemoveInstallImportError[] = [];
  const warnings: string[] = [];
  let autoCreatedTyresCount = 0;

  const cell = (line: unknown[], key: string): unknown => {
    const idx = colMap.get(key);
    return idx === undefined ? undefined : line[idx];
  };

  for (let r = headerRowIdx + 1; r < matrix.length; r += 1) {
    const line = matrix[r] || [];
    if (!line.some((c) => String(c ?? '').trim() !== '')) continue;
    const rowNumber = r + 1;

    const unitNoRaw = strVal(cell(line, 'unitNo'), 40);
    const compNoRaw = strVal(cell(line, 'unitNoSecondary'), 40) || unitNoRaw;
    const posRaw = strVal(cell(line, 'posCode'), 24);
    const installSnRaw = strVal(cell(line, 'installSn'), 64).toUpperCase().replace(/[^a-zA-Z0-9_.-]/g, '');
    const removeSnRaw = strVal(cell(line, 'removeSn'), 64).toUpperCase().replace(/[^a-zA-Z0-9_.-]/g, '');

    if (!unitNoRaw) {
      errors.push({ sheet: targetSheetName, row: rowNumber, message: 'PM Unit No is required.' });
      continue;
    }
    const pm = unitByNo.get(unitNoRaw.toUpperCase());
    if (!pm) {
      errors.push({
        sheet: targetSheetName,
        row: rowNumber,
        message: `PM Unit "${unitNoRaw}" not found in Unit Population.`,
      });
      continue;
    }

    const compUnit = unitByNo.get(compNoRaw.toUpperCase());
    const compVessel = vesselByNo.get(compNoRaw.toUpperCase());
    const targetCompId = compUnit?.id || compVessel?.id;
    const targetCompNo = compUnit?.unitNo || compVessel?.vesselNo || compNoRaw;

    if (!targetCompId) {
      errors.push({
        sheet: targetSheetName,
        row: rowNumber,
        message: `Component/Vessel "${compNoRaw}" not found in Unit Population.`,
      });
      continue;
    }

    const posOrder = parsePosOrder(posRaw);
    const matchedPosition = existingData.positions.find(
      (p) =>
        p.componentId === targetCompId &&
        (p.posCode.toUpperCase() === posRaw.toUpperCase() || (posOrder !== null && p.posOrder === posOrder)),
    );

    if (!matchedPosition) {
      errors.push({
        sheet: targetSheetName,
        row: rowNumber,
        message: `Position "${posRaw || '(blank)'}" not found on ${targetCompNo}.`,
      });
      continue;
    }

    const doInstall = Boolean(installSnRaw);
    const doRemove = Boolean(removeSnRaw);
    if (!doInstall && !doRemove) {
      errors.push({
        sheet: targetSheetName,
        row: rowNumber,
        message: 'Provide at least an Install SN or a Remove SN.',
      });
      continue;
    }
    if (doInstall && doRemove && installSnRaw === removeSnRaw) {
      errors.push({
        sheet: targetSheetName,
        row: rowNumber,
        message: `Cannot install and remove the exact same SN (${installSnRaw}) in one row.`,
      });
      continue;
    }

    const km = numVal(cell(line, 'km'), pm.currentPmKm);
    const hm = numVal(cell(line, 'hm'), pm.currentHm || 0);
    if (km < 0 || hm < 0) {
      errors.push({ sheet: targetSheetName, row: rowNumber, message: 'KM and HM cannot be negative.' });
      continue;
    }

    const startTime = parseExcelTime(cell(line, 'startTime'), '08:00');
    const finishTime = parseExcelTime(cell(line, 'finishTime'), '09:00');
    const durHours = numVal(cell(line, 'durHours'), calcDurHours(startTime, finishTime));

    let autoCreateInstallTyre = false;
    let installBrand = strVal(cell(line, 'installBrand'), 80);
    let installSize = strVal(cell(line, 'installSize'), 40);
    let installPattern = strVal(cell(line, 'installPattern'), 60);
    let installOtd = numVal(cell(line, 'installOtd'), 24);
    if (doInstall) {
      const existingTyre = existingTyreBySn.get(installSnRaw);
      if (existingTyre) {
        installBrand = installBrand || existingTyre.brand;
        installSize = installSize || existingTyre.size;
        installPattern = installPattern || existingTyre.pattern;
        installOtd = installOtd || existingTyre.otd;
      } else if (!existingTyreSet.has(installSnRaw)) {
        if (!installBrand || !installSize) {
          errors.push({
            sheet: targetSheetName,
            row: rowNumber,
            message: `Install SN "${installSnRaw}" is not in Master Tyres; provide Install Brand and Tire Size to auto-register it.`,
          });
          continue;
        }
        autoCreateInstallTyre = true;
        existingTyreSet.add(installSnRaw);
        autoCreatedTyresCount += 1;
      }
    }

    let autoCreateRemoveTyre = false;
    let removeBrand = strVal(cell(line, 'removeBrand'), 80);
    let removeSize = strVal(cell(line, 'removeSize'), 40);
    let removePattern = strVal(cell(line, 'removePattern'), 60);
    let removeOtd = numVal(cell(line, 'removeOtd'), 0);
    if (doRemove) {
      const existingTyre = existingTyreBySn.get(removeSnRaw);
      if (existingTyre) {
        removeBrand = removeBrand || existingTyre.brand;
        removeSize = removeSize || existingTyre.size;
        removePattern = removePattern || existingTyre.pattern;
        removeOtd = removeOtd || existingTyre.currentTreadDepth || existingTyre.otd;
      } else if (!existingTyreSet.has(removeSnRaw)) {
        if (!removeBrand || !removeSize) {
          errors.push({
            sheet: targetSheetName,
            row: rowNumber,
            message: `Remove SN "${removeSnRaw}" is not in Master Tyres; provide Remove Brand and Tire Size to auto-register it.`,
          });
          continue;
        }
        autoCreateRemoveTyre = true;
        existingTyreSet.add(removeSnRaw);
        autoCreatedTyresCount += 1;
      }
    }

    const existingInstallTyre = existingTyreBySn.get(installSnRaw);
    const defaultSource: InstallSource =
      !existingInstallTyre || existingInstallTyre.status === 'NEW_STOCK' ? 'New Tyre' : 'Spare Tyre';

    rows.push({
      rowNumber,
      txDate: parseExcelDate(cell(line, 'txDate')),
      startTime,
      finishTime,
      durHours,
      jobRemarks: strVal(cell(line, 'jobRemarks'), 240),
      pmId: pm.id,
      unitNo: pm.unitNo,
      unitNoSecondary: targetCompNo,
      position: matchedPosition,
      hm,
      km,

      doInstall,
      installSource: normalizeInstallSource(cell(line, 'installSource'), defaultSource),
      installSn: installSnRaw,
      installRtDr: numVal(cell(line, 'installRtDr'), installOtd),
      installRtDl: numVal(cell(line, 'installRtDl'), installOtd),
      installPattern: installPattern || 'Standard',
      installBrand,
      installSize,
      installOtd,
      installWornPct: Math.min(100, Math.max(0, numVal(cell(line, 'installWornPct'), 0))),
      installTire: strVal(cell(line, 'installTire'), 40) || 'OK',
      installTube: strVal(cell(line, 'installTube'), 40) || 'Tubeless',
      installFlap: strVal(cell(line, 'installFlap'), 40) || 'N/A',
      installWheelRim: strVal(cell(line, 'installWheelRim'), 40) || 'OK',
      installRemarks: strVal(cell(line, 'installRemarks'), 240),
      ifCannibal: strVal(cell(line, 'ifCannibal'), 40) || 'No',
      autoCreateInstallTyre,

      doRemove,
      removeSn: removeSnRaw,
      removeRtDl: numVal(cell(line, 'removeRtDl'), removeOtd),
      removeRtDr: numVal(cell(line, 'removeRtDr'), removeOtd),
      removePattern: removePattern || 'Standard',
      removeBrand,
      removeSize,
      removeOtd,
      removeWornPct: Math.min(100, Math.max(0, numVal(cell(line, 'removeWornPct'), 0))),
      tyreReason: strVal(cell(line, 'tyreReason'), 120) || 'Scheduled Removal',
      remarksTyre: strVal(cell(line, 'remarksTyre'), 240),
      posisiDamage: strVal(cell(line, 'posisiDamage'), 80) || 'Center Tread',
      tagVelg: strVal(cell(line, 'tagVelg'), 40) || 'OK',
      velgReason: strVal(cell(line, 'velgReason'), 120) || 'Normal',
      removeDestination: normalizeRemoveDestination(cell(line, 'removeDestination')),
      autoCreateRemoveTyre,
    });
  }

  if (autoCreatedTyresCount > 0) {
    warnings.push(
      `${autoCreatedTyresCount} serial number(s) not yet in Master Tyres will be auto-registered during import using the row Brand & Size.`,
    );
  }
  if (rows.length === 0 && errors.length === 0) {
    warnings.push('No Remove & Install rows found. Download the Excel template to inspect expected columns.');
  }

  return {
    fileName: file.name,
    sheetName: targetSheetName,
    rows,
    errors,
    warnings,
  };
}

export function downloadRemoveInstallTemplate() {
  const wb = XLSX.utils.book_new();
  const sample = [
    {
      Date: '2026-12-10',
      Start: '08:00',
      Finish: '09:15',
      'DUR (JAM)': 1.25,
      'Job Remarks': 'Scheduled new tyre install',
      'PM Unit No': 'PM-401',
      'Component / Vessel No': 'PM-401',
      POS: 'POS 3',
      HM: 6450,
      KM: 148500,
      'Install Source': 'New Tyre',
      'Install SN': 'BS26-9950',
      'Install RT DR': 24,
      'Install RT DL': 24,
      'Install Pattern': 'M840',
      'Install Brand': 'Bridgestone',
      'Install Tire Size': '12.00R24',
      'Install OTD': 24,
      'Install Worn %': 0,
      'Install Tire': 'OK',
      'Install Tube': 'Tubeless',
      'Install Flap': 'N/A',
      'Install Wheel Rim': 'OK',
      'Install Remarks': 'Torqued 650 Nm',
      'If Cannibal': 'No',
      'Remove SN': '',
      'Remove RT DL': '',
      'Remove RT DR': '',
      'Remove Pattern': '',
      'Remove Brand': '',
      'Remove Tire Size': '',
      'Remove OTD': '',
      'Remove Worn %': '',
      'Tyre Reason': '',
      'Remarks Tyre': '',
      'Posisi Damage': '',
      'Tag Velg': '',
      'Velg Reason': '',
      'Remove Destination': '',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(sample);
  ws['!cols'] = Array(39).fill({ wch: 16 });
  XLSX.utils.book_append_sheet(wb, ws, 'Remove & Install');
  XLSX.writeFile(wb, 'Remove_Install_Import_Template.xlsx');
}

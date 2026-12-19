import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AuditLog,
  AuthorizedEmail,
  ChangeVessel,
  ComponentType,
  InstallSource,
  MasterBrand,
  MasterPosition,
  MasterSet,
  MasterTyre,
  MasterTyreSize,
  MasterUnit,
  MasterVessel,
  PmMeterLog,
  RemoveDestination,
  TmsDataState,
  TyreConsumption,
  TyreInspection,
  TyreLifetimeSegment,
  TyreReceiving,
  TyreRepair,
  TyreScrap,
  TyreStatus,
  TyreStockMovement,
  TyreTransaction,
  UserAccount,
  UserRole,
} from '../types/tms';
import { BOOTSTRAP_ADMIN_EMAIL, emailToDocId, normalizeEmail } from '../utils/rbac';
import type { UnitPopulationImportPreview } from '../utils/unitPopulationImport';
import type { MasterDataImportPreview } from '../utils/masterDataImport';
import type { RemoveInstallImportPreview } from '../utils/removeInstallImport';
import type { UnitKmImportPreview } from '../utils/unitKmImport';

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`.toUpperCase();
}

function nowIso(): string {
  return new Date().toISOString();
}

function todayYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

function cleanObj<T extends object>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined && v !== null) {
      out[k] = v;
    }
  }
  return out as T;
}

export class UnauthorizedEmailError extends Error {
  public readonly email: string;
  public readonly code = 'UNAUTHORIZED_EMAIL';

  constructor(email: string) {
    super(
      `Email "${email}" belum didaftarkan oleh Super Admin. Hubungi Super Admin untuk menambahkan akun Anda.`,
    );
    this.name = 'UnauthorizedEmailError';
    this.email = email;
  }
}

export async function syncUserAccount(
  uid: string,
  email: string,
  displayName: string,
): Promise<UserAccount> {
  const normalized = normalizeEmail(email);
  const path = `users/${uid}`;
  const now = nowIso();
  const isAdminEmail = normalized === normalizeEmail(BOOTSTRAP_ADMIN_EMAIL);

  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) {
      const existing = snap.data() as UserAccount;
      if (isAdminEmail && (existing.role !== 'Super Admin' || existing.status !== 'Active')) {
        const updated: UserAccount = {
          ...existing,
          role: 'Super Admin',
          status: 'Active',
          updatedAt: now,
        };
        await updateDoc(doc(db, 'users', uid), {
          role: 'Super Admin',
          status: 'Active',
          updatedAt: now,
        });
        return updated;
      }
      return existing;
    }

    if (isAdminEmail) {
      const adminUser: UserAccount = {
        uid,
        email: normalized,
        displayName: displayName || normalized.split('@')[0] || 'Super Admin',
        role: 'Super Admin',
        status: 'Active',
        department: 'Fleet Engineering',
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(doc(db, 'users', uid), cleanObj(adminUser));
      return adminUser;
    }

    // Non-admin first-time sign-in MUST be pre-registered in authorized_emails by Super Admin
    const inviteId = emailToDocId(normalized);
    const inviteSnap = await getDoc(doc(db, 'authorized_emails', inviteId));
    if (!inviteSnap.exists()) {
      throw new UnauthorizedEmailError(normalized);
    }

    const invite = inviteSnap.data() as AuthorizedEmail;
    if (normalizeEmail(invite.email) !== normalized) {
      throw new UnauthorizedEmailError(normalized);
    }

    if (invite.status !== 'Active') {
      return {
        uid,
        email: normalized,
        displayName: invite.displayName || displayName || normalized.split('@')[0] || 'User',
        role: invite.role,
        status: 'Inactive',
        department: invite.department || '',
        createdAt: invite.createdAt || now,
        updatedAt: invite.updatedAt || now,
      };
    }

    const newUser: UserAccount = {
      uid,
      email: normalized,
      displayName: (invite.displayName || displayName || normalized.split('@')[0] || 'Fleet User').slice(0, 120),
      role: invite.role,
      status: 'Active',
      department: (invite.department || 'Tyre Operations').slice(0, 80),
      createdAt: now,
      updatedAt: now,
    };
    await setDoc(doc(db, 'users', uid), cleanObj(newUser));
    return newUser;
  } catch (error) {
    if (error instanceof UnauthorizedEmailError) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function fetchCollection<T>(colName: string, orderField?: string, maxRows = 250): Promise<T[]> {
  try {
    const colRef = collection(db, colName);
    const q = orderField
      ? query(colRef, orderBy(orderField, 'desc'), limit(maxRows))
      : query(colRef, limit(maxRows));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as T);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colName);
  }
}

export async function loadAllTmsData(isSuperAdmin: boolean): Promise<TmsDataState> {
  const [
    brands,
    sizes,
    units,
    vessels,
    sets,
    positions,
    tyres,
    receivings,
    transactions,
    segments,
    changeVessels,
    meterLogs,
    consumptions,
    stockMovements,
    repairs,
    scraps,
    inspections,
    auditLogs,
    users,
    authorizedEmails,
  ] = await Promise.all([
    fetchCollection<MasterBrand>('master_brands'),
    fetchCollection<MasterTyreSize>('master_tyre_sizes'),
    fetchCollection<MasterUnit>('master_units', undefined, 500),
    fetchCollection<MasterVessel>('master_vessels', undefined, 1000),
    fetchCollection<MasterSet>('master_sets', undefined, 500),
    fetchCollection<MasterPosition>('master_positions', undefined, 2500),
    fetchCollection<MasterTyre>('master_tyres', undefined, 1000),
    fetchCollection<TyreReceiving>('tyre_receivings', 'createdAt'),
    fetchCollection<TyreTransaction>('tyre_transactions', 'createdAt'),
    fetchCollection<TyreLifetimeSegment>('tyre_lifetime_segments', 'createdAt', 1000),
    fetchCollection<ChangeVessel>('change_vessels', 'createdAt'),
    fetchCollection<PmMeterLog>('pm_meter_logs', 'createdAt'),
    fetchCollection<TyreConsumption>('tyre_consumptions', 'createdAt'),
    fetchCollection<TyreStockMovement>('tyre_stock_movements', 'createdAt'),
    fetchCollection<TyreRepair>('tyre_repairs', 'createdAt'),
    fetchCollection<TyreScrap>('tyre_scraps', 'createdAt'),
    fetchCollection<TyreInspection>('tyre_inspections', 'createdAt'),
    fetchCollection<AuditLog>('audit_logs', 'createdAt'),
    isSuperAdmin ? fetchCollection<UserAccount>('users') : Promise.resolve([] as UserAccount[]),
    isSuperAdmin
      ? fetchCollection<AuthorizedEmail>('authorized_emails')
      : Promise.resolve([] as AuthorizedEmail[]),
  ]);

  return {
    users,
    authorizedEmails,
    brands,
    sizes,
    units,
    vessels,
    sets,
    positions,
    tyres,
    receivings,
    transactions,
    segments,
    changeVessels,
    meterLogs,
    consumptions,
    stockMovements,
    repairs,
    scraps,
    inspections,
    auditLogs,
  };
}

function buildPositionsForComponent(
  componentId: string,
  componentNo: string,
  componentType: ComponentType,
  positionsCount: number,
  existingPositions?: MasterPosition[],
): MasterPosition[] {
  const existingMap = new Map((existingPositions || []).map((p) => [p.posOrder, p]));
  const result: MasterPosition[] = [];
  for (let i = 1; i <= positionsCount; i += 1) {
    const prev = existingMap.get(i);
    const axleNo = Math.ceil(i / 4);
    const side: 'LH' | 'RH' = i % 2 === 1 ? 'LH' : 'RH';
    const wheelPosition: 'Single' | 'Outer' | 'Inner' =
      componentType === 'PM' && i <= 2
        ? 'Single'
        : i % 4 === 1 || i % 4 === 2
          ? 'Outer'
          : 'Inner';
    result.push({
      id: prev?.id || `${componentId}-POS${i}`,
      componentId,
      componentNo,
      componentType,
      posCode: `POS ${i}`,
      posOrder: i,
      axleNo,
      side,
      wheelPosition,
      activeTyreSn: prev?.activeTyreSn || '',
      isActive: true,
      updatedAt: nowIso(),
    });
  }
  return result;
}

export async function saveMasterBrand(
  brand: Omit<MasterBrand, 'id' | 'createdAt' | 'updatedAt'> & { id?: string },
  actor: UserAccount,
) {
  const id = brand.id || makeId('BRD');
  const now = nowIso();
  const payload: MasterBrand = {
    id,
    name: brand.name.trim(),
    code: brand.code.trim().toUpperCase(),
    country: brand.country?.trim() || '',
    isActive: brand.isActive,
    createdAt: now,
    updatedAt: now,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'master_brands', id), cleanObj(payload));
    const auditId = makeId('AUD');
    batch.set(doc(db, 'audit_logs', auditId), {
      id: auditId,
      module: 'Master Data',
      action: brand.id ? 'UPDATE_BRAND' : 'CREATE_BRAND',
      entityId: id,
      summary: `${brand.id ? 'Updated' : 'Added'} brand ${payload.name} (${payload.code})`,
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      createdAt: now,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `master_brands/${id}`);
  }
}

export async function saveMasterTyreSize(
  size: Omit<MasterTyreSize, 'id' | 'createdAt' | 'updatedAt'> & { id?: string },
  actor: UserAccount,
) {
  const id = size.id || makeId('SZ');
  const now = nowIso();
  const payload: MasterTyreSize = {
    id,
    sizeCode: size.sizeCode.trim(),
    rimSize: size.rimSize?.trim() || '',
    nominalOtd: Number(size.nominalOtd),
    patternDefault: size.patternDefault?.trim() || '',
    plyRating: size.plyRating?.trim() || '',
    isActive: size.isActive,
    createdAt: now,
    updatedAt: now,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'master_tyre_sizes', id), cleanObj(payload));
    const auditId = makeId('AUD');
    batch.set(doc(db, 'audit_logs', auditId), {
      id: auditId,
      module: 'Master Data',
      action: size.id ? 'UPDATE_SIZE' : 'CREATE_SIZE',
      entityId: id,
      summary: `${size.id ? 'Updated' : 'Added'} tyre size ${payload.sizeCode} (OTD ${payload.nominalOtd}mm)`,
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      createdAt: now,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `master_tyre_sizes/${id}`);
  }
}

export async function deleteMasterBrand(brand: MasterBrand, actor: UserAccount) {
  const now = nowIso();
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'master_brands', brand.id));
    const auditId = makeId('AUD');
    batch.set(doc(db, 'audit_logs', auditId), {
      id: auditId,
      module: 'Master Data',
      action: 'DELETE_BRAND',
      entityId: brand.id,
      summary: `Deleted brand ${brand.name} (${brand.code})`.slice(0, 300),
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      createdAt: now,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `master_brands/${brand.id}`);
  }
}

export async function deleteMasterTyreSize(size: MasterTyreSize, actor: UserAccount) {
  const now = nowIso();
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'master_tyre_sizes', size.id));
    const auditId = makeId('AUD');
    batch.set(doc(db, 'audit_logs', auditId), {
      id: auditId,
      module: 'Master Data',
      action: 'DELETE_SIZE',
      entityId: size.id,
      summary: `Deleted tyre size ${size.sizeCode}`.slice(0, 300),
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      createdAt: now,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `master_tyre_sizes/${size.id}`);
  }
}

export async function saveMasterTyreRecord(
  input: {
    sn: string;
    brand: string;
    size: string;
    pattern: string;
    otd: number;
    currentTreadDepth: number;
    status: TyreStatus;
    sourceType?: string;
    condition?: string;
    accumulatedLifetimeKm: number;
    unitCost?: number;
    receivedDate?: string;
    notes?: string;
  },
  existingTyre: MasterTyre | undefined,
  actor: UserAccount,
) {
  const sn = input.sn.trim().toUpperCase().replace(/[^a-zA-Z0-9_.-]/g, '').slice(0, 64);
  if (!sn) {
    throw new Error('Serial Number (SN) is required.');
  }
  const now = nowIso();
  const otd = Math.max(0, Number(input.otd));
  const curOtd = Math.max(0, Number(input.currentTreadDepth));
  const wornPct = otd > 0 ? Math.min(100, Math.max(0, Math.round(((otd - curOtd) / otd) * 100))) : 0;

  const tyreDoc: MasterTyre = {
    ...(existingTyre || {}),
    sn,
    brand: input.brand.trim().slice(0, 80),
    size: input.size.trim().slice(0, 40),
    pattern: (input.pattern.trim() || 'Standard').slice(0, 60),
    otd,
    currentTreadDepth: curOtd,
    wornPct,
    rtDr: curOtd,
    rtDl: curOtd,
    pressurePsi: existingTyre?.pressurePsi ?? 115,
    status: existingTyre?.status === 'RUNNING' ? 'RUNNING' : input.status,
    sourceType: (input.sourceType?.trim() || existingTyre?.sourceType || 'New Tyre').slice(0, 32),
    condition: (input.condition?.trim() || existingTyre?.condition || 'Good').slice(0, 40),
    accumulatedLifetimeKm: Math.max(0, Number(input.accumulatedLifetimeKm || 0)),
    unitCost: Math.max(0, Number(input.unitCost ?? existingTyre?.unitCost ?? 0)),
    receivedDate: (input.receivedDate?.trim() || existingTyre?.receivedDate || todayYmd()).slice(0, 20),
    notes: (input.notes?.trim() || '').slice(0, 240),
    createdAt: existingTyre?.createdAt || now,
    updatedAt: now,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'master_tyres', sn), cleanObj(tyreDoc));
    const auditId = makeId('AUD');
    batch.set(doc(db, 'audit_logs', auditId), {
      id: auditId,
      module: 'Master Data',
      action: existingTyre ? 'UPDATE_TYRE' : 'CREATE_TYRE',
      entityId: sn,
      summary: `${existingTyre ? 'Updated' : 'Registered'} tyre ${sn} (${tyreDoc.brand} ${tyreDoc.size})`.slice(0, 300),
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      createdAt: now,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `master_tyres/${sn}`);
  }
}

export async function deleteMasterTyreRecord(tyre: MasterTyre, actor: UserAccount) {
  if (tyre.status === 'RUNNING') {
    throw new Error(
      `Tyre ${tyre.sn} is currently RUNNING on ${tyre.currentComponentNo || tyre.currentUnitNo} (${tyre.currentPosCode}). Remove it from the unit first before deleting.`,
    );
  }
  const now = nowIso();
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'master_tyres', tyre.sn));
    const auditId = makeId('AUD');
    batch.set(doc(db, 'audit_logs', auditId), {
      id: auditId,
      module: 'Master Data',
      action: 'DELETE_TYRE',
      entityId: tyre.sn,
      summary: `Deleted tyre SN ${tyre.sn} (${tyre.brand} ${tyre.size})`.slice(0, 300),
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      createdAt: now,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `master_tyres/${tyre.sn}`);
  }
}

export async function importMasterDataBatch(
  preview: MasterDataImportPreview,
  existingData: TmsDataState,
  actor: UserAccount,
): Promise<{ brandsSaved: number; sizesSaved: number; tyresSaved: number }> {
  const now = nowIso();
  const existingBrandMap = new Map(existingData.brands.map((b) => [b.id, b]));
  const existingSizeMap = new Map(existingData.sizes.map((s) => [s.id, s]));
  const existingTyreMap = new Map(existingData.tyres.map((t) => [t.sn, t]));

  const ops: Array<{ col: string; id: string; data: object }> = [];

  for (const b of preview.brands) {
    const prev = existingBrandMap.get(b.id);
    const payload: MasterBrand = {
      id: b.id,
      name: b.name.slice(0, 80),
      code: b.code.slice(0, 24),
      country: b.country.slice(0, 60),
      isActive: b.isActive,
      createdAt: prev?.createdAt || now,
      updatedAt: now,
    };
    ops.push({ col: 'master_brands', id: payload.id, data: cleanObj(payload) });
  }

  for (const s of preview.sizes) {
    const prev = existingSizeMap.get(s.id);
    const payload: MasterTyreSize = {
      id: s.id,
      sizeCode: s.sizeCode.slice(0, 40),
      rimSize: s.rimSize.slice(0, 32),
      nominalOtd: Math.max(0, Number(s.nominalOtd)),
      patternDefault: s.patternDefault.slice(0, 60),
      plyRating: s.plyRating.slice(0, 24),
      isActive: s.isActive,
      createdAt: prev?.createdAt || now,
      updatedAt: now,
    };
    ops.push({ col: 'master_tyre_sizes', id: payload.id, data: cleanObj(payload) });
  }

  for (const t of preview.tyres) {
    const prev = existingTyreMap.get(t.sn);
    const wornPct =
      t.otd > 0 ? Math.min(100, Math.max(0, Math.round(((t.otd - t.currentTreadDepth) / t.otd) * 100))) : 0;
    const payload: MasterTyre = {
      ...(prev || {}),
      sn: t.sn,
      brand: t.brand.slice(0, 80),
      size: t.size.slice(0, 40),
      pattern: t.pattern.slice(0, 60),
      otd: Math.max(0, Number(t.otd)),
      currentTreadDepth: Math.max(0, Number(t.currentTreadDepth)),
      wornPct,
      rtDr: prev?.rtDr ?? Math.max(0, Number(t.currentTreadDepth)),
      rtDl: prev?.rtDl ?? Math.max(0, Number(t.currentTreadDepth)),
      pressurePsi: prev?.pressurePsi ?? 115,
      status: prev?.status === 'RUNNING' ? 'RUNNING' : t.status,
      sourceType: t.sourceType.slice(0, 32),
      condition: t.condition.slice(0, 40),
      accumulatedLifetimeKm: prev?.accumulatedLifetimeKm ?? Math.max(0, Number(t.accumulatedLifetimeKm)),
      unitCost: Math.max(0, Number(t.unitCost)),
      receivedDate: (t.receivedDate || prev?.receivedDate || todayYmd()).slice(0, 20),
      notes: t.notes.slice(0, 240),
      createdAt: prev?.createdAt || now,
      updatedAt: now,
    };
    ops.push({ col: 'master_tyres', id: payload.sn, data: cleanObj(payload) });
  }

  const auditId = makeId('AUD');
  ops.push({
    col: 'audit_logs',
    id: auditId,
    data: {
      id: auditId,
      module: 'Master Data',
      action: 'IMPORT_MASTER_DATA',
      entityId: auditId,
      summary: `Excel import (${preview.fileName.slice(0, 35)}): ${preview.brands.length} Brands, ${preview.sizes.length} Sizes, ${preview.tyres.length} Tyres`.slice(0, 300),
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      createdAt: now,
    },
  });

  const CHUNK_SIZE = 400;
  try {
    for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
      const slice = ops.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const op of slice) {
        batch.set(doc(db, op.col, op.id), op.data);
      }
      await batch.commit();
    }
    return {
      brandsSaved: preview.brands.length,
      sizesSaved: preview.sizes.length,
      tyresSaved: preview.tyres.length,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'master_data_excel_import');
  }
}

export async function saveMasterUnitWithPositions(
  unitInput: {
    id?: string;
    unitNo: string;
    model?: string;
    currentPmKm: number;
    currentHm?: number;
    positionsCount: number;
    axleConfig?: string;
    status: 'Active' | 'Inactive' | 'Maintenance';
    notes?: string;
  },
  existingPositions: MasterPosition[],
  actor: UserAccount,
) {
  const id = unitInput.id || `PM-${unitInput.unitNo.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const now = nowIso();
  const unitDoc: MasterUnit = {
    id,
    unitNo: unitInput.unitNo.trim(),
    model: unitInput.model?.trim() || '',
    currentPmKm: Number(unitInput.currentPmKm),
    currentHm: Number(unitInput.currentHm || 0),
    positionsCount: Number(unitInput.positionsCount),
    axleConfig: unitInput.axleConfig?.trim() || '',
    status: unitInput.status,
    notes: unitInput.notes?.trim() || '',
    createdAt: now,
    updatedAt: now,
  };

  const positions = buildPositionsForComponent(
    id,
    unitDoc.unitNo,
    'PM',
    unitDoc.positionsCount,
    existingPositions.filter((p) => p.componentId === id),
  );

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'master_units', id), cleanObj(unitDoc));
    for (const pos of positions) {
      batch.set(doc(db, 'master_positions', pos.id), cleanObj(pos));
    }
    const auditId = makeId('AUD');
    batch.set(doc(db, 'audit_logs', auditId), {
      id: auditId,
      module: 'Unit Population',
      action: unitInput.id ? 'UPDATE_PM' : 'CREATE_PM',
      entityId: id,
      summary: `${unitInput.id ? 'Updated' : 'Registered'} Prime Mover ${unitDoc.unitNo} (${unitDoc.positionsCount} positions, ${unitDoc.currentPmKm.toLocaleString()} KM)`,
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      createdAt: now,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `master_units/${id}`);
  }
}

export async function saveMasterVesselWithPositions(
  vesselInput: {
    id?: string;
    vesselNo: string;
    componentType: 'V1' | 'DL' | 'V2';
    model?: string;
    positionsCount: number;
    axleConfig?: string;
    status: 'Active' | 'Inactive' | 'Maintenance';
    notes?: string;
  },
  existingPositions: MasterPosition[],
  actor: UserAccount,
) {
  const id =
    vesselInput.id ||
    `${vesselInput.componentType}-${vesselInput.vesselNo.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const now = nowIso();
  const vesselDoc: MasterVessel = {
    id,
    vesselNo: vesselInput.vesselNo.trim(),
    componentType: vesselInput.componentType,
    model: vesselInput.model?.trim() || '',
    positionsCount: Number(vesselInput.positionsCount),
    axleConfig: vesselInput.axleConfig?.trim() || '',
    status: vesselInput.status,
    notes: vesselInput.notes?.trim() || '',
    createdAt: now,
    updatedAt: now,
  };

  const positions = buildPositionsForComponent(
    id,
    vesselDoc.vesselNo,
    vesselDoc.componentType,
    vesselDoc.positionsCount,
    existingPositions.filter((p) => p.componentId === id),
  );

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'master_vessels', id), cleanObj(vesselDoc));
    for (const pos of positions) {
      batch.set(doc(db, 'master_positions', pos.id), cleanObj(pos));
    }
    const auditId = makeId('AUD');
    batch.set(doc(db, 'audit_logs', auditId), {
      id: auditId,
      module: 'Unit Population',
      action: vesselInput.id ? 'UPDATE_VESSEL' : 'CREATE_VESSEL',
      entityId: id,
      summary: `${vesselInput.id ? 'Updated' : 'Registered'} ${vesselDoc.componentType} ${vesselDoc.vesselNo} (${vesselDoc.positionsCount} positions)`,
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      createdAt: now,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `master_vessels/${id}`);
  }
}

export async function saveMasterSet(
  setInput: {
    id?: string;
    setCode: string;
    pm: MasterUnit;
    v1?: MasterVessel;
    dl?: MasterVessel;
    v2?: MasterVessel;
    status: 'Active' | 'Inactive';
    effectiveDate?: string;
  },
  actor: UserAccount,
) {
  const id = setInput.id || makeId('SET');
  const now = nowIso();
  const totalPositions =
    setInput.pm.positionsCount +
    (setInput.v1?.positionsCount || 0) +
    (setInput.dl?.positionsCount || 0) +
    (setInput.v2?.positionsCount || 0);

  const payload: MasterSet = {
    id,
    setCode: setInput.setCode.trim(),
    pmId: setInput.pm.id,
    pmNo: setInput.pm.unitNo,
    v1Id: setInput.v1?.id || '',
    v1No: setInput.v1?.vesselNo || '',
    dlId: setInput.dl?.id || '',
    dlNo: setInput.dl?.vesselNo || '',
    v2Id: setInput.v2?.id || '',
    v2No: setInput.v2?.vesselNo || '',
    totalPositions,
    status: setInput.status,
    effectiveDate: setInput.effectiveDate || todayYmd(),
    createdAt: now,
    updatedAt: now,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'master_sets', id), cleanObj(payload));
    const auditId = makeId('AUD');
    batch.set(doc(db, 'audit_logs', auditId), {
      id: auditId,
      module: 'Unit Population',
      action: 'SAVE_SET',
      entityId: id,
      summary: `Configured Set ${payload.setCode}: ${payload.pmNo} + ${payload.v1No || '-'} + ${payload.dlNo || '-'} + ${payload.v2No || '-'} (${totalPositions} pos)`,
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      createdAt: now,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `master_sets/${id}`);
  }
}

export async function importUnitPopulationBatch(
  preview: UnitPopulationImportPreview,
  existingData: TmsDataState,
  actor: UserAccount,
): Promise<{ unitsSaved: number; vesselsSaved: number; setsSaved: number; positionsSaved: number }> {
  const now = nowIso();
  const existingUnitMap = new Map(existingData.units.map((u) => [u.id, u]));
  const existingVesselMap = new Map(existingData.vessels.map((v) => [v.id, v]));
  const existingSetMap = new Map(existingData.sets.map((s) => [s.id, s]));

  const ops: Array<{ col: string; id: string; data: object }> = [];
  let positionsSaved = 0;

  for (const u of preview.units) {
    const prev = existingUnitMap.get(u.id);
    const unitDoc: MasterUnit = {
      id: u.id,
      unitNo: u.unitNo.slice(0, 40),
      model: u.model.slice(0, 80),
      currentPmKm: Math.max(0, Number(u.currentPmKm || 0)),
      currentHm: Math.max(0, Number(u.currentHm || 0)),
      positionsCount: Math.max(1, Math.min(24, Number(u.positionsCount || 10))),
      axleConfig: u.axleConfig.slice(0, 80),
      status: u.status,
      notes: u.notes.slice(0, 240),
      createdAt: prev?.createdAt || now,
      updatedAt: now,
    };
    ops.push({ col: 'master_units', id: unitDoc.id, data: cleanObj(unitDoc) });

    const positions = buildPositionsForComponent(
      unitDoc.id,
      unitDoc.unitNo,
      'PM',
      unitDoc.positionsCount,
      existingData.positions.filter((p) => p.componentId === unitDoc.id),
    );
    for (const pos of positions) {
      ops.push({ col: 'master_positions', id: pos.id, data: cleanObj(pos) });
      positionsSaved += 1;
    }
  }

  for (const v of preview.vessels) {
    const prev = existingVesselMap.get(v.id);
    const vesselDoc: MasterVessel = {
      id: v.id,
      vesselNo: v.vesselNo.slice(0, 40),
      componentType: v.componentType,
      model: v.model.slice(0, 80),
      positionsCount: Math.max(1, Math.min(24, Number(v.positionsCount || 12))),
      axleConfig: v.axleConfig.slice(0, 80),
      status: v.status,
      notes: v.notes.slice(0, 240),
      createdAt: prev?.createdAt || now,
      updatedAt: now,
    };
    ops.push({ col: 'master_vessels', id: vesselDoc.id, data: cleanObj(vesselDoc) });

    const positions = buildPositionsForComponent(
      vesselDoc.id,
      vesselDoc.vesselNo,
      vesselDoc.componentType,
      vesselDoc.positionsCount,
      existingData.positions.filter((p) => p.componentId === vesselDoc.id),
    );
    for (const pos of positions) {
      ops.push({ col: 'master_positions', id: pos.id, data: cleanObj(pos) });
      positionsSaved += 1;
    }
  }

  for (const s of preview.sets) {
    const prev = existingSetMap.get(s.id);
    const setDoc: MasterSet = {
      id: s.id,
      setCode: s.setCode.slice(0, 40),
      pmId: s.pmId.slice(0, 64),
      pmNo: s.pmNo.slice(0, 40),
      v1Id: s.v1Id.slice(0, 64),
      v1No: s.v1No.slice(0, 40),
      dlId: s.dlId.slice(0, 64),
      dlNo: s.dlNo.slice(0, 40),
      v2Id: s.v2Id.slice(0, 64),
      v2No: s.v2No.slice(0, 40),
      totalPositions: Math.max(1, Number(s.totalPositions)),
      status: s.status,
      effectiveDate: (s.effectiveDate || todayYmd()).slice(0, 20),
      createdAt: prev?.createdAt || now,
      updatedAt: now,
    };
    ops.push({ col: 'master_sets', id: setDoc.id, data: cleanObj(setDoc) });
  }

  const auditId = makeId('AUD');
  const summary = `Excel import (${preview.fileName.slice(0, 40)}): ${preview.units.length} PM, ${preview.vessels.length} V1/DL/V2, ${preview.sets.length} Sets, ${positionsSaved} positions`.slice(0, 300);
  ops.push({
    col: 'audit_logs',
    id: auditId,
    data: {
      id: auditId,
      module: 'Unit Population',
      action: 'IMPORT_UNIT_POPULATION',
      entityId: auditId,
      summary,
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      createdAt: now,
    },
  });

  const CHUNK_SIZE = 400;
  try {
    for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
      const slice = ops.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const op of slice) {
        batch.set(doc(db, op.col, op.id), op.data);
      }
      await batch.commit();
    }
    return {
      unitsSaved: preview.units.length,
      vesselsSaved: preview.vessels.length,
      setsSaved: preview.sets.length,
      positionsSaved,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'unit_population_excel_import');
  }
}

export async function executeChangeVessel(
  params: {
    pm: MasterUnit;
    activeSet?: MasterSet;
    newV1?: MasterVessel;
    newDl?: MasterVessel;
    newV2?: MasterVessel;
    changeDate: string;
    pmKm: number;
    reason: string;
    pic: string;
    notes?: string;
  },
  actor: UserAccount,
) {
  if (params.pmKm < 0) {
    throw new Error('Prime Mover KM cannot be negative.');
  }

  const now = nowIso();
  const changeId = makeId('CHV');
  const setId = params.activeSet?.id || makeId('SET');
  const meterLogId = makeId('MTR');
  const auditId = makeId('AUD');

  const totalPositions =
    params.pm.positionsCount +
    (params.newV1?.positionsCount || 0) +
    (params.newDl?.positionsCount || 0) +
    (params.newV2?.positionsCount || 0);

  const changeRecord: ChangeVessel = {
    id: changeId,
    changeDate: params.changeDate,
    pmId: params.pm.id,
    pmNo: params.pm.unitNo,
    pmKm: Number(params.pmKm),
    oldV1No: params.activeSet?.v1No || '-',
    newV1No: params.newV1?.vesselNo || '-',
    oldDlNo: params.activeSet?.dlNo || '-',
    newDlNo: params.newDl?.vesselNo || '-',
    oldV2No: params.activeSet?.v2No || '-',
    newV2No: params.newV2?.vesselNo || '-',
    reason: params.reason.trim(),
    pic: params.pic.trim(),
    setId,
    notes: params.notes?.trim() || '',
    createdByUid: actor.uid,
    createdByName: actor.displayName,
    createdAt: now,
  };

  const nextSet: MasterSet = {
    id: setId,
    setCode: params.activeSet?.setCode || `SET-${params.pm.unitNo}`,
    pmId: params.pm.id,
    pmNo: params.pm.unitNo,
    v1Id: params.newV1?.id || '',
    v1No: params.newV1?.vesselNo || '',
    dlId: params.newDl?.id || '',
    dlNo: params.newDl?.vesselNo || '',
    v2Id: params.newV2?.id || '',
    v2No: params.newV2?.vesselNo || '',
    totalPositions,
    status: 'Active',
    effectiveDate: params.changeDate,
    createdAt: params.activeSet?.createdAt || now,
    updatedAt: now,
  };

  try {
    const batch = writeBatch(db);
    // 1. Log Change Vessel history
    batch.set(doc(db, 'change_vessels', changeId), cleanObj(changeRecord));
    // 2. Update active MasterSet (CRITICAL: physical tyre SN records on V1/DL/V2/PM are preserved untouched)
    batch.set(doc(db, 'master_sets', setId), cleanObj(nextSet));
    // 3. Update PM KM if higher or explicit baseline
    batch.update(doc(db, 'master_units', params.pm.id), {
      currentPmKm: Number(params.pmKm),
      updatedAt: now,
    });
    // 4. Log PM meter reading
    batch.set(doc(db, 'pm_meter_logs', meterLogId), {
      id: meterLogId,
      pmId: params.pm.id,
      pmNo: params.pm.unitNo,
      logDate: params.changeDate,
      km: Number(params.pmKm),
      hm: params.pm.currentHm || 0,
      source: 'Change Vessel',
      notes: `Vessel swap: ${params.reason.trim()}`,
      createdByUid: actor.uid,
      createdAt: now,
    });
    // 5. Audit log
    batch.set(doc(db, 'audit_logs', auditId), {
      id: auditId,
      module: 'Change Vessel',
      action: 'CHANGE_VESSEL',
      entityId: changeId,
      summary: `PM ${params.pm.unitNo} vessel change at ${Number(params.pmKm).toLocaleString()} KM: V1(${changeRecord.oldV1No}->${changeRecord.newV1No}), DL(${changeRecord.oldDlNo}->${changeRecord.newDlNo}), V2(${changeRecord.oldV2No}->${changeRecord.newV2No})`,
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      createdAt: now,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `change_vessels/${changeId}`);
  }
}

export async function executeNewTyreReceiving(
  input: {
    receiveNo: string;
    receiveDate: string;
    supplier: string;
    poNumber: string;
    brand: string;
    size: string;
    pattern: string;
    otd: number;
    unitCost: number;
    serialNumbers: string[];
    remarks?: string;
  },
  existingTyres: MasterTyre[],
  actor: UserAccount,
) {
  const cleanSns = input.serialNumbers
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  if (cleanSns.length === 0) {
    throw new Error('Enter at least one Tyre Serial Number to receive.');
  }

  const existingSet = new Set(existingTyres.map((t) => t.sn.toUpperCase()));
  const dup = cleanSns.find((s) => existingSet.has(s));
  if (dup) {
    throw new Error(`Serial Number ${dup} already exists in master tyre registry.`);
  }
  if (new Set(cleanSns).size !== cleanSns.length) {
    throw new Error('Duplicate Serial Numbers found in receiving list.');
  }

  const now = nowIso();
  const receiveId = makeId('RCV');
  const auditId = makeId('AUD');

  const receivingDoc: TyreReceiving = {
    id: receiveId,
    receiveNo: input.receiveNo.trim() || receiveId,
    receiveDate: input.receiveDate,
    supplier: input.supplier.trim(),
    poNumber: input.poNumber.trim(),
    brand: input.brand,
    size: input.size,
    pattern: input.pattern.trim(),
    otd: Number(input.otd),
    unitCost: Number(input.unitCost),
    qtyReceived: cleanSns.length,
    serialNumbers: cleanSns,
    remarks: input.remarks?.trim() || '',
    createdByUid: actor.uid,
    createdByName: actor.displayName,
    createdAt: now,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'tyre_receivings', receiveId), cleanObj(receivingDoc));

    for (const sn of cleanSns) {
      const tyreDoc: MasterTyre = {
        sn,
        brand: input.brand,
        size: input.size,
        pattern: input.pattern.trim(),
        otd: Number(input.otd),
        currentTreadDepth: Number(input.otd),
        wornPct: 0,
        rtDr: Number(input.otd),
        rtDl: Number(input.otd),
        pressurePsi: 115,
        status: 'NEW_STOCK',
        sourceType: 'New Tyre',
        condition: 'New',
        accumulatedLifetimeKm: 0,
        unitCost: Number(input.unitCost),
        receivedDate: input.receiveDate,
        createdAt: now,
        updatedAt: now,
      };
      batch.set(doc(db, 'master_tyres', sn), cleanObj(tyreDoc));

      const movId = makeId('MOV');
      batch.set(doc(db, 'tyre_stock_movements', movId), {
        id: movId,
        sn,
        brand: input.brand,
        size: input.size,
        movementDate: input.receiveDate,
        movementType: 'NEW_RECEIVING',
        fromStatus: 'SUPPLIER',
        toStatus: 'NEW_STOCK',
        referenceNo: receivingDoc.receiveNo,
        remarks: `PO ${input.poNumber || '-'} · ${input.supplier || 'Supplier'}`,
        createdByUid: actor.uid,
        createdAt: now,
      });
    }

    batch.set(doc(db, 'audit_logs', auditId), {
      id: auditId,
      module: 'Tyre Consumable',
      action: 'RECEIVE_NEW_TYRES',
      entityId: receiveId,
      summary: `Received ${cleanSns.length} new ${input.brand} ${input.size} tyres (${receivingDoc.receiveNo})`,
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      createdAt: now,
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tyre_receivings/${receiveId}`);
  }
}

export interface RemoveAndInstallInput {
  txDate: string;
  startTime: string;
  finishTime: string;
  durHours: number;
  jobRemarks: string;
  unitNo: string;
  unitNoSecondary: string;
  pmId: string;
  position: MasterPosition;
  hm: number;
  km: number;

  // Install group
  doInstall: boolean;
  installSource?: InstallSource;
  installSn?: string;
  installRtDr?: number;
  installRtDl?: number;
  installPattern?: string;
  installBrand?: string;
  installSize?: string;
  installOtd?: number;
  installWornPct?: number;
  installTire?: string;
  installTube?: string;
  installFlap?: string;
  installWheelRim?: string;
  installRemarks?: string;
  ifCannibal?: string;

  // Remove group
  doRemove: boolean;
  removeSn?: string;
  removeRtDl?: number;
  removeRtDr?: number;
  removePattern?: string;
  removeBrand?: string;
  removeSize?: string;
  removeOtd?: number;
  removeWornPct?: number;
  tyreReason?: string;
  remarksTyre?: string;
  posisiDamage?: string;
  tagVelg?: string;
  velgReason?: string;
  removeDestination?: RemoveDestination;
}

export async function executeRemoveAndInstall(
  input: RemoveAndInstallInput,
  state: TmsDataState,
  actor: UserAccount,
) {
  if (!input.doInstall && !input.doRemove) {
    throw new Error('Select at least a Remove or Install action.');
  }
  if (input.km < 0) {
    throw new Error('Prime Mover KM cannot be negative.');
  }

  const now = nowIso();
  const txId = makeId('TX');
  const auditId = makeId('AUD');

  const activePosSn = input.position.activeTyreSn || '';

  // Validation: Position occupancy
  if (input.doRemove) {
    if (!input.removeSn) {
      throw new Error('Remove SN is required when removing a tyre.');
    }
    if (!input.removeDestination) {
      throw new Error('Removal destination (Spare / Scrap / Repair / Transfer / Inspection) is required.');
    }
    if (activePosSn && activePosSn !== input.removeSn) {
      throw new Error(
        `Position ${input.position.posCode} on ${input.position.componentNo} currently holds SN ${activePosSn}, not ${input.removeSn}.`,
      );
    }
  }

  if (input.doInstall) {
    if (!input.installSn) {
      throw new Error('Install Serial Number is required.');
    }
    if (!input.doRemove && activePosSn) {
      throw new Error(
        `Position ${input.position.posCode} on ${input.position.componentNo} is already occupied by SN ${activePosSn}. Remove existing tyre first or perform Remove & Install together.`,
      );
    }
    if (input.doRemove && input.installSn === input.removeSn) {
      throw new Error('Cannot install and remove the exact same Serial Number in a single swap.');
    }
    const installTyre = state.tyres.find((t) => t.sn === input.installSn);
    if (!installTyre) {
      throw new Error(`Install SN ${input.installSn} was not found in master tyre registry.`);
    }
    if (installTyre.status === 'RUNNING') {
      throw new Error(
        `Validation failed: SN ${installTyre.sn} already has an active installation at ${installTyre.currentComponentNo} ${installTyre.currentPosCode}.`,
      );
    }
    if (installTyre.status === 'SCRAP') {
      throw new Error(`Validation failed: SN ${installTyre.sn} is marked SCRAP and cannot be installed.`);
    }
    if (input.installSource === 'New Tyre' && installTyre.status !== 'NEW_STOCK') {
      throw new Error(`SN ${installTyre.sn} is status ${installTyre.status}, not NEW_STOCK.`);
    }
    if (
      (input.installSource === 'Spare Tyre' || input.installSource === 'Repaired Tyre') &&
      installTyre.status !== 'SPARE'
    ) {
      throw new Error(
        `Only tyres approved as SPARE can be installed as Spare/Repaired (SN ${installTyre.sn} is ${installTyre.status}).`,
      );
    }
    if (
      input.installSource === 'Transferred Tyre' &&
      installTyre.status !== 'TRANSFERRED' &&
      installTyre.status !== 'SPARE'
    ) {
      throw new Error(`SN ${installTyre.sn} must be TRANSFERRED or SPARE to install.`);
    }
  }

  let closedSegId = '';
  let openedSegId = '';
  let periodLifetimeKm = 0;

  try {
    const batch = writeBatch(db);

    // 1. Handle REMOVE automation
    if (input.doRemove && input.removeSn && input.removeDestination) {
      const removedTyre = state.tyres.find((t) => t.sn === input.removeSn);
      if (!removedTyre) {
        throw new Error(`Removed SN ${input.removeSn} not found in master registry.`);
      }

      const activeSeg = state.segments.find(
        (s) => s.sn === input.removeSn && s.status === 'ACTIVE',
      );
      let isValidMeter = true;
      let meterFlagNote = '';

      if (activeSeg) {
        const diff = input.km - activeSeg.startKm;
        if (diff < 0) {
          throw new Error(
            `Invalid PM KM (${input.km.toLocaleString()}): cannot be lower than installation Start KM (${activeSeg.startKm.toLocaleString()}) for SN ${input.removeSn}.`,
          );
        }
        periodLifetimeKm = diff;
        closedSegId = activeSeg.id;
        batch.update(doc(db, 'tyre_lifetime_segments', activeSeg.id), {
          endDate: input.txDate,
          endKm: Number(input.km),
          periodLifetimeKm,
          status: 'CLOSED',
          closeReason: input.tyreReason || 'Operational Removal',
          removeDestination: input.removeDestination,
          txRemoveId: txId,
          isValidMeter,
          meterFlagNote,
          updatedAt: now,
        });
      }

      const newAccumulated = (removedTyre.accumulatedLifetimeKm || 0) + periodLifetimeKm;
      const destStatus: TyreStatus = input.removeDestination;

      batch.update(doc(db, 'master_tyres', removedTyre.sn), {
        status: destStatus,
        currentTreadDepth: Number(input.removeOtd ?? removedTyre.currentTreadDepth ?? 0),
        wornPct: Number(input.removeWornPct ?? removedTyre.wornPct ?? 0),
        rtDl: Number(input.removeRtDl ?? removedTyre.rtDl ?? 0),
        rtDr: Number(input.removeRtDr ?? removedTyre.rtDr ?? 0),
        currentUnitNo: '',
        currentComponentId: '',
        currentComponentNo: '',
        currentComponentType: '',
        currentPosCode: '',
        currentSegmentId: '',
        accumulatedLifetimeKm: newAccumulated,
        condition: input.tyreReason || removedTyre.condition || 'Removed',
        updatedAt: now,
      });

      // Clear position if not immediately replaced below
      if (!input.doInstall) {
        batch.update(doc(db, 'master_positions', input.position.id), {
          activeTyreSn: '',
          updatedAt: now,
        });
      }

      // Stock movement
      const movId = makeId('MOV');
      batch.set(doc(db, 'tyre_stock_movements', movId), {
        id: movId,
        sn: removedTyre.sn,
        brand: removedTyre.brand,
        size: removedTyre.size,
        movementDate: input.txDate,
        movementType: 'REMOVE',
        fromStatus: 'RUNNING',
        toStatus: destStatus,
        referenceNo: txId,
        unitNo: input.unitNo,
        posCode: `${input.position.componentNo} ${input.position.posCode}`,
        remarks: input.tyreReason || input.remarksTyre || '',
        createdByUid: actor.uid,
        createdAt: now,
      });

      // Destination-specific automatic records
      if (destStatus === 'SCRAP') {
        const scrapId = makeId('SCR');
        const scrapDoc: TyreScrap = {
          id: scrapId,
          sn: removedTyre.sn,
          brand: removedTyre.brand,
          size: removedTyre.size,
          pattern: removedTyre.pattern,
          lastUnit: input.unitNo,
          lastVessel: input.position.componentNo,
          lastPosition: input.position.posCode,
          lastInstallDate: removedTyre.lastInstallDate || '',
          removeDate: input.txDate,
          accumulatedLifetimeKm: newAccumulated,
          treadRemaining: Number(input.removeOtd ?? removedTyre.currentTreadDepth ?? 0),
          damageClassification: input.posisiDamage || 'Tread / Casing Damage',
          scrapReason: input.tyreReason || input.remarksTyre || 'End of life / Unrepairable',
          approvalStatus: 'Pending',
          txRemoveId: txId,
          createdByUid: actor.uid,
          createdAt: now,
          updatedAt: now,
        };
        batch.set(doc(db, 'tyre_scraps', scrapId), cleanObj(scrapDoc));
      } else if (destStatus === 'REPAIR') {
        const repId = makeId('REP');
        const repDoc: TyreRepair = {
          id: repId,
          sn: removedTyre.sn,
          brand: removedTyre.brand,
          size: removedTyre.size,
          repairType: input.posisiDamage || 'Section / Spot Repair',
          repairDate: input.txDate,
          repairCost: 0,
          repairPic: actor.displayName,
          repairStatus: 'Pending',
          repairLifetimeKm: 0,
          preRepairLifetimeKm: newAccumulated,
          notes: input.tyreReason || input.remarksTyre || 'Sent from Remove & Install',
          txRemoveId: txId,
          createdByUid: actor.uid,
          createdAt: now,
          updatedAt: now,
        };
        batch.set(doc(db, 'tyre_repairs', repId), cleanObj(repDoc));
      } else if (destStatus === 'INSPECTION') {
        const inspId = makeId('INS');
        const inspDoc: TyreInspection = {
          id: inspId,
          sn: removedTyre.sn,
          unitNo: input.unitNo,
          componentNo: input.position.componentNo,
          posCode: input.position.posCode,
          inspectionDate: input.txDate,
          treadDepthMm: Number(input.removeOtd ?? removedTyre.currentTreadDepth ?? 0),
          pressurePsi: removedTyre.pressurePsi || 110,
          physicalCondition: input.posisiDamage || 'Hold for Inspection',
          recommendation: input.remarksTyre || 'Inspect casing before spare release',
          status: 'Action Required',
          inspectorName: actor.displayName,
          notes: input.tyreReason || '',
          createdByUid: actor.uid,
          createdAt: now,
          updatedAt: now,
        };
        batch.set(doc(db, 'tyre_inspections', inspId), cleanObj(inspDoc));
      }
    }

    // 2. Handle INSTALL automation
    if (input.doInstall && input.installSn) {
      const installTyre = state.tyres.find((t) => t.sn === input.installSn)!;
      openedSegId = makeId('SEG');

      const newSegment: TyreLifetimeSegment = {
        id: openedSegId,
        sn: installTyre.sn,
        brand: input.installBrand || installTyre.brand,
        size: input.installSize || installTyre.size,
        pattern: input.installPattern || installTyre.pattern,
        unitNo: input.unitNo,
        componentId: input.position.componentId,
        componentNo: input.position.componentNo,
        componentType: input.position.componentType,
        posCode: input.position.posCode,
        startDate: input.txDate,
        startKm: Number(input.km),
        periodLifetimeKm: 0,
        status: 'ACTIVE',
        txInstallId: txId,
        isValidMeter: true,
        createdAt: now,
        updatedAt: now,
      };
      batch.set(doc(db, 'tyre_lifetime_segments', openedSegId), cleanObj(newSegment));

      batch.update(doc(db, 'master_tyres', installTyre.sn), {
        status: 'RUNNING',
        sourceType: input.installSource || 'Spare Tyre',
        currentTreadDepth: Number(input.installOtd ?? installTyre.currentTreadDepth ?? installTyre.otd),
        wornPct: Number(input.installWornPct ?? installTyre.wornPct ?? 0),
        rtDr: Number(input.installRtDr ?? installTyre.rtDr ?? installTyre.otd),
        rtDl: Number(input.installRtDl ?? installTyre.rtDl ?? installTyre.otd),
        currentUnitNo: input.unitNo,
        currentComponentId: input.position.componentId,
        currentComponentNo: input.position.componentNo,
        currentComponentType: input.position.componentType,
        currentPosCode: input.position.posCode,
        currentSegmentId: openedSegId,
        lastInstallDate: input.txDate,
        lastInstallKm: Number(input.km),
        condition: 'Running',
        updatedAt: now,
      });

      batch.update(doc(db, 'master_positions', input.position.id), {
        activeTyreSn: installTyre.sn,
        updatedAt: now,
      });

      const movInId = makeId('MOV');
      batch.set(doc(db, 'tyre_stock_movements', movInId), {
        id: movInId,
        sn: installTyre.sn,
        brand: installTyre.brand,
        size: installTyre.size,
        movementDate: input.txDate,
        movementType: 'INSTALL',
        fromStatus: installTyre.status,
        toStatus: 'RUNNING',
        referenceNo: txId,
        unitNo: input.unitNo,
        posCode: `${input.position.componentNo} ${input.position.posCode}`,
        remarks: `${input.installSource || 'Install'} · ${input.jobRemarks || ''}`,
        createdByUid: actor.uid,
        createdAt: now,
      });

      // Automatic New Tyre Consumption update
      if (input.installSource === 'New Tyre') {
        const consId = makeId('CON');
        const consDoc: TyreConsumption = {
          id: consId,
          sn: installTyre.sn,
          brand: input.installBrand || installTyre.brand,
          size: input.installSize || installTyre.size,
          pattern: input.installPattern || installTyre.pattern,
          consumptionDate: input.txDate,
          monthKey: input.txDate.slice(0, 7),
          unitNo: input.unitNo,
          componentNo: input.position.componentNo,
          posCode: input.position.posCode,
          kmAtInstall: Number(input.km),
          unitCost: installTyre.unitCost || 0,
          txId,
          createdByUid: actor.uid,
          createdAt: now,
        };
        batch.set(doc(db, 'tyre_consumptions', consId), cleanObj(consDoc));
      }
    }

    // 3. Record Transaction Row (all Excel fields preserved)
    const txDoc: TyreTransaction = {
      id: txId,
      txDate: input.txDate,
      startTime: input.startTime,
      finishTime: input.finishTime,
      durHours: Number(input.durHours || 0),
      jobRemarks: input.jobRemarks || '',
      unitNo: input.unitNo,
      unitNoSecondary: input.unitNoSecondary || input.position.componentNo,
      componentId: input.position.componentId,
      componentNo: input.position.componentNo,
      componentType: input.position.componentType,
      posCode: input.position.posCode,
      hm: Number(input.hm || 0),
      km: Number(input.km),
      installSource: input.doInstall ? input.installSource || '' : '',
      installSn: input.doInstall ? input.installSn || '' : '',
      installRtDr: input.doInstall ? Number(input.installRtDr || 0) : 0,
      installRtDl: input.doInstall ? Number(input.installRtDl || 0) : 0,
      installPattern: input.doInstall ? input.installPattern || '' : '',
      installBrand: input.doInstall ? input.installBrand || '' : '',
      installSize: input.doInstall ? input.installSize || '' : '',
      installOtd: input.doInstall ? Number(input.installOtd || 0) : 0,
      installWornPct: input.doInstall ? Number(input.installWornPct || 0) : 0,
      installTire: input.doInstall ? input.installTire || '' : '',
      installTube: input.doInstall ? input.installTube || '' : '',
      installFlap: input.doInstall ? input.installFlap || '' : '',
      installWheelRim: input.doInstall ? input.installWheelRim || '' : '',
      installRemarks: input.doInstall ? input.installRemarks || '' : '',
      ifCannibal: input.doInstall ? input.ifCannibal || 'No' : '',
      removeSn: input.doRemove ? input.removeSn || '' : '',
      removeRtDl: input.doRemove ? Number(input.removeRtDl || 0) : 0,
      removeRtDr: input.doRemove ? Number(input.removeRtDr || 0) : 0,
      removePattern: input.doRemove ? input.removePattern || '' : '',
      removeBrand: input.doRemove ? input.removeBrand || '' : '',
      removeSize: input.doRemove ? input.removeSize || '' : '',
      removeOtd: input.doRemove ? Number(input.removeOtd || 0) : 0,
      removeWornPct: input.doRemove ? Number(input.removeWornPct || 0) : 0,
      tyreReason: input.doRemove ? input.tyreReason || '' : '',
      remarksTyre: input.doRemove ? input.remarksTyre || '' : '',
      posisiDamage: input.doRemove ? input.posisiDamage || '' : '',
      tagVelg: input.doRemove ? input.tagVelg || '' : '',
      velgReason: input.doRemove ? input.velgReason || '' : '',
      removeDestination: input.doRemove ? input.removeDestination || '' : '',
      segmentClosedId: closedSegId,
      segmentOpenedId: openedSegId,
      periodLifetimeKm,
      createdByUid: actor.uid,
      createdByName: actor.displayName,
      createdAt: now,
    };
    batch.set(doc(db, 'tyre_transactions', txId), cleanObj(txDoc));

    // 4. Update PM KM / HM & Log
    const pmUnit = state.units.find((u) => u.id === input.pmId);
    if (pmUnit) {
      const nextKm = Math.max(pmUnit.currentPmKm, Number(input.km));
      const nextHm = Math.max(pmUnit.currentHm || 0, Number(input.hm || 0));
      batch.update(doc(db, 'master_units', pmUnit.id), {
        currentPmKm: nextKm,
        currentHm: nextHm,
        updatedAt: now,
      });

      const mtrId = makeId('MTR');
      batch.set(doc(db, 'pm_meter_logs', mtrId), {
        id: mtrId,
        pmId: pmUnit.id,
        pmNo: pmUnit.unitNo,
        logDate: input.txDate,
        km: Number(input.km),
        hm: Number(input.hm || 0),
        source: 'Remove & Install',
        notes: `${input.position.componentNo} ${input.position.posCode}`,
        createdByUid: actor.uid,
        createdAt: now,
      });
    }

    // 5. Audit trail
    batch.set(doc(db, 'audit_logs', auditId), {
      id: auditId,
      module: 'Remove & Install',
      action: input.doRemove && input.doInstall ? 'SWAP_TYRE' : input.doInstall ? 'INSTALL_TYRE' : 'REMOVE_TYRE',
      entityId: txId,
      summary: `${input.unitNo} (${input.position.componentNo} ${input.position.posCode}) at ${Number(input.km).toLocaleString()} KM · Remove: ${input.removeSn || '-'} (${input.removeDestination || '-'}) · Install: ${input.installSn || '-'}`,
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      createdAt: now,
    });

    await batch.commit();
  } catch (error) {
    if (error instanceof Error && !error.message.includes('Firebase') && !error.message.includes('permission')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `tyre_transactions/${txId}`);
  }
}

export async function updateRemoveAndInstallTransaction(
  tx: TyreTransaction,
  updates: {
    txDate: string;
    startTime: string;
    finishTime: string;
    durHours: number;
    jobRemarks: string;
    hm: number;
    km: number;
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
    removeDestination: string;
  },
  state: TmsDataState,
  actor: UserAccount,
) {
  if (updates.km < 0) {
    throw new Error('Prime Mover KM cannot be negative.');
  }

  const now = nowIso();
  const auditId = makeId('AUD');

  let nextPeriodLifetimeKm = tx.periodLifetimeKm || 0;
  const closedSeg = tx.segmentClosedId
    ? state.segments.find((s) => s.id === tx.segmentClosedId)
    : undefined;
  if (closedSeg) {
    if (updates.km < closedSeg.startKm) {
      throw new Error(
        `KM (${updates.km.toLocaleString()}) cannot be lower than removed tyre start KM (${closedSeg.startKm.toLocaleString()}).`,
      );
    }
    nextPeriodLifetimeKm = updates.km - closedSeg.startKm;
  }

  const updatedTx: TyreTransaction = {
    ...tx,
    txDate: updates.txDate.slice(0, 20),
    startTime: updates.startTime.slice(0, 16),
    finishTime: updates.finishTime.slice(0, 16),
    durHours: Math.max(0, Number(updates.durHours || 0)),
    jobRemarks: updates.jobRemarks.slice(0, 240),
    hm: Math.max(0, Number(updates.hm || 0)),
    km: Math.max(0, Number(updates.km)),
    installRtDr: tx.installSn ? Math.max(0, Number(updates.installRtDr || 0)) : 0,
    installRtDl: tx.installSn ? Math.max(0, Number(updates.installRtDl || 0)) : 0,
    installPattern: tx.installSn ? updates.installPattern.slice(0, 60) : '',
    installBrand: tx.installSn ? updates.installBrand.slice(0, 80) : '',
    installSize: tx.installSn ? updates.installSize.slice(0, 40) : '',
    installOtd: tx.installSn ? Math.max(0, Number(updates.installOtd || 0)) : 0,
    installWornPct: tx.installSn ? Math.min(100, Math.max(0, Number(updates.installWornPct || 0))) : 0,
    installTire: tx.installSn ? updates.installTire.slice(0, 40) : '',
    installTube: tx.installSn ? updates.installTube.slice(0, 40) : '',
    installFlap: tx.installSn ? updates.installFlap.slice(0, 40) : '',
    installWheelRim: tx.installSn ? updates.installWheelRim.slice(0, 40) : '',
    installRemarks: tx.installSn ? updates.installRemarks.slice(0, 240) : '',
    ifCannibal: tx.installSn ? updates.ifCannibal.slice(0, 40) : '',
    removeRtDl: tx.removeSn ? Math.max(0, Number(updates.removeRtDl || 0)) : 0,
    removeRtDr: tx.removeSn ? Math.max(0, Number(updates.removeRtDr || 0)) : 0,
    removePattern: tx.removeSn ? updates.removePattern.slice(0, 60) : '',
    removeBrand: tx.removeSn ? updates.removeBrand.slice(0, 80) : '',
    removeSize: tx.removeSn ? updates.removeSize.slice(0, 40) : '',
    removeOtd: tx.removeSn ? Math.max(0, Number(updates.removeOtd || 0)) : 0,
    removeWornPct: tx.removeSn ? Math.min(100, Math.max(0, Number(updates.removeWornPct || 0))) : 0,
    tyreReason: tx.removeSn ? updates.tyreReason.slice(0, 120) : '',
    remarksTyre: tx.removeSn ? updates.remarksTyre.slice(0, 240) : '',
    posisiDamage: tx.removeSn ? updates.posisiDamage.slice(0, 80) : '',
    tagVelg: tx.removeSn ? updates.tagVelg.slice(0, 40) : '',
    velgReason: tx.removeSn ? updates.velgReason.slice(0, 120) : '',
    removeDestination: tx.removeSn ? updates.removeDestination.slice(0, 32) : '',
    periodLifetimeKm: nextPeriodLifetimeKm,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'tyre_transactions', tx.id), cleanObj(updatedTx));

    if (closedSeg) {
      batch.update(doc(db, 'tyre_lifetime_segments', closedSeg.id), {
        endDate: updatedTx.txDate,
        endKm: updatedTx.km,
        periodLifetimeKm: nextPeriodLifetimeKm,
        closeReason: updatedTx.tyreReason || 'Operational Removal',
        removeDestination: updatedTx.removeDestination || '',
        updatedAt: now,
      });

      const deltaKm = nextPeriodLifetimeKm - (closedSeg.periodLifetimeKm || 0);
      const removedTyre = tx.removeSn ? state.tyres.find((t) => t.sn === tx.removeSn) : undefined;
      if (removedTyre) {
        const tyrePatch: Record<string, unknown> = {
          accumulatedLifetimeKm: Math.max(0, (removedTyre.accumulatedLifetimeKm || 0) + deltaKm),
          updatedAt: now,
        };
        if (removedTyre.status !== 'RUNNING') {
          tyrePatch.currentTreadDepth = updatedTx.removeOtd ?? removedTyre.currentTreadDepth ?? 0;
          tyrePatch.wornPct = updatedTx.removeWornPct ?? removedTyre.wornPct ?? 0;
          tyrePatch.rtDl = updatedTx.removeRtDl ?? removedTyre.rtDl ?? 0;
          tyrePatch.rtDr = updatedTx.removeRtDr ?? removedTyre.rtDr ?? 0;
          tyrePatch.condition = updatedTx.tyreReason || removedTyre.condition || 'Removed';
          if (updatedTx.removeDestination) {
            tyrePatch.status = updatedTx.removeDestination as TyreStatus;
          }
        }
        batch.update(doc(db, 'master_tyres', removedTyre.sn), tyrePatch);
      }
    }

    const openedSeg = tx.segmentOpenedId
      ? state.segments.find((s) => s.id === tx.segmentOpenedId)
      : undefined;
    if (openedSeg) {
      const reopenedLifetime =
        openedSeg.status === 'CLOSED' && openedSeg.endKm !== undefined
          ? Math.max(0, openedSeg.endKm - updatedTx.km)
          : 0;
      batch.update(doc(db, 'tyre_lifetime_segments', openedSeg.id), {
        startDate: updatedTx.txDate,
        startKm: updatedTx.km,
        brand: updatedTx.installBrand || openedSeg.brand || '',
        size: updatedTx.installSize || openedSeg.size || '',
        pattern: updatedTx.installPattern || openedSeg.pattern || '',
        periodLifetimeKm: reopenedLifetime,
        updatedAt: now,
      });

      const installedTyre = tx.installSn ? state.tyres.find((t) => t.sn === tx.installSn) : undefined;
      if (installedTyre && installedTyre.currentSegmentId === openedSeg.id) {
        batch.update(doc(db, 'master_tyres', installedTyre.sn), {
          brand: updatedTx.installBrand || installedTyre.brand,
          size: updatedTx.installSize || installedTyre.size,
          pattern: updatedTx.installPattern || installedTyre.pattern,
          currentTreadDepth: updatedTx.installOtd ?? installedTyre.currentTreadDepth ?? installedTyre.otd,
          wornPct: updatedTx.installWornPct ?? installedTyre.wornPct ?? 0,
          rtDr: updatedTx.installRtDr ?? installedTyre.rtDr ?? installedTyre.otd,
          rtDl: updatedTx.installRtDl ?? installedTyre.rtDl ?? installedTyre.otd,
          lastInstallDate: updatedTx.txDate,
          lastInstallKm: updatedTx.km,
          updatedAt: now,
        });
      }
    }

    batch.set(doc(db, 'audit_logs', auditId), {
      id: auditId,
      module: 'Remove & Install',
      action: 'EDIT_TRANSACTION',
      entityId: tx.id,
      summary: `Edited TX ${tx.id} (${tx.unitNo} ${tx.componentNo || ''} ${tx.posCode} at ${updatedTx.km.toLocaleString()} KM)`.slice(0, 300),
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      createdAt: now,
    });

    await batch.commit();
  } catch (error) {
    if (error instanceof Error && !error.message.includes('Firebase') && !error.message.includes('permission')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `tyre_transactions/${tx.id}`);
  }
}

export async function deleteRemoveAndInstallTransaction(
  tx: TyreTransaction,
  state: TmsDataState,
  actor: UserAccount,
) {
  const now = nowIso();
  const auditId = makeId('AUD');

  const openedSeg = tx.segmentOpenedId
    ? state.segments.find((s) => s.id === tx.segmentOpenedId)
    : undefined;
  const closedSeg = tx.segmentClosedId
    ? state.segments.find((s) => s.id === tx.segmentClosedId)
    : undefined;

  const targetPos = state.positions.find(
    (p) => p.componentId === tx.componentId && p.posCode === tx.posCode,
  );

  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'tyre_transactions', tx.id));

    // Delete linked stock movements, consumptions, repairs, scraps from this tx
    for (const c of state.consumptions.filter((x) => x.txId === tx.id)) {
      batch.delete(doc(db, 'tyre_consumptions', c.id));
    }
    for (const m of state.stockMovements.filter((x) => x.referenceNo === tx.id)) {
      batch.delete(doc(db, 'tyre_stock_movements', m.id));
    }
    for (const r of state.repairs.filter((x) => x.txRemoveId === tx.id)) {
      batch.delete(doc(db, 'tyre_repairs', r.id));
    }
    for (const sc of state.scraps.filter((x) => x.txRemoveId === tx.id)) {
      batch.delete(doc(db, 'tyre_scraps', sc.id));
    }

    let restoredPosSn = '';

    // Revert CLOSED segment back to ACTIVE if removed tyre is not currently running elsewhere
    if (closedSeg) {
      const removedTyre = tx.removeSn ? state.tyres.find((t) => t.sn === tx.removeSn) : undefined;
      const canReopen = !removedTyre || removedTyre.status !== 'RUNNING';
      if (canReopen) {
        batch.update(doc(db, 'tyre_lifetime_segments', closedSeg.id), {
          endDate: '',
          endKm: 0,
          periodLifetimeKm: 0,
          status: 'ACTIVE',
          closeReason: '',
          removeDestination: '',
          txRemoveId: '',
          updatedAt: now,
        });
        if (removedTyre) {
          restoredPosSn = removedTyre.sn;
          batch.update(doc(db, 'master_tyres', removedTyre.sn), {
            status: 'RUNNING',
            currentUnitNo: closedSeg.unitNo,
            currentComponentId: closedSeg.componentId,
            currentComponentNo: closedSeg.componentNo || '',
            currentComponentType: closedSeg.componentType || '',
            currentPosCode: closedSeg.posCode,
            currentSegmentId: closedSeg.id,
            accumulatedLifetimeKm: Math.max(
              0,
              (removedTyre.accumulatedLifetimeKm || 0) - (closedSeg.periodLifetimeKm || 0),
            ),
            condition: 'Running',
            updatedAt: now,
          });
        }
      }
    }

    // Revert OPENED segment & installed tyre if applicable
    if (openedSeg) {
      batch.delete(doc(db, 'tyre_lifetime_segments', openedSeg.id));
      const installedTyre = tx.installSn ? state.tyres.find((t) => t.sn === tx.installSn) : undefined;
      if (installedTyre && installedTyre.currentSegmentId === openedSeg.id) {
        const revertedStatus: TyreStatus = tx.installSource === 'New Tyre' ? 'NEW_STOCK' : 'SPARE';
        batch.update(doc(db, 'master_tyres', installedTyre.sn), {
          status: revertedStatus,
          currentUnitNo: '',
          currentComponentId: '',
          currentComponentNo: '',
          currentComponentType: '',
          currentPosCode: '',
          currentSegmentId: '',
          condition: revertedStatus === 'NEW_STOCK' ? 'New' : 'Serviceable',
          updatedAt: now,
        });
      }
    }

    // Sync position activeTyreSn if position currently holds tx.installSn or is empty and we reopened closedSeg
    if (targetPos) {
      if (tx.installSn && targetPos.activeTyreSn === tx.installSn) {
        batch.update(doc(db, 'master_positions', targetPos.id), {
          activeTyreSn: restoredPosSn,
          updatedAt: now,
        });
      } else if (!targetPos.activeTyreSn && restoredPosSn) {
        batch.update(doc(db, 'master_positions', targetPos.id), {
          activeTyreSn: restoredPosSn,
          updatedAt: now,
        });
      }
    }

    batch.set(doc(db, 'audit_logs', auditId), {
      id: auditId,
      module: 'Remove & Install',
      action: 'DELETE_TRANSACTION',
      entityId: tx.id,
      summary: `Deleted TX ${tx.id} (${tx.unitNo} ${tx.componentNo || ''} ${tx.posCode}) and reverted tyre/segment state`.slice(0, 300),
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      createdAt: now,
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `tyre_transactions/${tx.id}`);
  }
}

export async function importRemoveInstallBatch(
  preview: RemoveInstallImportPreview,
  state: TmsDataState,
  actor: UserAccount,
): Promise<{ transactionsSaved: number; tyresAutoRegistered: number }> {
  const now = nowIso();
  const sortedRows = [...preview.rows].sort(
    (a, b) => a.txDate.localeCompare(b.txDate) || a.startTime.localeCompare(b.startTime) || a.rowNumber - b.rowNumber,
  );

  // Clone mutable lookup maps for sequential consistency across multiple rows in one Excel upload
  const tyreMap = new Map<string, MasterTyre>(state.tyres.map((t) => [t.sn, { ...t }]));
  const posMap = new Map<string, MasterPosition>(state.positions.map((p) => [p.id, { ...p }]));
  const unitMap = new Map<string, MasterUnit>(state.units.map((u) => [u.id, { ...u }]));
  const activeSegBySn = new Map<string, TyreLifetimeSegment>(
    state.segments.filter((s) => s.status === 'ACTIVE').map((s) => [s.sn, { ...s }]),
  );

  const ops: Array<{ col: string; id: string; data: object }> = [];
  let tyresAutoRegistered = 0;

  for (let idx = 0; idx < sortedRows.length; idx += 1) {
    const row = sortedRows[idx];
    const txId = `${makeId('TX')}-${idx + 1}`.slice(0, 80);
    const pos = posMap.get(row.position.id)!;

    let closedSegId = '';
    let openedSegId = '';
    let periodLifetimeKm = 0;

    // Auto-register missing SNs if flagged
    if (row.doRemove && row.removeSn && !tyreMap.has(row.removeSn)) {
      const regTyre: MasterTyre = {
        sn: row.removeSn,
        brand: row.removeBrand,
        size: row.removeSize,
        pattern: row.removePattern,
        otd: Math.max(0, row.removeOtd || 24),
        currentTreadDepth: Math.max(0, row.removeOtd),
        wornPct: row.removeWornPct,
        rtDr: row.removeRtDr,
        rtDl: row.removeRtDl,
        pressurePsi: 110,
        status: 'RUNNING',
        sourceType: 'Spare Tyre',
        condition: 'Running',
        accumulatedLifetimeKm: 0,
        createdAt: now,
        updatedAt: now,
      };
      tyreMap.set(row.removeSn, regTyre);
      tyresAutoRegistered += 1;
    }

    if (row.doInstall && row.installSn && !tyreMap.has(row.installSn)) {
      const regTyre: MasterTyre = {
        sn: row.installSn,
        brand: row.installBrand,
        size: row.installSize,
        pattern: row.installPattern,
        otd: Math.max(0, row.installOtd || 24),
        currentTreadDepth: Math.max(0, row.installOtd),
        wornPct: row.installWornPct,
        rtDr: row.installRtDr,
        rtDl: row.installRtDl,
        pressurePsi: 115,
        status: row.installSource === 'New Tyre' ? 'NEW_STOCK' : 'SPARE',
        sourceType: row.installSource,
        condition: row.installSource === 'New Tyre' ? 'New' : 'Serviceable',
        accumulatedLifetimeKm: 0,
        createdAt: now,
        updatedAt: now,
      };
      tyreMap.set(row.installSn, regTyre);
      tyresAutoRegistered += 1;
    }

    // 1. Handle REMOVE
    if (row.doRemove && row.removeSn) {
      const removedTyre = tyreMap.get(row.removeSn)!;
      const activeSeg = activeSegBySn.get(row.removeSn);

      if (activeSeg) {
        const diff = Math.max(0, row.km - activeSeg.startKm);
        periodLifetimeKm = diff;
        closedSegId = activeSeg.id;
        const closedSeg: TyreLifetimeSegment = {
          ...activeSeg,
          endDate: row.txDate,
          endKm: row.km,
          periodLifetimeKm,
          status: 'CLOSED',
          closeReason: row.tyreReason || 'Operational Removal',
          removeDestination: row.removeDestination,
          txRemoveId: txId,
          isValidMeter: row.km >= activeSeg.startKm,
          meterFlagNote: row.km < activeSeg.startKm ? 'Imported KM lower than start KM' : '',
          updatedAt: now,
        };
        ops.push({ col: 'tyre_lifetime_segments', id: closedSeg.id, data: cleanObj(closedSeg) });
        activeSegBySn.delete(row.removeSn);
      }

      const newAccumulated = (removedTyre.accumulatedLifetimeKm || 0) + periodLifetimeKm;
      const updatedRemoved: MasterTyre = {
        ...removedTyre,
        status: row.removeDestination,
        currentTreadDepth: row.removeOtd,
        wornPct: row.removeWornPct,
        rtDl: row.removeRtDl,
        rtDr: row.removeRtDr,
        currentUnitNo: '',
        currentComponentId: '',
        currentComponentNo: '',
        currentComponentType: '',
        currentPosCode: '',
        currentSegmentId: '',
        accumulatedLifetimeKm: newAccumulated,
        condition: (row.tyreReason || removedTyre.condition || 'Removed').slice(0, 40),
        updatedAt: now,
      };
      tyreMap.set(removedTyre.sn, updatedRemoved);
      ops.push({ col: 'master_tyres', id: updatedRemoved.sn, data: cleanObj(updatedRemoved) });

      if (!row.doInstall) {
        pos.activeTyreSn = '';
        pos.updatedAt = now;
        ops.push({ col: 'master_positions', id: pos.id, data: cleanObj(pos) });
      }

      const movId = `${makeId('MOV')}-R${idx + 1}`.slice(0, 80);
      ops.push({
        col: 'tyre_stock_movements',
        id: movId,
        data: {
          id: movId,
          sn: removedTyre.sn,
          brand: removedTyre.brand,
          size: removedTyre.size,
          movementDate: row.txDate,
          movementType: 'REMOVE',
          fromStatus: 'RUNNING',
          toStatus: row.removeDestination,
          referenceNo: txId,
          unitNo: row.unitNo,
          posCode: `${pos.componentNo} ${pos.posCode}`,
          remarks: (row.tyreReason || row.remarksTyre || 'Excel Import').slice(0, 240),
          createdByUid: actor.uid,
          createdAt: now,
        },
      });

      if (row.removeDestination === 'SCRAP') {
        const scrapId = `${makeId('SCR')}-${idx + 1}`.slice(0, 80);
        const scrapDoc: TyreScrap = {
          id: scrapId,
          sn: removedTyre.sn,
          brand: removedTyre.brand,
          size: removedTyre.size,
          pattern: removedTyre.pattern,
          lastUnit: row.unitNo,
          lastVessel: pos.componentNo,
          lastPosition: pos.posCode,
          lastInstallDate: removedTyre.lastInstallDate || '',
          removeDate: row.txDate,
          accumulatedLifetimeKm: newAccumulated,
          treadRemaining: row.removeOtd,
          damageClassification: (row.posisiDamage || 'Tread / Casing Damage').slice(0, 80),
          scrapReason: (row.tyreReason || row.remarksTyre || 'Excel Import').slice(0, 240),
          approvalStatus: 'Pending',
          txRemoveId: txId,
          createdByUid: actor.uid,
          createdAt: now,
          updatedAt: now,
        };
        ops.push({ col: 'tyre_scraps', id: scrapId, data: cleanObj(scrapDoc) });
      } else if (row.removeDestination === 'REPAIR') {
        const repId = `${makeId('REP')}-${idx + 1}`.slice(0, 80);
        const repDoc: TyreRepair = {
          id: repId,
          sn: removedTyre.sn,
          brand: removedTyre.brand,
          size: removedTyre.size,
          repairType: (row.posisiDamage || 'Section / Spot Repair').slice(0, 60),
          repairDate: row.txDate,
          repairCost: 0,
          repairPic: actor.displayName.slice(0, 100),
          repairStatus: 'Pending',
          repairLifetimeKm: 0,
          preRepairLifetimeKm: newAccumulated,
          notes: (row.tyreReason || row.remarksTyre || 'Excel Import').slice(0, 240),
          txRemoveId: txId,
          createdByUid: actor.uid,
          createdAt: now,
          updatedAt: now,
        };
        ops.push({ col: 'tyre_repairs', id: repId, data: cleanObj(repDoc) });
      } else if (row.removeDestination === 'INSPECTION') {
        const inspId = `${makeId('INS')}-${idx + 1}`.slice(0, 80);
        const inspDoc: TyreInspection = {
          id: inspId,
          sn: removedTyre.sn,
          unitNo: row.unitNo,
          componentNo: pos.componentNo,
          posCode: pos.posCode,
          inspectionDate: row.txDate,
          treadDepthMm: row.removeOtd,
          pressurePsi: removedTyre.pressurePsi || 110,
          physicalCondition: (row.posisiDamage || 'Hold for Inspection').slice(0, 40),
          recommendation: (row.remarksTyre || 'Inspect casing').slice(0, 80),
          status: 'Action Required',
          inspectorName: actor.displayName.slice(0, 100),
          notes: (row.tyreReason || '').slice(0, 240),
          createdByUid: actor.uid,
          createdAt: now,
          updatedAt: now,
        };
        ops.push({ col: 'tyre_inspections', id: inspId, data: cleanObj(inspDoc) });
      }
    }

    // 2. Handle INSTALL
    if (row.doInstall && row.installSn) {
      const installTyre = tyreMap.get(row.installSn)!;
      openedSegId = `${makeId('SEG')}-${idx + 1}`.slice(0, 80);
      const prevStatus = installTyre.status;

      const newSeg: TyreLifetimeSegment = {
        id: openedSegId,
        sn: installTyre.sn,
        brand: row.installBrand || installTyre.brand,
        size: row.installSize || installTyre.size,
        pattern: row.installPattern || installTyre.pattern,
        unitNo: row.unitNo,
        componentId: pos.componentId,
        componentNo: pos.componentNo,
        componentType: pos.componentType,
        posCode: pos.posCode,
        startDate: row.txDate,
        startKm: row.km,
        periodLifetimeKm: 0,
        status: 'ACTIVE',
        txInstallId: txId,
        isValidMeter: true,
        createdAt: now,
        updatedAt: now,
      };
      activeSegBySn.set(installTyre.sn, newSeg);
      ops.push({ col: 'tyre_lifetime_segments', id: openedSegId, data: cleanObj(newSeg) });

      const updatedInstalled: MasterTyre = {
        ...installTyre,
        status: 'RUNNING',
        sourceType: row.installSource,
        currentTreadDepth: row.installOtd,
        wornPct: row.installWornPct,
        rtDr: row.installRtDr,
        rtDl: row.installRtDl,
        currentUnitNo: row.unitNo,
        currentComponentId: pos.componentId,
        currentComponentNo: pos.componentNo,
        currentComponentType: pos.componentType,
        currentPosCode: pos.posCode,
        currentSegmentId: openedSegId,
        lastInstallDate: row.txDate,
        lastInstallKm: row.km,
        condition: 'Running',
        updatedAt: now,
      };
      tyreMap.set(installTyre.sn, updatedInstalled);
      ops.push({ col: 'master_tyres', id: updatedInstalled.sn, data: cleanObj(updatedInstalled) });

      pos.activeTyreSn = installTyre.sn;
      pos.updatedAt = now;
      ops.push({ col: 'master_positions', id: pos.id, data: cleanObj(pos) });

      const movInId = `${makeId('MOV')}-I${idx + 1}`.slice(0, 80);
      ops.push({
        col: 'tyre_stock_movements',
        id: movInId,
        data: {
          id: movInId,
          sn: installTyre.sn,
          brand: updatedInstalled.brand,
          size: updatedInstalled.size,
          movementDate: row.txDate,
          movementType: 'INSTALL',
          fromStatus: prevStatus,
          toStatus: 'RUNNING',
          referenceNo: txId,
          unitNo: row.unitNo,
          posCode: `${pos.componentNo} ${pos.posCode}`,
          remarks: `${row.installSource} · ${row.jobRemarks || 'Excel Import'}`.slice(0, 240),
          createdByUid: actor.uid,
          createdAt: now,
        },
      });

      if (row.installSource === 'New Tyre') {
        const consId = `${makeId('CON')}-${idx + 1}`.slice(0, 80);
        const consDoc: TyreConsumption = {
          id: consId,
          sn: installTyre.sn,
          brand: updatedInstalled.brand,
          size: updatedInstalled.size,
          pattern: updatedInstalled.pattern,
          consumptionDate: row.txDate,
          monthKey: row.txDate.slice(0, 7),
          unitNo: row.unitNo,
          componentNo: pos.componentNo,
          posCode: pos.posCode,
          kmAtInstall: row.km,
          unitCost: updatedInstalled.unitCost || 0,
          txId,
          createdByUid: actor.uid,
          createdAt: now,
        };
        ops.push({ col: 'tyre_consumptions', id: consId, data: cleanObj(consDoc) });
      }
    }

    // 3. Transaction row
    const txDoc: TyreTransaction = {
      id: txId,
      txDate: row.txDate,
      startTime: row.startTime,
      finishTime: row.finishTime,
      durHours: row.durHours,
      jobRemarks: row.jobRemarks,
      unitNo: row.unitNo,
      unitNoSecondary: row.unitNoSecondary,
      componentId: pos.componentId,
      componentNo: pos.componentNo,
      componentType: pos.componentType,
      posCode: pos.posCode,
      hm: row.hm,
      km: row.km,
      installSource: row.doInstall ? row.installSource : '',
      installSn: row.doInstall ? row.installSn : '',
      installRtDr: row.doInstall ? row.installRtDr : 0,
      installRtDl: row.doInstall ? row.installRtDl : 0,
      installPattern: row.doInstall ? row.installPattern : '',
      installBrand: row.doInstall ? row.installBrand : '',
      installSize: row.doInstall ? row.installSize : '',
      installOtd: row.doInstall ? row.installOtd : 0,
      installWornPct: row.doInstall ? row.installWornPct : 0,
      installTire: row.doInstall ? row.installTire : '',
      installTube: row.doInstall ? row.installTube : '',
      installFlap: row.doInstall ? row.installFlap : '',
      installWheelRim: row.doInstall ? row.installWheelRim : '',
      installRemarks: row.doInstall ? row.installRemarks : '',
      ifCannibal: row.doInstall ? row.ifCannibal : '',
      removeSn: row.doRemove ? row.removeSn : '',
      removeRtDl: row.doRemove ? row.removeRtDl : 0,
      removeRtDr: row.doRemove ? row.removeRtDr : 0,
      removePattern: row.doRemove ? row.removePattern : '',
      removeBrand: row.doRemove ? row.removeBrand : '',
      removeSize: row.doRemove ? row.removeSize : '',
      removeOtd: row.doRemove ? row.removeOtd : 0,
      removeWornPct: row.doRemove ? row.removeWornPct : 0,
      tyreReason: row.doRemove ? row.tyreReason : '',
      remarksTyre: row.doRemove ? row.remarksTyre : '',
      posisiDamage: row.doRemove ? row.posisiDamage : '',
      tagVelg: row.doRemove ? row.tagVelg : '',
      velgReason: row.doRemove ? row.velgReason : '',
      removeDestination: row.doRemove ? row.removeDestination : '',
      segmentClosedId: closedSegId,
      segmentOpenedId: openedSegId,
      periodLifetimeKm,
      createdByUid: actor.uid,
      createdByName: actor.displayName.slice(0, 120),
      createdAt: now,
    };
    ops.push({ col: 'tyre_transactions', id: txId, data: cleanObj(txDoc) });

    // 4. Update PM Meter
    const pmUnit = unitMap.get(row.pmId);
    if (pmUnit) {
      pmUnit.currentPmKm = Math.max(pmUnit.currentPmKm, row.km);
      pmUnit.currentHm = Math.max(pmUnit.currentHm || 0, row.hm);
      pmUnit.updatedAt = now;
      ops.push({ col: 'master_units', id: pmUnit.id, data: cleanObj(pmUnit) });
    }
  }

  const auditId = makeId('AUD');
  ops.push({
    col: 'audit_logs',
    id: auditId,
    data: {
      id: auditId,
      module: 'Remove & Install',
      action: 'IMPORT_TRANSACTIONS',
      entityId: auditId,
      summary: `Excel import (${preview.fileName.slice(0, 35)}): ${sortedRows.length} Remove & Install tx (${tyresAutoRegistered} SN auto-registered)`.slice(0, 300),
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      createdAt: now,
    },
  });

  const CHUNK_SIZE = 400;
  try {
    for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
      const slice = ops.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const op of slice) {
        batch.set(doc(db, op.col, op.id), op.data);
      }
      await batch.commit();
    }
    return {
      transactionsSaved: sortedRows.length,
      tyresAutoRegistered,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'remove_install_excel_import');
  }
}

export async function updatePmMeterReading(
  pm: MasterUnit,
  newKm: number,
  newHm: number,
  logDate: string,
  notes: string,
  actor: UserAccount,
  options?: { allowCorrection?: boolean; source?: string },
) {
  if (newKm < 0) {
    throw new Error('Nilai PM KM tidak boleh negatif.');
  }
  if (!options?.allowCorrection && newKm < pm.currentPmKm) {
    throw new Error(
      `Nilai PM KM (${newKm.toLocaleString()}) tidak boleh lebih kecil dari KM saat ini (${pm.currentPmKm.toLocaleString()}). Aktifkan opsi koreksi bila ingin memperbaiki salah input.`,
    );
  }
  const now = nowIso();
  const mtrId = makeId('MTR');
  const auditId = makeId('AUD');
  const sourceLabel = (
    options?.source ||
    (newKm < pm.currentPmKm ? 'Koreksi Meter' : 'Manual Meter Log')
  ).slice(0, 40);

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'master_units', pm.id), {
      currentPmKm: Number(newKm),
      currentHm: Math.max(0, Number(newHm || 0)),
      updatedAt: now,
    });
    batch.set(doc(db, 'pm_meter_logs', mtrId), {
      id: mtrId,
      pmId: pm.id,
      pmNo: pm.unitNo,
      logDate: logDate.slice(0, 20),
      km: Number(newKm),
      hm: Math.max(0, Number(newHm || 0)),
      source: sourceLabel,
      notes: (notes || 'Update KM PM harian').slice(0, 200),
      createdByUid: actor.uid,
      createdAt: now,
    });
    batch.set(doc(db, 'audit_logs', auditId), {
      id: auditId,
      module: 'Update KM Unit',
      action: newKm < pm.currentPmKm ? 'CORRECT_PM_METER' : 'UPDATE_PM_METER',
      entityId: pm.id,
      summary: `Update KM ${pm.unitNo}: ${pm.currentPmKm.toLocaleString()} -> ${Number(newKm).toLocaleString()} KM / ${Number(newHm || 0).toLocaleString()} HM`.slice(0, 300),
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      createdAt: now,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `master_units/${pm.id}`);
  }
}

export async function importUnitKmBatch(
  preview: UnitKmImportPreview,
  existingUnits: MasterUnit[],
  actor: UserAccount,
): Promise<{ logsSaved: number; unitsUpdated: number }> {
  const now = nowIso();
  const unitMap = new Map(existingUnits.map((u) => [u.id, u]));
  const latestPerPm = new Map<
    string,
    { logDate: string; rowNumber: number; newKm: number; newHm: number }
  >();

  const ops: Array<{ col: string; id: string; data: object; isUpdate?: boolean }> = [];

  for (let i = 0; i < preview.rows.length; i += 1) {
    const row = preview.rows[i];
    const logId = `${makeId('MTR')}-${i + 1}`.slice(0, 80);
    const logDoc: PmMeterLog = {
      id: logId,
      pmId: row.pmId.slice(0, 64),
      pmNo: row.pmNo.slice(0, 40),
      logDate: row.logDate.slice(0, 20),
      km: Math.max(0, Number(row.newKm)),
      hm: Math.max(0, Number(row.newHm || 0)),
      source: (row.source || 'Import Excel KM').slice(0, 40),
      notes: (row.notes || `Import dari ${preview.fileName}`).slice(0, 200),
      createdByUid: actor.uid,
      createdAt: now,
    };
    ops.push({ col: 'pm_meter_logs', id: logId, data: cleanObj(logDoc) });

    const prevLatest = latestPerPm.get(row.pmId);
    const isNewer =
      !prevLatest ||
      row.logDate > prevLatest.logDate ||
      (row.logDate === prevLatest.logDate &&
        (preview.allowCorrection
          ? row.rowNumber > prevLatest.rowNumber
          : row.newKm >= prevLatest.newKm));

    if (isNewer) {
      latestPerPm.set(row.pmId, {
        logDate: row.logDate,
        rowNumber: row.rowNumber,
        newKm: row.newKm,
        newHm: row.newHm,
      });
    }
  }

  for (const [pmId, reading] of latestPerPm.entries()) {
    const unit = unitMap.get(pmId);
    if (!unit) continue;
    const nextKm = preview.allowCorrection
      ? Math.max(0, Number(reading.newKm))
      : Math.max(unit.currentPmKm, Number(reading.newKm));
    const nextHm = preview.allowCorrection
      ? Math.max(0, Number(reading.newHm))
      : Math.max(unit.currentHm || 0, Number(reading.newHm));

    ops.push({
      col: 'master_units',
      id: pmId,
      isUpdate: true,
      data: {
        currentPmKm: nextKm,
        currentHm: nextHm,
        updatedAt: now,
      },
    });
  }

  const auditId = makeId('AUD');
  ops.push({
    col: 'audit_logs',
    id: auditId,
    data: {
      id: auditId,
      module: 'Update KM Unit',
      action: 'IMPORT_PM_METER',
      entityId: auditId,
      summary: `Import Excel KM (${preview.fileName.slice(0, 35)}): ${preview.rows.length} log, ${latestPerPm.size} unit PM diperbarui`.slice(0, 300),
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      createdAt: now,
    },
  });

  const CHUNK_SIZE = 400;
  try {
    for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
      const slice = ops.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const op of slice) {
        if (op.isUpdate) {
          batch.update(doc(db, op.col, op.id), op.data);
        } else {
          batch.set(doc(db, op.col, op.id), op.data);
        }
      }
      await batch.commit();
    }
    return {
      logsSaved: preview.rows.length,
      unitsUpdated: latestPerPm.size,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'unit_km_excel_import');
  }
}

export async function updateStockStatus(
  tyre: MasterTyre,
  nextStatus: 'SPARE' | 'INSPECTION' | 'HOLD' | 'RESERVED',
  remarks: string,
  actor: UserAccount,
) {
  const now = nowIso();
  const movId = makeId('MOV');
  const auditId = makeId('AUD');

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'master_tyres', tyre.sn), {
      status: nextStatus,
      notes: remarks || tyre.notes || '',
      updatedAt: now,
    });
    batch.set(doc(db, 'tyre_stock_movements', movId), {
      id: movId,
      sn: tyre.sn,
      brand: tyre.brand,
      size: tyre.size,
      movementDate: todayYmd(),
      movementType: 'STOCK_STATUS_CHANGE',
      fromStatus: tyre.status,
      toStatus: nextStatus,
      referenceNo: movId,
      remarks: remarks || `Changed status to ${nextStatus}`,
      createdByUid: actor.uid,
      createdAt: now,
    });
    batch.set(doc(db, 'audit_logs', auditId), {
      id: auditId,
      module: 'Tyre Stock / Spare',
      action: 'UPDATE_STOCK_STATUS',
      entityId: tyre.sn,
      summary: `SN ${tyre.sn} moved from ${tyre.status} to ${nextStatus}`,
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      createdAt: now,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `master_tyres/${tyre.sn}`);
  }
}

export async function updateRepairRecord(
  repair: TyreRepair,
  updates: {
    repairStatus: TyreRepair['repairStatus'];
    repairType?: string;
    repairCost?: number;
    repairPic?: string;
    completionDate?: string;
    notes?: string;
  },
  tyre: MasterTyre | undefined,
  actor: UserAccount,
) {
  const now = nowIso();
  const auditId = makeId('AUD');

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'tyre_repairs', repair.id), {
      repairStatus: updates.repairStatus,
      repairType: updates.repairType ?? repair.repairType,
      repairCost: Number(updates.repairCost ?? repair.repairCost ?? 0),
      repairPic: updates.repairPic ?? repair.repairPic ?? '',
      completionDate: updates.completionDate ?? repair.completionDate ?? todayYmd(),
      notes: updates.notes ?? repair.notes ?? '',
      approvedBy:
        updates.repairStatus === 'Approved for Spare' || updates.repairStatus === 'Rejected to Scrap'
          ? actor.displayName
          : repair.approvedBy || '',
      updatedAt: now,
    });

    if (updates.repairStatus === 'Approved for Spare' && tyre) {
      batch.update(doc(db, 'master_tyres', tyre.sn), {
        status: 'SPARE',
        sourceType: 'Repaired Tyre',
        condition: 'Repaired',
        updatedAt: now,
      });
      const movId = makeId('MOV');
      batch.set(doc(db, 'tyre_stock_movements', movId), {
        id: movId,
        sn: tyre.sn,
        brand: tyre.brand,
        size: tyre.size,
        movementDate: todayYmd(),
        movementType: 'REPAIR_APPROVED',
        fromStatus: 'REPAIR',
        toStatus: 'SPARE',
        referenceNo: repair.id,
        remarks: `Repair ${repair.repairType} approved for spare installation`,
        createdByUid: actor.uid,
        createdAt: now,
      });
    } else if (updates.repairStatus === 'Rejected to Scrap' && tyre) {
      batch.update(doc(db, 'master_tyres', tyre.sn), {
        status: 'SCRAP',
        condition: 'Repair Rejected',
        updatedAt: now,
      });
      const scrapId = makeId('SCR');
      batch.set(doc(db, 'tyre_scraps', scrapId), {
        id: scrapId,
        sn: tyre.sn,
        brand: tyre.brand,
        size: tyre.size,
        pattern: tyre.pattern,
        lastUnit: tyre.currentUnitNo || '-',
        lastVessel: tyre.currentComponentNo || '-',
        lastPosition: tyre.currentPosCode || '-',
        removeDate: todayYmd(),
        accumulatedLifetimeKm: tyre.accumulatedLifetimeKm || 0,
        treadRemaining: tyre.currentTreadDepth || 0,
        damageClassification: 'Beyond Economic Repair',
        scrapReason: updates.notes || 'Rejected during repair inspection',
        approvalStatus: 'Pending',
        txRemoveId: repair.txRemoveId || '',
        createdByUid: actor.uid,
        createdAt: now,
        updatedAt: now,
      });
    }

    batch.set(doc(db, 'audit_logs', auditId), {
      id: auditId,
      module: 'Tyre Repair',
      action: 'UPDATE_REPAIR',
      entityId: repair.id,
      summary: `Repair ${repair.id} (SN ${repair.sn}) updated to ${updates.repairStatus}`,
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      createdAt: now,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tyre_repairs/${repair.id}`);
  }
}

export async function updateScrapApproval(
  scrap: TyreScrap,
  approvalStatus: 'Approved' | 'Rejected',
  damageClassification: string,
  scrapReason: string,
  photoEvidenceUrl: string,
  actor: UserAccount,
) {
  const now = nowIso();
  const auditId = makeId('AUD');

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'tyre_scraps', scrap.id), {
      approvalStatus,
      approvedBy: actor.displayName,
      damageClassification,
      scrapReason,
      photoEvidenceUrl,
      updatedAt: now,
    });

    if (approvalStatus === 'Rejected') {
      batch.update(doc(db, 'master_tyres', scrap.sn), {
        status: 'INSPECTION',
        updatedAt: now,
      });
    }

    batch.set(doc(db, 'audit_logs', auditId), {
      id: auditId,
      module: 'Tyre Scrap',
      action: `SCRAP_${approvalStatus.toUpperCase()}`,
      entityId: scrap.id,
      summary: `Scrap ${scrap.id} (SN ${scrap.sn}) marked ${approvalStatus} by ${actor.displayName}`,
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      createdAt: now,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tyre_scraps/${scrap.id}`);
  }
}

export async function createTyreInspection(
  input: {
    tyre: MasterTyre;
    inspectionDate: string;
    treadDepthMm: number;
    pressurePsi: number;
    physicalCondition: string;
    wearPattern: string;
    recommendation: string;
    status: TyreInspection['status'];
    notes?: string;
  },
  actor: UserAccount,
) {
  const now = nowIso();
  const inspId = makeId('INS');
  const auditId = makeId('AUD');

  const inspDoc: TyreInspection = {
    id: inspId,
    sn: input.tyre.sn,
    unitNo: input.tyre.currentUnitNo || '',
    componentNo: input.tyre.currentComponentNo || '',
    posCode: input.tyre.currentPosCode || '',
    inspectionDate: input.inspectionDate,
    treadDepthMm: Number(input.treadDepthMm),
    pressurePsi: Number(input.pressurePsi),
    physicalCondition: input.physicalCondition,
    wearPattern: input.wearPattern,
    recommendation: input.recommendation,
    status: input.status,
    inspectorName: actor.displayName,
    notes: input.notes || '',
    createdByUid: actor.uid,
    createdAt: now,
    updatedAt: now,
  };

  const wornPct =
    input.tyre.otd > 0
      ? Math.max(0, Math.min(100, Math.round(((input.tyre.otd - input.treadDepthMm) / input.tyre.otd) * 100)))
      : 0;

  let nextTyreStatus: TyreStatus = input.tyre.status;
  if (input.status === 'Cleared to Spare' && input.tyre.status !== 'RUNNING') {
    nextTyreStatus = 'SPARE';
  } else if (input.status === 'Sent to Repair' && input.tyre.status !== 'RUNNING') {
    nextTyreStatus = 'REPAIR';
  } else if (input.status === 'Sent to Scrap' && input.tyre.status !== 'RUNNING') {
    nextTyreStatus = 'SCRAP';
  }

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'tyre_inspections', inspId), cleanObj(inspDoc));
    batch.update(doc(db, 'master_tyres', input.tyre.sn), {
      currentTreadDepth: Number(input.treadDepthMm),
      pressurePsi: Number(input.pressurePsi),
      wornPct,
      condition: input.physicalCondition,
      status: nextTyreStatus,
      updatedAt: now,
    });

    if (nextTyreStatus === 'REPAIR' && input.tyre.status !== 'REPAIR') {
      const repId = makeId('REP');
      batch.set(doc(db, 'tyre_repairs', repId), {
        id: repId,
        sn: input.tyre.sn,
        brand: input.tyre.brand,
        size: input.tyre.size,
        repairType: input.recommendation || 'Inspection Repair',
        repairDate: input.inspectionDate,
        repairCost: 0,
        repairPic: actor.displayName,
        repairStatus: 'Pending',
        repairLifetimeKm: 0,
        preRepairLifetimeKm: input.tyre.accumulatedLifetimeKm || 0,
        notes: input.notes || 'Escalated from Tyre Inspection',
        createdByUid: actor.uid,
        createdAt: now,
        updatedAt: now,
      });
    } else if (nextTyreStatus === 'SCRAP' && input.tyre.status !== 'SCRAP') {
      const scrapId = makeId('SCR');
      batch.set(doc(db, 'tyre_scraps', scrapId), {
        id: scrapId,
        sn: input.tyre.sn,
        brand: input.tyre.brand,
        size: input.tyre.size,
        pattern: input.tyre.pattern,
        lastUnit: input.tyre.currentUnitNo || '-',
        lastVessel: input.tyre.currentComponentNo || '-',
        lastPosition: input.tyre.currentPosCode || '-',
        removeDate: input.inspectionDate,
        accumulatedLifetimeKm: input.tyre.accumulatedLifetimeKm || 0,
        treadRemaining: Number(input.treadDepthMm),
        damageClassification: input.physicalCondition,
        scrapReason: input.notes || 'Condemned during inspection',
        approvalStatus: 'Pending',
        createdByUid: actor.uid,
        createdAt: now,
        updatedAt: now,
      });
    }

    batch.set(doc(db, 'audit_logs', auditId), {
      id: auditId,
      module: 'Tyre Inspection',
      action: 'CREATE_INSPECTION',
      entityId: inspId,
      summary: `Inspected SN ${input.tyre.sn}: ${input.treadDepthMm}mm · ${input.pressurePsi} PSI · ${input.status}`,
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      createdAt: now,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tyre_inspections/${inspId}`);
  }
}

export async function updateUserRoleAndStatus(
  targetUser: UserAccount,
  role: UserRole,
  status: 'Active' | 'Inactive',
  department: string,
  actor: UserAccount,
) {
  const now = nowIso();
  const auditId = makeId('AUD');
  const normalized = normalizeEmail(targetUser.email);
  const inviteId = emailToDocId(normalized);
  try {
    const inviteSnap = await getDoc(doc(db, 'authorized_emails', inviteId));
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', targetUser.uid), {
      role,
      status,
      department: department.trim().slice(0, 80),
      updatedAt: now,
    });
    if (inviteSnap.exists()) {
      const existingInvite = inviteSnap.data() as AuthorizedEmail;
      batch.set(
        doc(db, 'authorized_emails', inviteId),
        cleanObj({
          ...existingInvite,
          role,
          status,
          department: department.trim().slice(0, 80),
          updatedAt: now,
        }),
      );
    }
    batch.set(doc(db, 'audit_logs', auditId), {
      id: auditId,
      module: 'User Management',
      action: 'UPDATE_USER_ROLE',
      entityId: targetUser.uid,
      summary: `Updated ${targetUser.email} to role ${role} (${status})`,
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      createdAt: now,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUser.uid}`);
  }
}

export async function saveAuthorizedEmail(
  entry: {
    email: string;
    displayName: string;
    role: UserRole;
    status: 'Active' | 'Inactive';
    department?: string;
    notes?: string;
    createdAt?: string;
  },
  existingUsers: UserAccount[],
  actor: UserAccount,
  isUpdate = false,
) {
  const normalized = normalizeEmail(entry.email);
  if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    throw new Error('Format email tidak valid.');
  }
  const id = emailToDocId(normalized);
  const now = nowIso();
  const auditId = makeId('AUD');

  const payload: AuthorizedEmail = cleanObj({
    id,
    email: normalized.slice(0, 200),
    displayName: (entry.displayName.trim() || normalized.split('@')[0]).slice(0, 120),
    role: entry.role,
    status: entry.status,
    department: (entry.department || '').trim().slice(0, 80),
    notes: (entry.notes || '').trim().slice(0, 240),
    createdByUid: actor.uid,
    createdByName: actor.displayName.slice(0, 120),
    createdAt: isUpdate && entry.createdAt ? entry.createdAt : now,
    updatedAt: now,
  });

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'authorized_emails', id), payload);

    // Sync existing logged-in user profile immediately if matched by email
    const matchedUser = existingUsers.find((u) => normalizeEmail(u.email) === normalized);
    if (matchedUser) {
      batch.update(doc(db, 'users', matchedUser.uid), {
        role: entry.role,
        status: entry.status,
        department: (entry.department || matchedUser.department || '').trim().slice(0, 80),
        updatedAt: now,
      });
    }

    batch.set(doc(db, 'audit_logs', auditId), {
      id: auditId,
      module: 'User Management',
      action: isUpdate ? 'UPDATE_AUTHORIZED_EMAIL' : 'ADD_AUTHORIZED_EMAIL',
      entityId: id,
      summary: `${isUpdate ? 'Updated' : 'Added'} allowed email ${normalized} as ${entry.role} (${entry.status})`,
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      createdAt: now,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `authorized_emails/${id}`);
  }
}

export async function deleteAuthorizedEmail(
  entry: AuthorizedEmail,
  existingUsers: UserAccount[],
  actor: UserAccount,
) {
  const now = nowIso();
  const auditId = makeId('AUD');
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'authorized_emails', entry.id));

    // Deactivate matching logged-in user immediately so access is revoked
    const matchedUser = existingUsers.find(
      (u) => normalizeEmail(u.email) === normalizeEmail(entry.email),
    );
    if (matchedUser && normalizeEmail(matchedUser.email) !== normalizeEmail(BOOTSTRAP_ADMIN_EMAIL)) {
      batch.update(doc(db, 'users', matchedUser.uid), {
        status: 'Inactive',
        updatedAt: now,
      });
    }

    batch.set(doc(db, 'audit_logs', auditId), {
      id: auditId,
      module: 'User Management',
      action: 'DELETE_AUTHORIZED_EMAIL',
      entityId: entry.id,
      summary: `Removed allowed email ${entry.email} and revoked active access if registered`,
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      createdAt: now,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `authorized_emails/${entry.id}`);
  }
}

/**
 * Explicit user-triggered starter dataset for mining road-train operations.
 * Never runs automatically on mount.
 */
export async function seedStarterMiningFleet(actor: UserAccount) {
  const now = nowIso();
  const batch = writeBatch(db);

  // Brands
  const brands: MasterBrand[] = [
    { id: 'BRD-BS', name: 'Bridgestone', code: 'BS', country: 'Japan', isActive: true, createdAt: now, updatedAt: now },
    { id: 'BRD-MICH', name: 'Michelin', code: 'MICH', country: 'France', isActive: true, createdAt: now, updatedAt: now },
    { id: 'BRD-GY', name: 'Goodyear', code: 'GY', country: 'USA', isActive: true, createdAt: now, updatedAt: now },
    { id: 'BRD-TRI', name: 'Triangle', code: 'TRI', country: 'China', isActive: true, createdAt: now, updatedAt: now },
  ];
  brands.forEach((b) => batch.set(doc(db, 'master_brands', b.id), b));

  // Sizes
  const sizes: MasterTyreSize[] = [
    { id: 'SZ-1200R24', sizeCode: '12.00R24', rimSize: '8.5-24', nominalOtd: 24, patternDefault: 'M840 / XDY3', plyRating: '20PR', isActive: true, createdAt: now, updatedAt: now },
    { id: 'SZ-385-65R225', sizeCode: '385/65R22.5', rimSize: '11.75x22.5', nominalOtd: 18, patternDefault: 'R168 / XTE3', plyRating: '20PR', isActive: true, createdAt: now, updatedAt: now },
    { id: 'SZ-295-80R225', sizeCode: '295/80R22.5', rimSize: '9.00x22.5', nominalOtd: 21, patternDefault: 'M729 / XZE2', plyRating: '18PR', isActive: true, createdAt: now, updatedAt: now },
  ];
  sizes.forEach((s) => batch.set(doc(db, 'master_tyre_sizes', s.id), s));

  // Units (PM)
  const units: MasterUnit[] = [
    { id: 'PM-PM401', unitNo: 'PM-401', model: 'Volvo FH16 750 Hauler', currentPmKm: 148200, currentHm: 6420, positionsCount: 10, axleConfig: '6x4 (2 Steer + 8 Drive)', status: 'Active', createdAt: now, updatedAt: now },
    { id: 'PM-PM402', unitNo: 'PM-402', model: 'Scania R620 Mining', currentPmKm: 96450, currentHm: 4180, positionsCount: 10, axleConfig: '6x4 (2 Steer + 8 Drive)', status: 'Active', createdAt: now, updatedAt: now },
  ];
  units.forEach((u) => batch.set(doc(db, 'master_units', u.id), u));

  // Vessels (V1, DL, V2)
  const vessels: MasterVessel[] = [
    { id: 'V1-V101', vesselNo: 'V1-101', componentType: 'V1', model: 'Side Tipper 65T', positionsCount: 12, axleConfig: 'Tri-Axle Dual', status: 'Active', createdAt: now, updatedAt: now },
    { id: 'DL-DL201', vesselNo: 'DL-201', componentType: 'DL', model: 'Heavy Converter Dolly', positionsCount: 8, axleConfig: 'Tandem Dual', status: 'Active', createdAt: now, updatedAt: now },
    { id: 'V2-V301', vesselNo: 'V2-301', componentType: 'V2', model: 'Rear Tipper 65T', positionsCount: 12, axleConfig: 'Tri-Axle Dual', status: 'Active', createdAt: now, updatedAt: now },
    { id: 'V1-V102', vesselNo: 'V1-102', componentType: 'V1', model: 'Side Tipper 65T', positionsCount: 12, axleConfig: 'Tri-Axle Dual', status: 'Active', createdAt: now, updatedAt: now },
  ];
  vessels.forEach((v) => batch.set(doc(db, 'master_vessels', v.id), v));

  // Active Sets
  const sets: MasterSet[] = [
    {
      id: 'SET-RT01',
      setCode: 'RT-01',
      pmId: 'PM-PM401',
      pmNo: 'PM-401',
      v1Id: 'V1-V101',
      v1No: 'V1-101',
      dlId: 'DL-DL201',
      dlNo: 'DL-201',
      v2Id: 'V2-V301',
      v2No: 'V2-301',
      totalPositions: 42,
      status: 'Active',
      effectiveDate: '2026-10-01',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'SET-RT02',
      setCode: 'RT-02',
      pmId: 'PM-PM402',
      pmNo: 'PM-402',
      v1Id: 'V1-V102',
      v1No: 'V1-102',
      dlId: '',
      dlNo: '',
      v2Id: '',
      v2No: '',
      totalPositions: 22,
      status: 'Active',
      effectiveDate: '2026-11-01',
      createdAt: now,
      updatedAt: now,
    },
  ];
  sets.forEach((s) => batch.set(doc(db, 'master_sets', s.id), s));

  // Build positions
  const allPositions: MasterPosition[] = [
    ...buildPositionsForComponent('PM-PM401', 'PM-401', 'PM', 10),
    ...buildPositionsForComponent('PM-PM402', 'PM-402', 'PM', 10),
    ...buildPositionsForComponent('V1-V101', 'V1-101', 'V1', 12),
    ...buildPositionsForComponent('DL-DL201', 'DL-201', 'DL', 8),
    ...buildPositionsForComponent('V2-V301', 'V2-301', 'V2', 12),
    ...buildPositionsForComponent('V1-V102', 'V1-102', 'V1', 12),
  ];

  // Sample Running Tyres + New Stock + Spare + Repair + Scrap
  const sampleInstallAssignments = [
    { sn: 'BS26-8801', brand: 'Bridgestone', size: '12.00R24', pattern: 'M840', otd: 24, curOtd: 18, unitNo: 'PM-401', compId: 'PM-PM401', compNo: 'PM-401', compType: 'PM' as ComponentType, posOrder: 1, startKm: 132000, startDate: '2026-10-12' },
    { sn: 'BS26-8802', brand: 'Bridgestone', size: '12.00R24', pattern: 'M840', otd: 24, curOtd: 17.5, unitNo: 'PM-401', compId: 'PM-PM401', compNo: 'PM-401', compType: 'PM' as ComponentType, posOrder: 2, startKm: 132000, startDate: '2026-10-12' },
    { sn: 'MICH-4410', brand: 'Michelin', size: '12.00R24', pattern: 'XDY3', otd: 24, curOtd: 15, unitNo: 'PM-401', compId: 'V1-V101', compNo: 'V1-101', compType: 'V1' as ComponentType, posOrder: 1, startKm: 121500, startDate: '2026-09-20' },
    { sn: 'GY26-5501', brand: 'Goodyear', size: '12.00R24', pattern: 'ORD', otd: 24, curOtd: 14, unitNo: 'PM-401', compId: 'DL-DL201', compNo: 'DL-201', compType: 'DL' as ComponentType, posOrder: 1, startKm: 118000, startDate: '2026-09-05' },
    { sn: 'TRI-9021', brand: 'Triangle', size: '12.00R24', pattern: 'TR698', otd: 24, curOtd: 19, unitNo: 'PM-401', compId: 'V2-V301', compNo: 'V2-301', compType: 'V2' as ComponentType, posOrder: 1, startKm: 136400, startDate: '2026-11-02' },
    { sn: 'MICH-4419', brand: 'Michelin', size: '12.00R24', pattern: 'XDY3', otd: 24, curOtd: 20, unitNo: 'PM-402', compId: 'PM-PM402', compNo: 'PM-402', compType: 'PM' as ComponentType, posOrder: 1, startKm: 85100, startDate: '2026-11-10' },
  ];

  for (const a of sampleInstallAssignments) {
    const pos = allPositions.find((p) => p.componentId === a.compId && p.posOrder === a.posOrder);
    const segId = `SEG-${a.sn}`;
    if (pos) pos.activeTyreSn = a.sn;
    const wornPct = Math.round(((a.otd - a.curOtd) / a.otd) * 100);

    batch.set(doc(db, 'master_tyres', a.sn), {
      sn: a.sn,
      brand: a.brand,
      size: a.size,
      pattern: a.pattern,
      otd: a.otd,
      currentTreadDepth: a.curOtd,
      wornPct,
      rtDr: a.curOtd,
      rtDl: a.curOtd - 0.5,
      pressurePsi: 115,
      status: 'RUNNING',
      sourceType: 'New Tyre',
      condition: 'Good',
      currentUnitNo: a.unitNo,
      currentComponentId: a.compId,
      currentComponentNo: a.compNo,
      currentComponentType: a.compType,
      currentPosCode: `POS ${a.posOrder}`,
      currentSegmentId: segId,
      accumulatedLifetimeKm: 0,
      lastInstallDate: a.startDate,
      lastInstallKm: a.startKm,
      unitCost: 890,
      createdAt: now,
      updatedAt: now,
    });

    batch.set(doc(db, 'tyre_lifetime_segments', segId), {
      id: segId,
      sn: a.sn,
      brand: a.brand,
      size: a.size,
      pattern: a.pattern,
      unitNo: a.unitNo,
      componentId: a.compId,
      componentNo: a.compNo,
      componentType: a.compType,
      posCode: `POS ${a.posOrder}`,
      startDate: a.startDate,
      startKm: a.startKm,
      periodLifetimeKm: 0,
      status: 'ACTIVE',
      isValidMeter: true,
      createdAt: now,
      updatedAt: now,
    });

    batch.set(doc(db, 'tyre_consumptions', `CON-${a.sn}`), {
      id: `CON-${a.sn}`,
      sn: a.sn,
      brand: a.brand,
      size: a.size,
      pattern: a.pattern,
      consumptionDate: a.startDate,
      monthKey: a.startDate.slice(0, 7),
      unitNo: a.unitNo,
      componentNo: a.compNo,
      posCode: `POS ${a.posOrder}`,
      kmAtInstall: a.startKm,
      unitCost: 890,
      createdByUid: actor.uid,
      createdAt: now,
    });
  }

  allPositions.forEach((p) => batch.set(doc(db, 'master_positions', p.id), p));

  // New stock, Spare, Repair, Scrap tyres
  const inventoryTyres: MasterTyre[] = [
    { sn: 'BS26-9901', brand: 'Bridgestone', size: '12.00R24', pattern: 'M840', otd: 24, currentTreadDepth: 24, wornPct: 0, rtDr: 24, rtDl: 24, pressurePsi: 115, status: 'NEW_STOCK', sourceType: 'New Tyre', condition: 'New', accumulatedLifetimeKm: 0, unitCost: 920, receivedDate: '2026-12-01', createdAt: now, updatedAt: now },
    { sn: 'BS26-9902', brand: 'Bridgestone', size: '12.00R24', pattern: 'M840', otd: 24, currentTreadDepth: 24, wornPct: 0, rtDr: 24, rtDl: 24, pressurePsi: 115, status: 'NEW_STOCK', sourceType: 'New Tyre', condition: 'New', accumulatedLifetimeKm: 0, unitCost: 920, receivedDate: '2026-12-01', createdAt: now, updatedAt: now },
    { sn: 'MICH-9910', brand: 'Michelin', size: '385/65R22.5', pattern: 'XTE3', otd: 18, currentTreadDepth: 18, wornPct: 0, rtDr: 18, rtDl: 18, pressurePsi: 120, status: 'NEW_STOCK', sourceType: 'New Tyre', condition: 'New', accumulatedLifetimeKm: 0, unitCost: 980, receivedDate: '2026-12-05', createdAt: now, updatedAt: now },
    { sn: 'GY26-3105', brand: 'Goodyear', size: '12.00R24', pattern: 'ORD', otd: 24, currentTreadDepth: 14, wornPct: 42, rtDr: 14, rtDl: 13.5, pressurePsi: 110, status: 'SPARE', sourceType: 'Spare Tyre', condition: 'Serviceable', accumulatedLifetimeKm: 28400, unitCost: 860, createdAt: now, updatedAt: now },
    { sn: 'TRI-3109', brand: 'Triangle', size: '12.00R24', pattern: 'TR698', otd: 24, currentTreadDepth: 11, wornPct: 54, rtDr: 11, rtDl: 11, pressurePsi: 0, status: 'REPAIR', sourceType: 'Repaired Tyre', condition: 'Sidewall Cut', accumulatedLifetimeKm: 34200, unitCost: 710, createdAt: now, updatedAt: now },
    { sn: 'TRI-1804', brand: 'Triangle', size: '12.00R24', pattern: 'TR698', otd: 24, currentTreadDepth: 2, wornPct: 92, rtDr: 2, rtDl: 2, pressurePsi: 0, status: 'SCRAP', sourceType: 'New Tyre', condition: 'Tread Worn Out', accumulatedLifetimeKm: 61500, unitCost: 710, createdAt: now, updatedAt: now },
  ];
  inventoryTyres.forEach((t) => batch.set(doc(db, 'master_tyres', t.sn), t));

  batch.set(doc(db, 'tyre_receivings', 'RCV-2026-001'), {
    id: 'RCV-2026-001',
    receiveNo: 'GRN-2026-014',
    receiveDate: '2026-12-01',
    supplier: 'Bridgestone Mining Supply',
    poNumber: 'PO-MN-8821',
    brand: 'Bridgestone',
    size: '12.00R24',
    pattern: 'M840',
    otd: 24,
    unitCost: 920,
    qtyReceived: 2,
    serialNumbers: ['BS26-9901', 'BS26-9902'],
    remarks: 'Monthly replenishment batch',
    createdByUid: actor.uid,
    createdByName: actor.displayName,
    createdAt: now,
  });

  batch.set(doc(db, 'tyre_repairs', 'REP-SEED-01'), {
    id: 'REP-SEED-01',
    sn: 'TRI-3109',
    brand: 'Triangle',
    size: '12.00R24',
    repairType: 'Section Patch Repair',
    repairDate: '2026-12-08',
    repairCost: 145,
    repairPic: 'Workshop Vulcanizing Bay 2',
    repairStatus: 'In Progress',
    repairLifetimeKm: 0,
    preRepairLifetimeKm: 34200,
    notes: 'Sidewall minor rock cut repair',
    createdByUid: actor.uid,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'tyre_scraps', 'SCR-SEED-01'), {
    id: 'SCR-SEED-01',
    sn: 'TRI-1804',
    brand: 'Triangle',
    size: '12.00R24',
    pattern: 'TR698',
    lastUnit: 'PM-401',
    lastVessel: 'V1-101',
    lastPosition: 'POS 4',
    lastInstallDate: '2026-05-14',
    removeDate: '2026-12-06',
    accumulatedLifetimeKm: 61500,
    treadRemaining: 2,
    damageClassification: 'Normal Tread Wear Out',
    scrapReason: 'Reached minimum tread depth limit (2mm)',
    approvalStatus: 'Approved',
    approvedBy: actor.displayName,
    createdByUid: actor.uid,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'tyre_lifetime_segments', 'SEG-TRI-1804-CLOSED'), {
    id: 'SEG-TRI-1804-CLOSED',
    sn: 'TRI-1804',
    brand: 'Triangle',
    size: '12.00R24',
    pattern: 'TR698',
    unitNo: 'PM-401',
    componentId: 'V1-V101',
    componentNo: 'V1-101',
    componentType: 'V1',
    posCode: 'POS 4',
    startDate: '2026-05-14',
    startKm: 84000,
    endDate: '2026-12-06',
    endKm: 145500,
    periodLifetimeKm: 61500,
    status: 'CLOSED',
    closeReason: 'Tread Worn Out',
    removeDestination: 'SCRAP',
    isValidMeter: true,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'audit_logs', 'AUD-SEED-01'), {
    id: 'AUD-SEED-01',
    module: 'Master Data',
    action: 'SEED_STARTER_FLEET',
    entityId: 'SET-RT01',
    summary: 'Initialized starter mining haul fleet (PM-401, PM-402, V1-101, DL-201, V2-301, V1-102)',
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    createdAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seed_starter_fleet');
  }
}

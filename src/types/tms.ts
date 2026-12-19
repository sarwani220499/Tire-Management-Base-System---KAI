export type UserRole =
  | 'Super Admin'
  | 'Tyre Engineer'
  | 'Tyre Admin'
  | 'Tyre Mechanic'
  | 'Section Head'
  | 'Group Leader'
  | 'Warehouse'
  | 'Management';

export type TyreStatus =
  | 'NEW_STOCK'
  | 'RUNNING'
  | 'SPARE'
  | 'INSPECTION'
  | 'HOLD'
  | 'RESERVED'
  | 'REPAIR'
  | 'SCRAP'
  | 'TRANSFERRED';

export type ComponentType = 'PM' | 'V1' | 'DL' | 'V2';

export type RemoveDestination = 'SPARE' | 'SCRAP' | 'REPAIR' | 'TRANSFERRED' | 'INSPECTION';

export type InstallSource = 'New Tyre' | 'Spare Tyre' | 'Repaired Tyre' | 'Transferred Tyre';

export type NavSectionId =
  | 'dashboard'
  | 'unit_population'
  | 'change_vessel'
  | 'update_km'
  | 'remove_install'
  | 'tyre_consumable'
  | 'tyre_running'
  | 'tyre_stock'
  | 'tyre_lifetime'
  | 'tyre_scrap'
  | 'tyre_repair'
  | 'tyre_inspection'
  | 'reports'
  | 'master_data'
  | 'user_management';

export interface UserAccount {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  status: 'Active' | 'Inactive';
  department?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AuthorizedEmail {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  status: 'Active' | 'Inactive';
  department?: string;
  notes?: string;
  createdByUid?: string;
  createdByName?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface MasterBrand {
  id: string;
  name: string;
  code: string;
  country?: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface MasterTyreSize {
  id: string;
  sizeCode: string;
  rimSize?: string;
  nominalOtd: number;
  patternDefault?: string;
  plyRating?: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface MasterUnit {
  id: string;
  unitNo: string;
  model?: string;
  currentPmKm: number;
  currentHm?: number;
  positionsCount: number;
  axleConfig?: string;
  status: 'Active' | 'Inactive' | 'Maintenance';
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface MasterVessel {
  id: string;
  vesselNo: string;
  componentType: 'V1' | 'DL' | 'V2';
  model?: string;
  positionsCount: number;
  axleConfig?: string;
  status: 'Active' | 'Inactive' | 'Maintenance';
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface MasterSet {
  id: string;
  setCode: string;
  pmId: string;
  pmNo: string;
  v1Id?: string;
  v1No?: string;
  dlId?: string;
  dlNo?: string;
  v2Id?: string;
  v2No?: string;
  totalPositions: number;
  status: 'Active' | 'Inactive';
  effectiveDate?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface MasterPosition {
  id: string;
  componentId: string;
  componentNo: string;
  componentType: ComponentType;
  posCode: string;
  posOrder: number;
  axleNo?: number;
  side?: 'LH' | 'RH';
  wheelPosition?: 'Single' | 'Outer' | 'Inner';
  activeTyreSn?: string;
  isActive: boolean;
  updatedAt?: string;
}

export interface MasterTyre {
  sn: string;
  brand: string;
  size: string;
  pattern: string;
  otd: number;
  currentTreadDepth?: number;
  wornPct?: number;
  rtDr?: number;
  rtDl?: number;
  pressurePsi?: number;
  status: TyreStatus;
  sourceType?: string;
  condition?: string;
  currentUnitNo?: string;
  currentComponentId?: string;
  currentComponentNo?: string;
  currentComponentType?: string;
  currentPosCode?: string;
  currentSegmentId?: string;
  accumulatedLifetimeKm: number;
  lastInstallDate?: string;
  lastInstallKm?: number;
  unitCost?: number;
  receivedDate?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface TyreReceiving {
  id: string;
  receiveNo: string;
  receiveDate: string;
  supplier?: string;
  poNumber?: string;
  brand: string;
  size: string;
  pattern?: string;
  otd?: number;
  unitCost?: number;
  qtyReceived: number;
  serialNumbers?: string[];
  remarks?: string;
  createdByUid?: string;
  createdByName?: string;
  createdAt?: string;
}

export interface TyreTransaction {
  id: string;
  txDate: string;
  startTime?: string;
  finishTime?: string;
  durHours?: number;
  jobRemarks?: string;
  unitNo: string;
  unitNoSecondary?: string;
  componentId: string;
  componentNo?: string;
  componentType?: string;
  posCode: string;
  hm?: number;
  km: number;
  installSource?: string;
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
  removeDestination?: string;
  segmentClosedId?: string;
  segmentOpenedId?: string;
  periodLifetimeKm?: number;
  createdByUid?: string;
  createdByName?: string;
  createdAt?: string;
}

export interface TyreLifetimeSegment {
  id: string;
  sn: string;
  brand?: string;
  size?: string;
  pattern?: string;
  unitNo: string;
  componentId: string;
  componentNo?: string;
  componentType?: string;
  posCode: string;
  startDate: string;
  startKm: number;
  endDate?: string;
  endKm?: number;
  periodLifetimeKm?: number;
  status: 'ACTIVE' | 'CLOSED';
  closeReason?: string;
  removeDestination?: string;
  txInstallId?: string;
  txRemoveId?: string;
  isValidMeter?: boolean;
  meterFlagNote?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ChangeVessel {
  id: string;
  changeDate: string;
  pmId: string;
  pmNo: string;
  pmKm: number;
  oldV1No?: string;
  newV1No?: string;
  oldDlNo?: string;
  newDlNo?: string;
  oldV2No?: string;
  newV2No?: string;
  reason: string;
  pic: string;
  setId?: string;
  notes?: string;
  createdByUid?: string;
  createdByName?: string;
  createdAt?: string;
}

export interface PmMeterLog {
  id: string;
  pmId: string;
  pmNo: string;
  logDate: string;
  km: number;
  hm?: number;
  source?: string;
  notes?: string;
  createdByUid?: string;
  createdAt?: string;
}

export interface TyreConsumption {
  id: string;
  sn: string;
  brand: string;
  size: string;
  pattern?: string;
  consumptionDate: string;
  monthKey: string;
  unitNo: string;
  componentNo?: string;
  posCode?: string;
  kmAtInstall?: number;
  unitCost?: number;
  txId?: string;
  createdByUid?: string;
  createdAt?: string;
}

export interface TyreStockMovement {
  id: string;
  sn: string;
  brand?: string;
  size?: string;
  movementDate: string;
  movementType: string;
  fromStatus?: string;
  toStatus: string;
  referenceNo?: string;
  unitNo?: string;
  posCode?: string;
  remarks?: string;
  createdByUid?: string;
  createdAt?: string;
}

export interface TyreRepair {
  id: string;
  sn: string;
  brand?: string;
  size?: string;
  repairType: string;
  repairDate: string;
  completionDate?: string;
  repairCost?: number;
  repairPic?: string;
  repairStatus: 'Pending' | 'In Progress' | 'Completed' | 'Approved for Spare' | 'Rejected to Scrap';
  repairLifetimeKm?: number;
  preRepairLifetimeKm?: number;
  notes?: string;
  approvedBy?: string;
  txRemoveId?: string;
  createdByUid?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface TyreScrap {
  id: string;
  sn: string;
  brand?: string;
  size?: string;
  pattern?: string;
  lastUnit?: string;
  lastVessel?: string;
  lastPosition?: string;
  lastInstallDate?: string;
  removeDate: string;
  accumulatedLifetimeKm: number;
  treadRemaining?: number;
  damageClassification: string;
  scrapReason: string;
  photoEvidenceUrl?: string;
  approvalStatus: 'Pending' | 'Approved' | 'Rejected';
  approvedBy?: string;
  txRemoveId?: string;
  createdByUid?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface TyreInspection {
  id: string;
  sn: string;
  unitNo?: string;
  componentNo?: string;
  posCode?: string;
  inspectionDate: string;
  treadDepthMm: number;
  pressurePsi: number;
  physicalCondition: string;
  wearPattern?: string;
  recommendation?: string;
  status: 'Normal' | 'Monitor' | 'Action Required' | 'Cleared to Spare' | 'Sent to Repair' | 'Sent to Scrap';
  inspectorName?: string;
  notes?: string;
  createdByUid?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AuditLog {
  id: string;
  module: string;
  action: string;
  entityId: string;
  summary: string;
  actorUid: string;
  actorEmail?: string;
  actorRole?: string;
  createdAt?: string;
}

export interface TmsDataState {
  users: UserAccount[];
  authorizedEmails: AuthorizedEmail[];
  brands: MasterBrand[];
  sizes: MasterTyreSize[];
  units: MasterUnit[];
  vessels: MasterVessel[];
  sets: MasterSet[];
  positions: MasterPosition[];
  tyres: MasterTyre[];
  receivings: TyreReceiving[];
  transactions: TyreTransaction[];
  segments: TyreLifetimeSegment[];
  changeVessels: ChangeVessel[];
  meterLogs: PmMeterLog[];
  consumptions: TyreConsumption[];
  stockMovements: TyreStockMovement[];
  repairs: TyreRepair[];
  scraps: TyreScrap[];
  inspections: TyreInspection[];
  auditLogs: AuditLog[];
}

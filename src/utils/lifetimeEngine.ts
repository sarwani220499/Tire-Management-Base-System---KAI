import type {
  MasterSet,
  MasterTyre,
  MasterUnit,
  TyreLifetimeSegment,
} from '../types/tms';

export interface ComputedSegment extends TyreLifetimeSegment {
  effectiveEndKm: number;
  computedPeriodKm: number;
  meterAnomaly: boolean;
  anomalyReason?: string;
}

export interface ComputedTyreLifetime {
  sn: string;
  brand: string;
  size: string;
  pattern: string;
  status: string;
  closedLifetimeKm: number;
  activeSegmentKm: number;
  totalAccumulatedKm: number;
  segmentsCount: number;
  hasMeterAnomaly: boolean;
  currentUnitNo?: string;
  currentComponentNo?: string;
  currentComponentType?: string;
  currentPosCode?: string;
}

/**
 * Resolves the Prime Mover KM governing a given component (PM directly, or V1/DL/V2 via active MasterSet).
 */
export function resolveCurrentPmKmForComponent(
  componentId: string,
  componentType: string | undefined,
  unitNo: string,
  units: MasterUnit[],
  sets: MasterSet[],
): { pmKm: number | null; pmNo: string | null } {
  if (componentType === 'PM') {
    const pm = units.find((u) => u.id === componentId || u.unitNo === unitNo);
    return pm ? { pmKm: pm.currentPmKm, pmNo: pm.unitNo } : { pmKm: null, pmNo: null };
  }

  const activeSet = sets.find(
    (s) =>
      s.status === 'Active' &&
      (s.v1Id === componentId || s.dlId === componentId || s.v2Id === componentId),
  );
  if (activeSet) {
    const pm = units.find((u) => u.id === activeSet.pmId || u.unitNo === activeSet.pmNo);
    if (pm) return { pmKm: pm.currentPmKm, pmNo: pm.unitNo };
  }

  const fallbackPm = units.find((u) => u.unitNo === unitNo);
  return fallbackPm
    ? { pmKm: fallbackPm.currentPmKm, pmNo: fallbackPm.unitNo }
    : { pmKm: null, pmNo: null };
}

export function computeSegmentsWithLiveKm(
  segments: TyreLifetimeSegment[],
  units: MasterUnit[],
  sets: MasterSet[],
): ComputedSegment[] {
  return segments.map((seg) => {
    if (seg.status === 'CLOSED') {
      const endKm = seg.endKm ?? seg.startKm;
      const diff = endKm - seg.startKm;
      const meterAnomaly = diff < 0 || seg.isValidMeter === false;
      return {
        ...seg,
        effectiveEndKm: endKm,
        computedPeriodKm: Math.max(0, seg.periodLifetimeKm ?? diff),
        meterAnomaly,
        anomalyReason: meterAnomaly
          ? seg.meterFlagNote || 'End KM is lower than Start KM'
          : undefined,
      };
    }

    const { pmKm } = resolveCurrentPmKmForComponent(
      seg.componentId,
      seg.componentType,
      seg.unitNo,
      units,
      sets,
    );

    if (pmKm === null) {
      return {
        ...seg,
        effectiveEndKm: seg.startKm,
        computedPeriodKm: 0,
        meterAnomaly: true,
        anomalyReason: 'Missing Prime Mover meter baseline',
      };
    }

    const diff = pmKm - seg.startKm;
    if (diff < 0) {
      return {
        ...seg,
        effectiveEndKm: pmKm,
        computedPeriodKm: 0,
        meterAnomaly: true,
        anomalyReason: `Current PM KM (${pmKm.toLocaleString()}) < Start KM (${seg.startKm.toLocaleString()})`,
      };
    }

    return {
      ...seg,
      effectiveEndKm: pmKm,
      computedPeriodKm: diff,
      meterAnomaly: false,
    };
  });
}

export function computeTyreLifetimes(
  tyres: MasterTyre[],
  computedSegments: ComputedSegment[],
): ComputedTyreLifetime[] {
  const segsBySn = new Map<string, ComputedSegment[]>();
  for (const s of computedSegments) {
    const arr = segsBySn.get(s.sn) || [];
    arr.push(s);
    segsBySn.set(s.sn, arr);
  }

  return tyres.map((t) => {
    const segs = segsBySn.get(t.sn) || [];
    const closedLifetimeKm = segs
      .filter((s) => s.status === 'CLOSED')
      .reduce((acc, s) => acc + s.computedPeriodKm, 0);
    const activeSegmentKm = segs
      .filter((s) => s.status === 'ACTIVE')
      .reduce((acc, s) => acc + s.computedPeriodKm, 0);
    const totalFromSegments = closedLifetimeKm + activeSegmentKm;
    const totalAccumulatedKm =
      segs.length > 0 ? totalFromSegments : t.accumulatedLifetimeKm || 0;

    return {
      sn: t.sn,
      brand: t.brand,
      size: t.size,
      pattern: t.pattern,
      status: t.status,
      closedLifetimeKm: segs.length > 0 ? closedLifetimeKm : t.accumulatedLifetimeKm || 0,
      activeSegmentKm,
      totalAccumulatedKm,
      segmentsCount: segs.length,
      hasMeterAnomaly: segs.some((s) => s.meterAnomaly),
      currentUnitNo: t.currentUnitNo,
      currentComponentNo: t.currentComponentNo,
      currentComponentType: t.currentComponentType,
      currentPosCode: t.currentPosCode,
    };
  });
}

export function aggregateLifetimeByKey(
  segments: ComputedSegment[],
  keyFn: (seg: ComputedSegment) => string,
): Array<{ key: string; avgLifetimeKm: number; totalLifetimeKm: number; segments: number }> {
  const map = new Map<string, { total: number; count: number }>();
  for (const seg of segments) {
    if (seg.meterAnomaly) continue;
    const k = keyFn(seg) || 'Unassigned';
    const curr = map.get(k) || { total: 0, count: 0 };
    curr.total += seg.computedPeriodKm;
    curr.count += 1;
    map.set(k, curr);
  }

  return Array.from(map.entries())
    .map(([key, v]) => ({
      key,
      totalLifetimeKm: Math.round(v.total),
      avgLifetimeKm: v.count > 0 ? Math.round(v.total / v.count) : 0,
      segments: v.count,
    }))
    .sort((a, b) => b.avgLifetimeKm - a.avgLifetimeKm);
}

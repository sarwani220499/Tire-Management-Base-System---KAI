import React from 'react';
import { AlertCircle, CheckCircle2, Clock, Wrench, Ban, Package, Search } from 'lucide-react';

export function StatusLabel({ status }: { status: string }) {
  const s = status.toUpperCase();
  let cls = 'text-slate-700';
  let Icon = Clock;

  if (['RUNNING', 'ACTIVE', 'APPROVED', 'APPROVED FOR SPARE', 'NORMAL', 'CLEARED TO SPARE', 'GOOD'].includes(s)) {
    cls = 'text-emerald-700 font-medium';
    Icon = CheckCircle2;
  } else if (['NEW_STOCK', 'SPARE', 'COMPLETED'].includes(s)) {
    cls = 'text-sky-700 font-medium';
    Icon = Package;
  } else if (['REPAIR', 'IN PROGRESS', 'PENDING', 'INSPECTION', 'HOLD', 'MONITOR', 'RESERVED', 'MAINTENANCE'].includes(s)) {
    cls = 'text-amber-700 font-medium';
    Icon = Wrench;
  } else if (['SCRAP', 'REJECTED', 'REJECTED TO SCRAP', 'ACTION REQUIRED', 'INACTIVE', 'SENT TO SCRAP'].includes(s)) {
    cls = 'text-rose-700 font-medium';
    Icon = Ban;
  }

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs whitespace-nowrap ${cls}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{status.replace(/_/g, ' ')}</span>
    </span>
  );
}

export function KpiStatCard({
  label,
  value,
  subtext,
  accent,
}: {
  label: string;
  value: string | number;
  subtext?: string;
  accent?: 'emerald' | 'amber' | 'rose' | 'slate';
}) {
  const valColor =
    accent === 'emerald'
      ? 'text-emerald-700'
      : accent === 'amber'
        ? 'text-amber-700'
        : accent === 'rose'
          ? 'text-rose-700'
          : 'text-slate-900';

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col justify-between gap-1.5">
      <span className="text-xs font-medium text-slate-500">{label}</span>
      <div className={`text-2xl font-semibold font-mono tabular-nums tracking-tight ${valColor}`}>
        {value}
      </div>
      {subtext && <span className="text-xs text-slate-500 truncate">{subtext}</span>}
    </div>
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder = 'Search...',
}: {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="relative">
      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
      />
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-lg p-10 text-center flex flex-col items-center justify-center gap-3">
      <AlertCircle className="w-8 h-8 text-slate-400" />
      <div className="space-y-1 max-w-md">
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        <p className="text-xs text-slate-500 leading-relaxed">{description}</p>
      </div>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-1 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 transition-colors whitespace-nowrap"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

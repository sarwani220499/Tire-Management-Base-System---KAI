import type { NavSectionId, UserRole } from '../types/tms';

export const ALL_ROLES: UserRole[] = [
  'Super Admin',
  'Tyre Engineer',
  'Tyre Admin',
  'Tyre Mechanic',
  'Section Head',
  'Group Leader',
  'Warehouse',
  'Management',
];

export const ROLE_META: Record<
  UserRole,
  { label: string; accessBadge: string; description: string }
> = {
  'Super Admin': {
    label: 'Super Admin',
    accessBadge: 'Akses Penuh',
    description:
      'Kontrol penuh semua menu, edit seluruh data, Master Data, Reports, serta tambah akun email & ubah role.',
  },
  'Tyre Engineer': {
    label: 'Tyre Engineer',
    accessBadge: 'Hanya Lihat',
    description:
      'Hanya melihat Dashboard, Unit Population, Reports, Tyre Lifetime Analysis, dan Tyre Running (tanpa edit).',
  },
  'Tyre Admin': {
    label: 'Tyre Admin',
    accessBadge: 'Edit Operasional',
    description:
      'Edit semua menu kecuali Dashboard, Reports, dan Master Data (hanya lihat). Menu User Management disembunyikan.',
  },
  'Tyre Mechanic': {
    label: 'Tyre Mechanic (Tireman)',
    accessBadge: 'Edit Lapangan',
    description:
      'Hanya akses & edit Remove & Install Tyre, Tyre Stock / Spare, Tyre Inspection, dan Tyre Repair.',
  },
  'Section Head': {
    label: 'Section Head',
    accessBadge: 'Hanya Lihat',
    description:
      'Hanya melihat Dashboard, Tyre Running, Tyre Lifetime Analysis, dan Reports (tanpa edit).',
  },
  'Group Leader': {
    label: 'Group Leader',
    accessBadge: 'Hanya Lihat',
    description:
      'Hanya melihat Dashboard, Tyre Running, Tyre Lifetime Analysis, dan Reports (tanpa edit).',
  },
  Warehouse: {
    label: 'Warehouse (Legacy)',
    accessBadge: 'Stok Gudang',
    description:
      'Kelola Tyre Consumable & Tyre Stock / Spare serta lihat Dashboard, Tyre Repair, dan Reports.',
  },
  Management: {
    label: 'Management (Legacy)',
    accessBadge: 'Hanya Lihat',
    description:
      'Hanya melihat Dashboard, Unit Population, Tyre Running, Tyre Lifetime Analysis, Tyre Scrap, dan Reports.',
  },
};

export const BOOTSTRAP_ADMIN_EMAIL = 'asarwaniabdan@gmail.com';

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function emailToDocId(email: string): string {
  return normalizeEmail(email).replace(/[^a-z0-9_.-]/g, '_');
}

const ROLE_MENU_ACCESS: Record<UserRole, NavSectionId[]> = {
  'Super Admin': [
    'dashboard',
    'unit_population',
    'change_vessel',
    'update_km',
    'remove_install',
    'tyre_consumable',
    'tyre_running',
    'tyre_stock',
    'tyre_lifetime',
    'tyre_scrap',
    'tyre_repair',
    'tyre_inspection',
    'reports',
    'master_data',
    'user_management',
  ],
  'Tyre Engineer': [
    'dashboard',
    'unit_population',
    'tyre_running',
    'tyre_lifetime',
    'reports',
  ],
  'Tyre Admin': [
    'dashboard',
    'unit_population',
    'change_vessel',
    'update_km',
    'remove_install',
    'tyre_consumable',
    'tyre_running',
    'tyre_stock',
    'tyre_lifetime',
    'tyre_scrap',
    'tyre_repair',
    'tyre_inspection',
    'reports',
    'master_data',
  ],
  'Tyre Mechanic': [
    'remove_install',
    'tyre_stock',
    'tyre_repair',
    'tyre_inspection',
  ],
  'Section Head': [
    'dashboard',
    'tyre_running',
    'tyre_lifetime',
    'reports',
  ],
  'Group Leader': [
    'dashboard',
    'tyre_running',
    'tyre_lifetime',
    'reports',
  ],
  Warehouse: [
    'dashboard',
    'tyre_consumable',
    'tyre_stock',
    'tyre_repair',
    'reports',
  ],
  Management: [
    'dashboard',
    'unit_population',
    'tyre_running',
    'tyre_lifetime',
    'tyre_scrap',
    'reports',
  ],
};

export function canAccessSection(role: UserRole, section: NavSectionId): boolean {
  return ROLE_MENU_ACCESS[role]?.includes(section) ?? false;
}

export function canSeedFleet(role: UserRole): boolean {
  return role === 'Super Admin';
}

export function canManageMasterData(role: UserRole): boolean {
  return role === 'Super Admin';
}

export function canManageFleet(role: UserRole): boolean {
  return role === 'Super Admin' || role === 'Tyre Admin';
}

export function canOperateTyres(role: UserRole): boolean {
  return role === 'Super Admin' || role === 'Tyre Admin' || role === 'Tyre Mechanic';
}

export function canManageConsumables(role: UserRole): boolean {
  return role === 'Super Admin' || role === 'Tyre Admin' || role === 'Warehouse';
}

export function canManageStock(role: UserRole): boolean {
  return (
    role === 'Super Admin' ||
    role === 'Tyre Admin' ||
    role === 'Tyre Mechanic' ||
    role === 'Warehouse'
  );
}

export function canApproveEngineering(role: UserRole): boolean {
  return role === 'Super Admin' || role === 'Tyre Admin';
}

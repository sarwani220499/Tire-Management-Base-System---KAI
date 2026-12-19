import type { NavSectionId, UserRole } from '../types/tms';

export const ALL_ROLES: UserRole[] = [
  'Super Admin',
  'Tyre Engineer',
  'Tyre Admin',
  'Tyre Mechanic',
  'Warehouse',
  'Management',
];

export const BOOTSTRAP_ADMIN_EMAIL = 'asarwaniabdan@gmail.com';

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
    'dashboard',
    'unit_population',
    'update_km',
    'remove_install',
    'tyre_running',
    'tyre_stock',
    'tyre_repair',
    'tyre_inspection',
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
    'update_km',
    'tyre_consumable',
    'tyre_running',
    'tyre_lifetime',
    'tyre_scrap',
    'reports',
  ],
};

export function canAccessSection(role: UserRole, section: NavSectionId): boolean {
  return ROLE_MENU_ACCESS[role]?.includes(section) ?? false;
}

export function canManageFleet(role: UserRole): boolean {
  return role === 'Super Admin' || role === 'Tyre Engineer' || role === 'Tyre Admin';
}

export function canOperateTyres(role: UserRole): boolean {
  return (
    role === 'Super Admin' ||
    role === 'Tyre Engineer' ||
    role === 'Tyre Admin' ||
    role === 'Tyre Mechanic'
  );
}

export function canManageStock(role: UserRole): boolean {
  return (
    role === 'Super Admin' ||
    role === 'Tyre Engineer' ||
    role === 'Tyre Admin' ||
    role === 'Warehouse'
  );
}

export function canApproveEngineering(role: UserRole): boolean {
  return role === 'Super Admin' || role === 'Tyre Engineer';
}

import type { ModuleKey, PermissionAction, RoleDefinition, RoleId } from '@/types/domain';

export const ROLES: RoleDefinition[] = [
  {
    id: 'super_admin',
    name: 'Super Admin',
    description: 'Full access across all branches, settings, audit logs and backup/reset controls.',
    badgeColor: 'olive',
  },
  {
    id: 'business_admin',
    name: 'Business Admin',
    description: 'Manages operations, approvals, reports, and business configuration.',
    badgeColor: 'olive',
  },
  {
    id: 'farm_owner',
    name: 'Farm Owner',
    description: 'Oversees herds, breeding, care reviews, sales approvals, and cost reports.',
    badgeColor: 'tan',
  },
  {
    id: 'herd_supervisor',
    name: 'Herd Supervisor',
    description: 'Supervises animal registry, breeding events, care reviews, and transfers.',
    badgeColor: 'info',
  },
  {
    id: 'livestock_recorder',
    name: 'Livestock Recorder',
    description: 'Enters animal profiles, breeding logs, and care/vaccination observations.',
    badgeColor: 'info',
  },
  {
    id: 'stock_clerk',
    name: 'Stock Clerk',
    description: 'Manages feed & supplies inventory, lot receipts, and herd feed issues.',
    badgeColor: 'tan',
  },
  {
    id: 'sales_user',
    name: 'Sales User',
    description: 'Handles transfers, buyer sales, demo invoices, payments, and communications.',
    badgeColor: 'tan',
  },
  {
    id: 'employee',
    name: 'Employee',
    description: 'Read-oriented farm staff view with limited draft entry.',
    badgeColor: 'neutral',
  },
];

export const ROLE_MAP: Record<RoleId, RoleDefinition> = Object.fromEntries(
  ROLES.map((r) => [r.id, r])
) as Record<RoleId, RoleDefinition>;

const ALL_ACTIONS: PermissionAction[] = [
  'view',
  'create',
  'edit',
  'approve',
  'review',
  'archive',
  'export',
  'configure',
];

const ALL_MODULES: ModuleKey[] = [
  'dashboard',
  'animals',
  'breeding',
  'care',
  'feed',
  'sales',
  'costs',
  'reports',
  'assistant',
  'communications',
  'settings',
];

type Matrix = Record<RoleId, Record<ModuleKey, PermissionAction[]>>;

function fullAccess(): Record<ModuleKey, PermissionAction[]> {
  return Object.fromEntries(ALL_MODULES.map((m) => [m, [...ALL_ACTIONS]])) as Record<
    ModuleKey,
    PermissionAction[]
  >;
}

export const PERMISSIONS_MATRIX: Matrix = {
  super_admin: fullAccess(),
  business_admin: fullAccess(),
  farm_owner: {
    dashboard: ['view', 'export'],
    animals: ['view', 'create', 'edit', 'approve', 'review', 'archive', 'export'],
    breeding: ['view', 'create', 'edit', 'approve', 'review', 'archive', 'export'],
    care: ['view', 'create', 'edit', 'approve', 'review', 'archive', 'export'],
    feed: ['view', 'create', 'edit', 'approve', 'review', 'export'],
    sales: ['view', 'create', 'edit', 'approve', 'review', 'archive', 'export'],
    costs: ['view', 'create', 'edit', 'approve', 'review', 'export'],
    reports: ['view', 'export'],
    assistant: ['view'],
    communications: ['view', 'create', 'edit', 'review'],
    settings: ['view', 'configure'],
  },
  herd_supervisor: {
    dashboard: ['view'],
    animals: ['view', 'create', 'edit', 'review', 'export'],
    breeding: ['view', 'create', 'edit', 'approve', 'review', 'export'],
    care: ['view', 'create', 'edit', 'approve', 'review', 'export'],
    feed: ['view', 'create', 'export'],
    sales: ['view', 'create', 'review'],
    costs: ['view'],
    reports: ['view', 'export'],
    assistant: ['view'],
    communications: ['view', 'create', 'edit'],
    settings: ['view'],
  },
  livestock_recorder: {
    dashboard: ['view'],
    animals: ['view', 'create', 'edit'],
    breeding: ['view', 'create', 'edit'],
    care: ['view', 'create', 'edit'],
    feed: ['view'],
    sales: ['view'],
    costs: [],
    reports: ['view'],
    assistant: ['view'],
    communications: ['view', 'create'],
    settings: [],
  },
  stock_clerk: {
    dashboard: ['view'],
    animals: ['view'],
    breeding: [],
    care: ['view'],
    feed: ['view', 'create', 'edit', 'review', 'export'],
    sales: ['view'],
    costs: ['view', 'create'],
    reports: ['view', 'export'],
    assistant: ['view'],
    communications: ['view', 'create'],
    settings: [],
  },
  sales_user: {
    dashboard: ['view'],
    animals: ['view'],
    breeding: [],
    care: [],
    feed: ['view'],
    sales: ['view', 'create', 'edit', 'review', 'export'],
    costs: ['view', 'create'],
    reports: ['view', 'export'],
    assistant: ['view'],
    communications: ['view', 'create', 'edit'],
    settings: [],
  },
  employee: {
    dashboard: ['view'],
    animals: ['view'],
    breeding: ['view'],
    care: ['view', 'create'],
    feed: ['view'],
    sales: ['view'],
    costs: [],
    reports: ['view'],
    assistant: ['view'],
    communications: ['view'],
    settings: [],
  },
};

export function hasPermission(role: RoleId, module: ModuleKey, action: PermissionAction): boolean {
  const allowed = PERMISSIONS_MATRIX[role]?.[module] ?? [];
  return allowed.includes(action);
}

export function canAccessModule(role: RoleId, module: ModuleKey): boolean {
  return hasPermission(role, module, 'view');
}

export function getRoleActorLabel(role: RoleId): string {
  switch (role) {
    case 'super_admin':
      return 'Karthikeyan S. (Super Admin)';
    case 'business_admin':
      return 'Meenakshi R. (Business Admin)';
    case 'farm_owner':
      return 'Senthil Nathan (Farm Owner)';
    case 'herd_supervisor':
      return 'Muruganandam P. (Herd Supervisor)';
    case 'livestock_recorder':
      return 'Anitha K. (Livestock Recorder)';
    case 'stock_clerk':
      return 'Balasubramanian V. (Stock Clerk)';
    case 'sales_user':
      return 'Praveen Kumar (Sales User)';
    case 'employee':
      return 'Kavitha M. (Employee)';
  }
}

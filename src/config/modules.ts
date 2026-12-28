export type ModuleId =
  | 'dashboard'
  | 'products'
  | 'staff'
  | 'qr'
  | 'sales'
  | 'settings'
  | 'history'
  | 'scanner'
  | 'inventory'
  | 'themes'
  | 'udhaar'
  | 'suppliers'
  | 'admin';

export interface AppModuleDefinition {
  id: ModuleId;
  path: string;
  label: string;
  shortDescription: string;
  icon:
    | 'LayoutDashboard'
    | 'Package'
    | 'Users'
    | 'QrCode'
    | 'ShoppingCart'
    | 'Settings'
    | 'History'
    | 'ScanBarcode'
    | 'Boxes'
    | 'Palette'
    | 'BookOpenCheck'
    | 'Truck'
    | 'ShieldCheck';
  group: 'operations' | 'catalog' | 'people' | 'system';
  milestone: number;
  defaultEnabled: boolean;
  adminOnly?: boolean;
}

export const APP_MODULES: AppModuleDefinition[] = [
  {
    id: 'dashboard',
    path: '/',
    label: 'Dashboard',
    shortDescription: 'Real-time sales, inventory, expense, and profit overview from SQLite.',
    icon: 'LayoutDashboard',
    group: 'operations',
    milestone: 12,
    defaultEnabled: true,
  },
  {
    id: 'sales',
    path: '/sales',
    label: 'Sales / POS',
    shortDescription: 'Keyboard-operated point of sale, barcode input, receipts, refunds, and returns.',
    icon: 'ShoppingCart',
    group: 'operations',
    milestone: 6,
    defaultEnabled: true,
  },
  {
    id: 'scanner',
    path: '/scanner',
    label: 'Scanner',
    shortDescription: 'USB keyboard barcode scanner, QR lookup, stock check, and quick POS add.',
    icon: 'ScanBarcode',
    group: 'operations',
    milestone: 8,
    defaultEnabled: true,
  },
  {
    id: 'products',
    path: '/products',
    label: 'Products',
    shortDescription: 'Product catalog, categories, variants, SKU, barcode, pricing, and CSV import/export.',
    icon: 'Package',
    group: 'catalog',
    milestone: 5,
    defaultEnabled: true,
  },
  {
    id: 'inventory',
    path: '/inventory',
    label: 'Stock / Inventory',
    shortDescription: 'Stock overview, adjustments, transfers, low-stock alerts, and valuation.',
    icon: 'Boxes',
    group: 'catalog',
    milestone: 5,
    defaultEnabled: true,
  },
  {
    id: 'qr',
    path: '/qr',
    label: 'QR Codes',
    shortDescription: 'Generate, associate, export, and print QR code labels for products.',
    icon: 'QrCode',
    group: 'catalog',
    milestone: 8,
    defaultEnabled: true,
  },
  {
    id: 'udhaar',
    path: '/udhaar',
    label: 'Udhaar / Credit',
    shortDescription: 'Customer credit accounts, balances, payments received, due dates, and statements.',
    icon: 'BookOpenCheck',
    group: 'people',
    milestone: 7,
    defaultEnabled: true,
  },
  {
    id: 'suppliers',
    path: '/suppliers',
    label: 'Suppliers',
    shortDescription: 'Supplier profiles, purchases, payments, outstanding balances, and statements.',
    icon: 'Truck',
    group: 'people',
    milestone: 7,
    defaultEnabled: true,
  },
  {
    id: 'staff',
    path: '/staff',
    label: 'Staff',
    shortDescription: 'Employees, roles, permissions, account status, and login activity history.',
    icon: 'Users',
    group: 'people',
    milestone: 8,
    defaultEnabled: true,
  },
  {
    id: 'history',
    path: '/history',
    label: 'History & Audit',
    shortDescription: 'Auditable record of sales, product edits, stock movements, and admin actions.',
    icon: 'History',
    group: 'system',
    milestone: 8,
    defaultEnabled: true,
  },
  {
    id: 'themes',
    path: '/themes',
    label: 'Themes',
    shortDescription: 'Light, dark, and system theme preferences with accessible Claymorphism tokens.',
    icon: 'Palette',
    group: 'system',
    milestone: 2,
    defaultEnabled: true,
  },
  {
    id: 'settings',
    path: '/settings',
    label: 'Settings',
    shortDescription: 'Shop profile, currency, tax, receipts, backup/restore, and sync settings.',
    icon: 'Settings',
    group: 'system',
    milestone: 12,
    defaultEnabled: true,
  },
  {
    id: 'admin',
    path: '/admin',
    label: 'Admin Control',
    shortDescription: 'Registered shops, activation keys, terminal limits, revocation, and sync overview.',
    icon: 'ShieldCheck',
    group: 'system',
    milestone: 9,
    defaultEnabled: true,
    adminOnly: true,
  },
];

export const MODULE_GROUPS: Array<{ id: AppModuleDefinition['group']; label: string }> = [
  { id: 'operations', label: 'Operations' },
  { id: 'catalog', label: 'Catalog & Stock' },
  { id: 'people', label: 'Accounts & Team' },
  { id: 'system', label: 'System' },
];

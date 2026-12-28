import {
  LayoutDashboard,
  Package,
  Users,
  QrCode,
  ShoppingCart,
  Settings,
  History,
  ScanBarcode,
  Boxes,
  Palette,
  BookOpenCheck,
  Truck,
  ShieldCheck,
} from 'lucide-react';
import type { AppModuleDefinition } from '@/config/modules';

const ICON_MAP = {
  LayoutDashboard,
  Package,
  Users,
  QrCode,
  ShoppingCart,
  Settings,
  History,
  ScanBarcode,
  Boxes,
  Palette,
  BookOpenCheck,
  Truck,
  ShieldCheck,
} as const;

export function ModuleIcon({
  name,
  className,
}: {
  name: AppModuleDefinition['icon'];
  className?: string;
}) {
  const Icon = ICON_MAP[name];
  return <Icon className={className} aria-hidden="true" />;
}

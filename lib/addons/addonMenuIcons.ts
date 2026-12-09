import type { LucideIcon } from 'lucide-react';
import {
  Boxes,
  Flag,
  Layers,
  Milestone,
  Package,
  PackageCheck,
  Puzzle,
  Rocket,
  Tag,
} from 'lucide-react';

/** Allowlisted Lucide names for `registerMenu({ icon })`. */
export const ADDON_MENU_ICONS: Record<string, LucideIcon> = {
  Boxes,
  Flag,
  Layers,
  Milestone,
  Package,
  PackageCheck,
  Puzzle,
  Rocket,
  Tag,
};

export function resolveAddonMenuIcon(name?: string | null): LucideIcon {
  if (!name) return Puzzle;
  return ADDON_MENU_ICONS[String(name).trim()] || Puzzle;
}

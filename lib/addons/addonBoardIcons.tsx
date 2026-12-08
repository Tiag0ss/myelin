'use client';

import type { LucideIcon } from 'lucide-react';
import {
  Check,
  Copy,
  Download,
  Eye,
  ExternalLink,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Settings,
  Trash2,
  X,
} from 'lucide-react';

/** Allowlisted Lucide icon names for addon table/list row actions. */
export const ADDON_BOARD_ACTION_ICONS: Record<string, LucideIcon> = {
  Check,
  Copy,
  Download,
  Eye,
  ExternalLink,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Settings,
  Trash2,
  X,
  // Aliases
  Edit: Pencil,
  Delete: Trash2,
  View: Eye,
  Open: ExternalLink,
};

export type AddonBoardActionDisplay = 'icon' | 'text' | 'both';

export type AddonBoardRowActionDef = {
  id: string;
  /** Accessible name; also used as tooltip. Shown when display is text/both. */
  label: string;
  /** Lucide name from ADDON_BOARD_ACTION_ICONS (e.g. Pencil, Trash2, Eye). */
  icon?: string;
  variant?: 'primary' | 'secondary' | 'danger';
  /** Default: icon if `icon` set, else text. */
  display?: AddonBoardActionDisplay;
  disabled?: boolean;
};

export function resolveAddonBoardActionIcon(name?: string): LucideIcon | null {
  if (!name) return null;
  return ADDON_BOARD_ACTION_ICONS[name] || null;
}

export function resolveAddonBoardActionDisplay(
  action: AddonBoardRowActionDef
): AddonBoardActionDisplay {
  if (action.display) return action.display;
  return action.icon && resolveAddonBoardActionIcon(action.icon) ? 'icon' : 'text';
}

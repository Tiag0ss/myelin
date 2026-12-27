'use client';

import { Tabs } from '@tiag0ss/tsui';

export type PageTab = {
  id: string;
  label: string;
  href?: string;
  disabled?: boolean;
};

type PageTabsProps = {
  tabs: PageTab[];
  activeId: string;
  onChange?: (id: string) => void;
};

/** Screen-level top tabs for the new AppShell (not left asides). */
export default function PageTabs({ tabs, activeId, onChange }: PageTabsProps) {
  return <Tabs tabs={tabs} value={activeId} onChange={onChange} />;
}

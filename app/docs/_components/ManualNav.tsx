'use client';

import Link from 'next/link';
import { useLayoutEffect, useRef } from 'react';
import { nextSidebarScrollTop, noteHref, type ManualNavGroup } from '@/lib/docs/manualCatalog';

const NAV_SCROLL_KEY = 'myelin.docs.navScroll';

type Props = {
  groups: ManualNavGroup[];
  activeSlug: string;
};

export default function ManualNav({ groups, activeSlug }: Props) {
  const navRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const scroller = nav.closest('[data-docs-nav-scroll]');
    if (!(scroller instanceof HTMLElement)) return;

    const saved = sessionStorage.getItem(NAV_SCROLL_KEY);
    if (saved) {
      const parsed = Number(saved);
      if (Number.isFinite(parsed)) scroller.scrollTop = parsed;
    }

    const active = nav.querySelector<HTMLElement>('[data-active="true"]');
    if (active) {
      const container = scroller.getBoundingClientRect();
      const item = active.getBoundingClientRect();
      scroller.scrollTop = nextSidebarScrollTop({
        scrollTop: scroller.scrollTop,
        containerTop: container.top,
        containerBottom: container.bottom,
        itemTop: item.top,
        itemBottom: item.bottom,
      });
    }

    const persist = () => {
      sessionStorage.setItem(NAV_SCROLL_KEY, String(scroller.scrollTop));
    };
    persist();
    scroller.addEventListener('scroll', persist);
    return () => scroller.removeEventListener('scroll', persist);
  }, [activeSlug]);

  return (
    <nav ref={navRef} className="space-y-4" aria-label="Manual contents">
      {groups.map((group) => (
        <div key={group.id}>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            {group.label}
          </p>
          <div className="space-y-1">
            {group.notes.map((note) => {
              const active = note.slug === activeSlug;
              return (
                <Link
                  key={note.slug}
                  href={noteHref(note.slug)}
                  data-active={active ? 'true' : undefined}
                  aria-current={active ? 'page' : undefined}
                  className={`block rounded-lg px-3 py-2 text-sm no-underline transition-colors ${
                    active
                      ? 'bg-blue-100 font-medium text-blue-800 dark:bg-blue-900/40 dark:text-blue-200'
                      : 'bg-gray-50 text-blue-700 hover:bg-blue-50 dark:bg-gray-700/50 dark:text-blue-300 dark:hover:bg-blue-900/20'
                  }`}
                >
                  {note.title}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

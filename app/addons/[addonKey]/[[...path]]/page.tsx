'use client';

import { useEffect, useRef, useState, Suspense } from 'react';
import { useParams } from 'next/navigation';
import PageLoadingSkeleton from '@/components/PageLoadingSkeleton';
import AddonPageChrome from '@/components/addons/AddonPageChrome';
import { getPage, subscribeRegistryAndCatchUp } from '@/lib/addons/contributionRegistry';
import { getAddonHostContext } from '@/lib/addons/host';
import { runWithAddonKey } from '@/lib/addons/apiClient';

function AddonPageContent() {
  const params = useParams();
  const addonKey = String(params?.addonKey || '');
  const pathParts = params?.path;
  const subPath = Array.isArray(pathParts) ? pathParts.join('/') : pathParts ? String(pathParts) : '';
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [, bump] = useState(0);

  useEffect(() => subscribeRegistryAndCatchUp(() => bump((n) => n + 1)), []);

  const page = getPage(addonKey, subPath);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    el.innerHTML = '';
    if (!page) return;
    let cleanup: void | (() => void);
    try {
      cleanup = runWithAddonKey(page.addonKey, () => page.render(el, getAddonHostContext()));
    } catch (error) {
      console.error('[MyelinAddon] page render failed', error);
      el.textContent = 'This addon page failed to render.';
    }
    return () => {
      if (typeof cleanup === 'function') {
        try {
          cleanup();
        } catch {
          // ignore
        }
      }
    };
  }, [page, bump]);

  if (!page) {
    return (
      <div className="w-full p-6 space-y-3">
        <AddonPageChrome target="addons.host" />
        <h1 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">Addon page</h1>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          No page registered for <code>/addons/{addonKey}{subPath ? `/${subPath}` : ''}</code>. Enable the addon or reload
          in Administration → Addons.
        </p>
      </div>
    );
  }

  return (
    <div className="w-full p-4 sm:p-6 space-y-3">
      <AddonPageChrome target="addons.host" />
      <h1 className="text-xl font-semibold text-gray-900 dark:text-white mb-4">{page.title}</h1>
      <div ref={hostRef} className="w-full" />
    </div>
  );
}

export default function AddonHostPage() {
  return (
    <Suspense fallback={<PageLoadingSkeleton />}>
      <AddonPageContent />
    </Suspense>
  );
}

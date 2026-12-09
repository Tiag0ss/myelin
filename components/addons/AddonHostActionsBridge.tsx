'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { bindAddonHostActions } from '@/lib/addons/hostActions';

type OverlayState = {
  id: number;
  title: string;
  kind: 'modal' | 'drawer';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  render: (el: HTMLElement) => void | (() => void);
};

const sizeClass: Record<string, string> = {
  sm: 'max-w-md',
  md: 'max-w-xl',
  lg: 'max-w-3xl',
  xl: 'max-w-5xl',
};

/**
 * Binds MyelinAddon.navigate / open* / ui.modal|drawer to Next.js + host overlays.
 */
export default function AddonHostActionsBridge() {
  const router = useRouter();
  const [overlay, setOverlay] = useState<OverlayState | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const idRef = useRef(0);

  useEffect(() => {
    bindAddonHostActions({
      navigate: (path) => router.push(path),
      // Open TaskDetailModal in-place (AppChromeTools listens) — avoid leaving addon pages.
      openTask: (taskId) => {
        const id = Number(taskId);
        if (!Number.isFinite(id) || id <= 0) return;
        window.dispatchEvent(new CustomEvent('myelin-open-task', { detail: { taskId: id } }));
      },
      openTicket: (ticketId) => router.push(`/tickets/${Number(ticketId)}`),
      openProject: (projectId) => router.push(`/projects/${Number(projectId)}`),
      modal: (opts) => {
        const id = ++idRef.current;
        setOverlay({ id, title: opts.title, kind: 'modal', size: opts.size, render: opts.render });
        return {
          close: () => setOverlay((cur) => (cur?.id === id ? null : cur)),
        };
      },
      drawer: (opts) => {
        const id = ++idRef.current;
        setOverlay({ id, title: opts.title, kind: 'drawer', size: opts.size, render: opts.render });
        return {
          close: () => setOverlay((cur) => (cur?.id === id ? null : cur)),
        };
      },
    });
  }, [router]);

  useEffect(() => {
    cleanupRef.current?.();
    cleanupRef.current = null;
    if (!overlay || !bodyRef.current) return;
    bodyRef.current.innerHTML = '';
    try {
      const maybe = overlay.render(bodyRef.current);
      if (typeof maybe === 'function') cleanupRef.current = maybe;
    } catch (error) {
      console.error('[MyelinAddon] overlay render failed', error);
    }
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, [overlay]);

  if (!overlay) return null;

  const close = () => setOverlay(null);
  const panelWidth = sizeClass[overlay.size || 'md'] || sizeClass.md;

  if (overlay.kind === 'drawer') {
    return (
      <div className="fixed inset-0 z-[200] flex justify-end">
        <button type="button" className="absolute inset-0 bg-black/40" aria-label="Close" onClick={close} />
        <div
          className={`relative h-full w-full ${panelWidth} bg-white dark:bg-gray-800 shadow-xl border-l border-gray-200 dark:border-gray-700 flex flex-col`}
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-gray-700">
            <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">{overlay.title}</h2>
            <button
              type="button"
              className="text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 text-xl leading-none"
              onClick={close}
            >
              ×
            </button>
          </div>
          <div ref={bodyRef} className="flex-1 overflow-y-auto p-4" />
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
      <button type="button" className="absolute inset-0 bg-black/40" aria-label="Close" onClick={close} />
      <div
        className={`relative w-full ${panelWidth} max-h-[90vh] overflow-hidden rounded-xl bg-white dark:bg-gray-800 shadow-xl border border-gray-200 dark:border-gray-700 flex flex-col`}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-gray-700">
          <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">{overlay.title}</h2>
          <button
            type="button"
            className="text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 text-xl leading-none"
            onClick={close}
          >
            ×
          </button>
        </div>
        <div ref={bodyRef} className="flex-1 overflow-y-auto p-4" />
      </div>
    </div>
  );
}

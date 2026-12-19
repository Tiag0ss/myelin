'use client';

import { useEffect, useRef } from 'react';

type Props = {
  html: string;
};

function nextMermaidId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `manual-mermaid-${crypto.randomUUID()}`;
  }
  return `manual-mermaid-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export default function ManualArticle({ html }: Props) {
  const articleRef = useRef<HTMLElement>(null);

  // Re-run after every commit: clicking the already-selected docs link refreshes
  // the RSC payload, React restores the original HTML, and `html` stays unchanged.
  useEffect(() => {
    const root = articleRef.current;
    if (!root) return;

    const blocks = Array.from(root.querySelectorAll('pre > code.language-mermaid'));
    if (blocks.length === 0) return;

    let cancelled = false;

    const renderDiagrams = async () => {
      const mermaid = (await import('mermaid')).default;
      const dark = document.documentElement.classList.contains('dark');
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        theme: dark ? 'dark' : 'default',
      });

      for (const code of blocks) {
        if (cancelled) return;
        const pre = code.parentElement;
        if (!pre || !pre.isConnected) continue;
        const source = code.textContent || '';
        try {
          const { svg } = await mermaid.render(nextMermaidId(), source);
          if (cancelled) return;
          if (!pre.isConnected) continue;
          const wrap = document.createElement('div');
          wrap.className = 'manual-mermaid my-4 overflow-x-auto';
          wrap.innerHTML = svg;
          pre.replaceWith(wrap);
        } catch {
          // Keep the fenced source when a diagram cannot be rendered.
        }
      }
    };

    void renderDiagrams();
    return () => {
      cancelled = true;
    };
  });

  return (
    <article
      ref={articleRef}
      className="prose prose-sm dark:prose-invert max-w-none prose-img:rounded-lg prose-img:border prose-img:border-gray-200 dark:prose-img:border-gray-700 prose-a:text-blue-700 dark:prose-a:text-blue-300"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

'use client';

import type { ReactNode } from 'react';
import { ThemeProvider } from '@tiag0ss/tsui';

export function AppProviders({ children }: { children: ReactNode }) {
  return <ThemeProvider>{children}</ThemeProvider>;
}

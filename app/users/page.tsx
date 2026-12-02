'use client';

/* Migrated into AppShell — Navbar removed; chrome from AuthenticatedAppGate */
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import PageLoadingSkeleton from '@/components/PageLoadingSkeleton';
import AddonPageChrome from '@/components/addons/AddonPageChrome';

export default function UsersPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/administration');
  }, [router]);

  return (
    <>
      <AddonPageChrome target="users.page" className="mb-2" />
      <PageLoadingSkeleton />
    </>
  );
}
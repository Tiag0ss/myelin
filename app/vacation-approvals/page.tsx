'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import PageLoadingSkeleton from '@/components/PageLoadingSkeleton';
import AddonPageChrome from '@/components/addons/AddonPageChrome';

export default function VacationApprovalsRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/approvals?tab=vacations');
  }, [router]);

  return (
    <>
      <AddonPageChrome target="vacation-approvals.page" className="mb-2" />
      <PageLoadingSkeleton />
    </>
  );
}
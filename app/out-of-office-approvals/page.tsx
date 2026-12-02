'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import PageLoadingSkeleton from '@/components/PageLoadingSkeleton';
import AddonPageChrome from '@/components/addons/AddonPageChrome';

export default function OutOfOfficeApprovalsRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/approvals?tab=out-of-office');
  }, [router]);

  return (
    <>
      <AddonPageChrome target="out-of-office-approvals.page" className="mb-2" />
      <PageLoadingSkeleton />
    </>
  );
}
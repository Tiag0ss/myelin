'use client';

import { Badge } from '@tiag0ss/tsui';

interface ApprovalStatusBadgeProps {
  status?: string;
  variant?: 'rounded' | 'pill';
}

const normalizeStatus = (status?: string): 'approved' | 'rejected' | 'pending' => {
  switch (status?.toLowerCase()) {
    case 'approved':
      return 'approved';
    case 'rejected':
      return 'rejected';
    default:
      return 'pending';
  }
};

const COLORS = {
  approved: '#16a34a',
  rejected: '#dc2626',
  pending: '#ca8a04',
} as const;

const LABELS = {
  approved: '✓ Approved',
  rejected: '✗ Rejected',
  pending: '⏳ Pending',
} as const;

export default function ApprovalStatusBadge({ status, variant = 'rounded' }: ApprovalStatusBadgeProps) {
  const normalized = normalizeStatus(status);
  const shapeClass = variant === 'pill' ? 'rounded-full font-semibold' : 'rounded font-medium';

  return (
    <Badge color={COLORS[normalized]} className={`inline-flex items-center px-2 py-0.5 text-xs ${shapeClass}`}>
      {LABELS[normalized]}
    </Badge>
  );
}

'use client';

import { SegmentedTagBadge as TsuiSegmentedTagBadge } from '@tiag0ss/tsui';
import { useColorVision } from '@/hooks/useColorVision';

interface SegmentedTagBadgeProps {
  name: string;
  color?: string | null;
  size?: 'xs' | 'sm';
  className?: string;
}

export default function SegmentedTagBadge({
  name,
  color,
  size = 'xs',
  className = '',
}: SegmentedTagBadgeProps) {
  const { mapColor } = useColorVision();
  const mapped = color ? mapColor(color) : undefined;

  return (
    <span className={`${size === 'sm' ? 'text-xs' : 'text-[11px]'} ${className}`.trim()}>
      <TsuiSegmentedTagBadge name={name} color={mapped} />
    </span>
  );
}

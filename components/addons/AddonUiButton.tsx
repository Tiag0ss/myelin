'use client';

import { Badge, Button } from '@tiag0ss/tsui';

export function AddonUiButton({
  label,
  variant,
  className,
  onClick,
}: {
  label: string;
  variant?: 'primary' | 'secondary' | 'danger';
  className?: string;
  onClick?: () => void;
}) {
  return (
    <Button type="button" variant={variant || 'primary'} className={className} onClick={onClick}>
      {label}
    </Button>
  );
}

export function AddonUiBadge({
  label,
  variant,
}: {
  label: string;
  variant?: 'primary' | 'secondary' | 'danger';
}) {
  const color =
    variant === 'danger' ? '#dc2626' : variant === 'secondary' ? '#6b7280' : '#2563eb';
  return <Badge color={color}>{label}</Badge>;
}

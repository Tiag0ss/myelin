'use client';


import { useI18n } from '@/lib/i18n/provider';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Banner, Button, FloatLabel, Stack, TextBox } from '@tiag0ss/tsui';
import { authApi } from '@/lib/api/auth';
import { useToast } from '@/contexts/ToastContext';
import { getApiUrl } from '@/lib/api/config';
import AuthShell, { authLinkClass } from '@/components/AuthShell';

export default function ForgotPasswordPage() {
  const { t } = useI18n();

  const { showToast } = useToast();
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [companyName, setCompanyName] = useState('Myelin');
  const [companyLogoUrl, setCompanyLogoUrl] = useState('');

  useEffect(() => {
    const loadBranding = async () => {
      try {
        const response = await fetch(`${getApiUrl()}/api/system-settings/public`);
        if (response.ok) {
          const data = await response.json();
          setCompanyName(data.companyName || 'Myelin');
          setCompanyLogoUrl(data.companyLogoUrl || '');
        }
      } catch {
        // Keep defaults.
      }
    };
    void loadBranding();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setIsLoading(true);

    try {
      const result = await authApi.forgotPassword(email);
      const successMessage = result.message || t('auth.forgotSent');
      setMessage(successMessage);
      showToast({
        type: 'success',
        title: t('lit.resetLinkSent'),
        message: successMessage,
      });
      setEmail('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('lit.failedToRequestPasswordReset'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthShell
      title={t('auth.forgotTitle')}
      description={t('auth.forgotHint')}
      companyName={companyName}
      companyLogoUrl={companyLogoUrl}
      footer={
        <Link href="/login" className={authLinkClass}>
          {t('auth.backSignIn')}
        </Link>
      }
    >
      {error && (
        <div className="mb-3">
          <Banner tone="error">{error}</Banner>
        </div>
      )}

      {message && (
        <div className="mb-3">
          <Banner tone="success">{message}</Banner>
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <Stack gap={3}>
          <FloatLabel label={t('auth.email')} htmlFor="email">
            <TextBox
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder=" "
            />
          </FloatLabel>

          <Button type="submit" variant="primary" loading={isLoading} className="w-full">
            {isLoading ? t('auth.sending') : t('auth.sendReset')}
          </Button>
        </Stack>
      </form>
    </AuthShell>
  );
}

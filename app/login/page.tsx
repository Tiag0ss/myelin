'use client';


import { useI18n } from '@/lib/i18n/provider';
import { getApiUrl } from '@/lib/api/config';

import { useState, useEffect, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Banner, Button, FloatLabel, Stack, TextBox } from '@tiag0ss/tsui';
import { useAuth } from '@/contexts/AuthContext';
import { prepareAuthEncryptionSession } from '@/lib/api/auth';
import PasswordInput, { clearPasswordInput, readPasswordInput } from '@/components/PasswordInput';
import AuthShell, { authLinkClass } from '@/components/AuthShell';

function AuthPageLoading() {
  const { t } = useI18n();
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--pm-bg)]">
      <div className="text-sm text-[var(--pm-muted)]">{t('common.loading')}</div>
    </div>
  );
}

function LoginPageInner() {
  const { t } = useI18n();

  const [step, setStep] = useState<'identity' | 'password'>('identity');
  const [username, setUsername] = useState('');
  const passwordRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [allowPublicRegistration, setAllowPublicRegistration] = useState(false);
  const [registrationType, setRegistrationType] = useState<'internal' | 'customer'>('internal');
  const [companyName, setCompanyName] = useState('Myelin');
  const [companyLogoUrl, setCompanyLogoUrl] = useState('');
  const { login } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    checkInstallStatus();
    checkRegistrationSettings();
    prepareAuthEncryptionSession().catch(() => {
      // Encryption session is best-effort before submit.
    });
  }, []);

  const checkInstallStatus = async () => {
    try {
      const response = await fetch(`${getApiUrl()}/api/install/check`);
      if (response.ok) {
        const data = await response.json();
        if (data.needsInstall) {
          router.replace('/install');
          return;
        }
      }
    } catch {
      // Ignore install probe failures on login.
    }
  };

  const checkRegistrationSettings = async () => {
    try {
      const response = await fetch(`${getApiUrl()}/api/system-settings/public`);

      if (response.ok) {
        const data = await response.json();
        setAllowPublicRegistration(data.allowPublicRegistration === true);
        setRegistrationType(data.publicRegistrationType || 'internal');
        setCompanyName(data.companyName || 'Myelin');
        setCompanyLogoUrl(data.companyLogoUrl || '');
      }
    } catch {
      // Keep defaults when public settings are unavailable.
    }
  };

  const handleContinue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim()) {
      setError(t('lit.enterYourUsernameOrEmail'));
      return;
    }
    setError('');
    setStep('password');
  };

  const handleBackToIdentity = () => {
    clearPasswordInput(passwordRef);
    setError('');
    setStep('identity');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      await login({ username, password: readPasswordInput(passwordRef) });
      clearPasswordInput(passwordRef);
      const returnUrl = searchParams.get('returnUrl');
      if (returnUrl && returnUrl.startsWith('/')) {
        router.push(returnUrl);
      } else {
        router.push('/dashboard');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('lit.loginFailedPleaseTryAgain'));
    } finally {
      setIsLoading(false);
    }
  };

  const identityStep = step === 'identity';

  return (
    <AuthShell
      title={identityStep ? t('auth.loginTitle') : t('auth.password')}
      description={identityStep ? t('auth.loginSubtitle') : username}
      companyName={companyName}
      companyLogoUrl={companyLogoUrl}
      footer={
        identityStep && allowPublicRegistration ? (
          <p>
            {registrationType === 'customer'
              ? t('lit.needCustomerAccess')
              : t('lit.dontHaveAnAccount')}{' '}
            <Link href="/register" className={`${authLinkClass} font-medium`}>
              {registrationType === 'customer' ? t('lit.registerAsCustomer') : t('auth.createAccount')}
            </Link>
          </p>
        ) : null
      }
    >
      {error && (
        <div className="mb-3">
          <Banner tone="error">{error}</Banner>
        </div>
      )}

      {identityStep ? (
        <form onSubmit={handleContinue}>
          <Stack gap={3}>
            <FloatLabel label={t('auth.usernameOrEmail')} htmlFor="username">
              <TextBox
                id="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                autoComplete="username"
                placeholder=" "
              />
            </FloatLabel>
            <Button type="submit" variant="primary" className="w-full">
              {t('lit.continue')}
            </Button>
          </Stack>
        </form>
      ) : (
        <form onSubmit={handleSubmit}>
          <Stack gap={3}>
            <FloatLabel label={t('auth.password')} htmlFor="password">
              <PasswordInput
                ref={passwordRef}
                id="password"
                name="password"
                required
                autoFocus
                autoComplete="current-password"
                placeholder=" "
              />
            </FloatLabel>
            <div className="text-right">
              <Link href="/forgot-password" className={`text-xs ${authLinkClass}`}>
                {t('auth.forgotPassword')}
              </Link>
            </div>
            <Button type="submit" variant="primary" loading={isLoading} className="w-full">
              {isLoading ? t('auth.signingIn') : t('auth.signIn')}
            </Button>
            <Button type="button" variant="ghost" className="w-full" onClick={handleBackToIdentity}>
              {t('common.back')}
            </Button>
          </Stack>
        </form>
      )}
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<AuthPageLoading />}>
      <LoginPageInner />
    </Suspense>
  );
}

'use client';


import { useI18n } from '@/lib/i18n/provider';
import { getApiUrl } from '@/lib/api/config';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Banner, Button, FloatLabel, Stepper, TextArea, TextBox } from '@tiag0ss/tsui';
import PasswordInput, { clearPasswordInput, readPasswordInput } from '@/components/PasswordInput';
import AuthShell from '@/components/AuthShell';

const API_URL = getApiUrl();

export default function InstallPage() {
  const { t } = useI18n();

  const router = useRouter();
  const [step, setStep] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmPasswordRef = useRef<HTMLInputElement>(null);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');

  const [organizationName, setOrganizationName] = useState('');
  const [organizationAbbreviation, setOrganizationAbbreviation] = useState('');
  const [organizationDescription, setOrganizationDescription] = useState('');

  useEffect(() => {
    checkInstallStatus();
  }, []);

  const checkInstallStatus = async () => {
    try {
      const response = await fetch(`${API_URL}/api/install/check`);
      if (response.ok) {
        const data = await response.json();
        if (!data.needsInstall) {
          router.replace('/login');
          return;
        }
      }
    } catch {
      // Show wizard if probe fails.
    } finally {
      setIsLoading(false);
    }
  };

  const validateStep1 = (): boolean => {
    if (!username.trim()) {
      setError(t('lit.usernameIsRequired'));
      return false;
    }
    if (!email.trim()) {
      setError(t('lit.emailIsRequired'));
      return false;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      setError(t('lit.invalidEmailFormat'));
      return false;
    }
    const password = readPasswordInput(passwordRef);
    const confirmPassword = readPasswordInput(confirmPasswordRef);
    if (!password) {
      setError(t('lit.passwordIsRequired'));
      return false;
    }
    if (password.length < 6) {
      setError(t('lit.passwordMustBeAtLeast6Characters'));
      return false;
    }
    if (password !== confirmPassword) {
      setError(t('auth.passwordsMismatch'));
      return false;
    }
    return true;
  };

  const validateStep2 = (): boolean => {
    if (!organizationName.trim()) {
      setError(t('lit.organizationNameIsRequired'));
      return false;
    }
    if (organizationAbbreviation && organizationAbbreviation.length > 10) {
      setError(t('lit.abbreviationMustBe10CharactersOrLess'));
      return false;
    }
    return true;
  };

  const handleNextStep = () => {
    setError('');
    if (step === 1 && validateStep1()) {
      setStep(2);
    }
  };

  const handlePrevStep = () => {
    setError('');
    setStep(1);
  };

  const handleSubmit = async () => {
    setError('');
    if (!validateStep2()) return;

    setIsSubmitting(true);

    try {
      const response = await fetch(`${API_URL}/api/install/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim(),
          email: email.trim(),
          password: readPasswordInput(passwordRef),
          firstName: firstName.trim() || undefined,
          lastName: lastName.trim() || undefined,
          organizationName: organizationName.trim(),
          organizationAbbreviation: organizationAbbreviation.trim() || undefined,
          organizationDescription: organizationDescription.trim() || undefined,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        let errorMessage = data.message || t('lit.setupFailed');
        if (data.error?.sqlMessage) {
          errorMessage += `\n${t('lit.databaseError')}: ${data.error.sqlMessage}`;
        } else if (data.error?.details) {
          errorMessage += `\n${t('common.details')}: ${data.error.details}`;
        }
        throw new Error(errorMessage);
      }

      if (data.token && data.user) {
        localStorage.setItem('authToken', data.token);
        localStorage.setItem('authUser', JSON.stringify(data.user));
      }
      clearPasswordInput(passwordRef);
      clearPasswordInput(confirmPasswordRef);

      window.location.href = '/dashboard';
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('lit.anErrorOccurredDuringSetup'));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--pm-bg)]">
        <div className="text-sm text-[var(--pm-muted)]">{t('lit.checkingSystemStatus')}</div>
      </div>
    );
  }

  return (
    <AuthShell
      title={t('lit.systemSetup')}
      description={t('lit.welcomeConfigureTheAdministratorAccountAndPrimaryOrganization')}
      companyName="Myelin"
      maxWidthClassName="max-w-lg"
      footer={
        <p>{t('lit.thisSetupWizardOnlyAppearsWhenNoUsersExistInTheSystem')}</p>
      }
    >
      <div className="mb-4">
        <Stepper
          steps={[
            { id: 'admin', label: t('nav.sectionAdmin') },
            { id: 'org', label: t('common.organization') },
          ]}
          activeStep={step - 1}
          linear
        />
      </div>

      {error && (
        <div className="mb-3 whitespace-pre-wrap">
          <Banner tone="error">{error}</Banner>
        </div>
      )}

      <div className={step === 1 ? 'space-y-3' : 'hidden'}>
          <p className="text-xs text-[var(--pm-muted)]">
            {t('lit.createTheMainAdministratorAccountWithFullSystemAccess')}
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FloatLabel label={t('lit.firstName')} htmlFor="install-first-name">
              <TextBox
                id="install-first-name"
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder=" "
              />
            </FloatLabel>
            <FloatLabel label={t('lit.lastName')} htmlFor="install-last-name">
              <TextBox
                id="install-last-name"
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder=" "
              />
            </FloatLabel>
          </div>

          <FloatLabel label={t('auth.username')} htmlFor="install-username">
            <TextBox
              id="install-username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder=" "
              required
            />
          </FloatLabel>

          <FloatLabel label={t('auth.email')} htmlFor="install-email">
            <TextBox
              id="install-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder=" "
              required
            />
          </FloatLabel>

          <FloatLabel label={t('auth.password')} htmlFor="install-password">
            <PasswordInput
              ref={passwordRef}
              id="install-password"
              name="password"
              placeholder=" "
              required
              autoComplete="new-password"
              preventAutofill
            />
          </FloatLabel>

          <FloatLabel label={t('auth.confirmPassword')} htmlFor="install-confirm-password">
            <PasswordInput
              ref={confirmPasswordRef}
              id="install-confirm-password"
              name="confirmPassword"
              placeholder=" "
              required
              autoComplete="new-password"
              preventAutofill
            />
          </FloatLabel>

          <Button type="button" variant="primary" className="w-full" onClick={handleNextStep}>
            {t('lit.nextOrganization')}
          </Button>
      </div>

      <div className={step === 2 ? 'space-y-3' : 'hidden'}>
          <p className="text-xs text-[var(--pm-muted)]">
            {t('lit.createThePrimaryOrganizationYouCanAddMoreOrganizationsLater')}
          </p>
          <FloatLabel label={t('lit.organizationName')} htmlFor="install-org-name">
            <TextBox
              id="install-org-name"
              type="text"
              value={organizationName}
              onChange={(e) => setOrganizationName(e.target.value)}
              placeholder=" "
              required
            />
          </FloatLabel>

          <div>
            <FloatLabel label={t('lit.abbreviation')} htmlFor="install-org-abbr">
              <TextBox
                id="install-org-abbr"
                type="text"
                value={organizationAbbreviation}
                onChange={(e) => setOrganizationAbbreviation(e.target.value.toUpperCase())}
                placeholder=" "
                maxLength={10}
              />
            </FloatLabel>
            <p className="mt-1 text-xs text-[var(--pm-muted)]">
              {t('lit.usedInTicketNumbersEGTktAcme1Max10Characters')}
            </p>
          </div>

          <FloatLabel label={t('common.description')} htmlFor="install-org-description">
            <TextArea
              id="install-org-description"
              value={organizationDescription}
              onChange={(e) => setOrganizationDescription(e.target.value)}
              placeholder=" "
              rows={3}
            />
          </FloatLabel>

          <div className="flex gap-2">
            <Button type="button" variant="secondary" className="w-full" onClick={handlePrevStep}>
              {t('common.back')}
            </Button>
            <Button
              type="button"
              variant="primary"
              className="w-full"
              loading={isSubmitting}
              onClick={handleSubmit}
            >
              {isSubmitting ? t('lit.installing') : t('lit.completeSetup')}
            </Button>
          </div>
      </div>
    </AuthShell>
  );
}

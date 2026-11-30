import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { CreateFamilyForm } from './CreateFamilyForm';
import { normaliseCode } from './code';

export function WelcomePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'choose' | 'create' | 'join'>('choose');
  const [code, setCode] = useState('');

  return (
    <AuthLayout title={t('family.welcome.title')}>
      {mode === 'choose' ? (
        <div className="flex flex-col gap-4">
          <p className="text-muted">{t('family.welcome.intro')}</p>
          <Button size="lg" onClick={() => setMode('create')}>
            {t('family.welcome.create')}
          </Button>
          <Button size="lg" variant="secondary" onClick={() => setMode('join')}>
            {t('family.welcome.join')}
          </Button>
        </div>
      ) : null}
      {mode === 'create' ? (
        <div className="flex flex-col gap-4">
          <CreateFamilyForm onCreated={() => navigate('/', { replace: true })} />
          <Button variant="text" onClick={() => setMode('choose')}>
            {t('family.welcome.back')}
          </Button>
        </div>
      ) : null}
      {mode === 'join' ? (
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (code.length === 8) navigate(`/join/${code}`);
          }}
        >
          <TextField
            label={t('family.welcome.codeLabel')}
            hint={t('family.welcome.codeHint')}
            value={code}
            autoComplete="off"
            autoCapitalize="characters"
            maxLength={8}
            onChange={(e) => setCode(normaliseCode(e.target.value))}
          />
          <Button type="submit" size="lg" disabled={code.length !== 8}>
            {t('family.welcome.continue')}
          </Button>
          <Button variant="text" onClick={() => setMode('choose')}>
            {t('family.welcome.back')}
          </Button>
        </form>
      ) : null}
    </AuthLayout>
  );
}

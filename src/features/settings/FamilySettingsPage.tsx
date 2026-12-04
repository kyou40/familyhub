import { useTranslation } from 'react-i18next';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/features/auth/SessionContext';
import { Section } from './SettingsPage';
import { AiSuggestionsSection } from './sections/AiSuggestions';
import { FamilySection } from './sections/Family';
import { FamilyThemeSection } from './sections/FamilyTheme';

/**
 * Family settings (DEC-30), opened from the family picture: the family's name and
 * picture, members and invites, its colour theme and AI suggestions. Personal settings
 * are on My settings, opened from the avatar.
 */
export function FamilySettingsPage() {
  const { t } = useTranslation();
  const { me } = useAuth();
  if (!me?.familyId) return <Navigate to="/settings" replace />;
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-4 sm:p-6">
      <h1 className="text-2xl font-semibold">{t('settings.familyTitle')}</h1>
      <Section id="family" title={t('settings.familySections.family')}>
        <FamilySection />
      </Section>
      <Section id="theme" title={t('settings.familyTheme.title')}>
        <FamilyThemeSection />
      </Section>
      <Section id="ai" title={t('settings.familySections.ai')}>
        <AiSuggestionsSection />
      </Section>
    </div>
  );
}

import { useEffect, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { SelectField } from '@/components/ui/select-field';
import { useAuth } from '@/features/auth/SessionContext';
import { AccountSection } from './sections/Account';
import { AiSuggestionsSection } from './sections/AiSuggestions';
import { AppearanceSection } from './sections/Appearance';
import { FamilySection } from './sections/Family';
import { NotificationsSection } from './sections/Notifications';

const VERSION = '0.1.0';

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-heading`}
      className="flex scroll-mt-20 flex-col gap-3 rounded-lg bg-surface p-4 shadow-sm"
    >
      <h2 id={`${id}-heading`} className="text-xl font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

/**
 * Profile and settings (FR-098, FR-099, DEC-28): one page, opened from the avatar in the
 * top bar; the family picture opens it at Family. A member without a family sees
 * Profile, Appearance, Language and Account.
 */
export function SettingsPage({ devices, profile }: { devices?: ReactNode; profile?: ReactNode }) {
  const { t } = useTranslation();
  const { me } = useAuth();
  const { hash } = useLocation();
  const inFamily = Boolean(me?.familyId);
  // Links such as /settings#family land on that section.
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' });
  }, [hash]);
  const sections = [
    profile && ['profile', t('profile.title')],
    ['family', t('settings.sections.family')],
    inFamily && ['notifications', t('settings.sections.notifications')],
    inFamily && ['ai', t('settings.sections.ai')],
    ['appearance', t('settings.sections.appearance')],
    ['language', t('settings.sections.language')],
    ['account', t('settings.sections.account')],
    ['privacy', t('settings.sections.privacy')],
  ].filter(Boolean) as [string, string][];

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-4 sm:p-6">
      <h1 className="text-2xl font-semibold">{t('settings.titleWithProfile')}</h1>
      <nav aria-label={t('settings.title')} className="flex flex-wrap gap-2">
        {sections.map(([id, label]) => (
          <a
            key={id}
            href={`#${id}`}
            className="rounded-full border-2 border-border px-3 py-1 underline-offset-4 hover:underline"
          >
            {label}
          </a>
        ))}
      </nav>
      {profile ? (
        <Section id="profile" title={t('profile.title')}>
          {profile}
        </Section>
      ) : null}
      {!inFamily ? (
        <Section id="family" title={t('settings.sections.family')}>
          <p>{t('settings.family.none')}</p>
          <Link to="/welcome" className="self-start font-medium underline underline-offset-4">
            {t('settings.family.createOrJoin')}
          </Link>
        </Section>
      ) : null}
      {inFamily ? (
        <>
          <Section id="family" title={t('settings.sections.family')}>
            <FamilySection />
          </Section>
          <Section id="notifications" title={t('settings.sections.notifications')}>
            <NotificationsSection devices={devices} />
          </Section>
          <Section id="ai" title={t('settings.sections.ai')}>
            <AiSuggestionsSection />
          </Section>
        </>
      ) : null}
      <Section id="appearance" title={t('settings.sections.appearance')}>
        <AppearanceSection />
      </Section>
      <Section id="language" title={t('settings.sections.language')}>
        <SelectField
          label={t('settings.language.label')}
          disabled
          value="en"
          options={[{ value: 'en', label: t('settings.language.english') }]}
        />
        <p className="text-sm text-muted">{t('settings.language.more')}</p>
      </Section>
      <Section id="account" title={t('settings.sections.account')}>
        <AccountSection />
      </Section>
      <Section id="privacy" title={t('settings.sections.privacy')}>
        {inFamily ? (
          <Link to="/settings/who-can-see" className="font-medium underline underline-offset-4">
            {t('settings.privacy.whoCanSee')}
          </Link>
        ) : null}
        <details>
          <summary className="cursor-pointer underline underline-offset-4">
            {t('auth.privacy.title')}
          </summary>
          <p className="mt-2">{t('auth.privacy.body')}</p>
        </details>
        <p>{t('settings.privacy.medication')}</p>
        <p>{t('settings.privacy.ai')}</p>
        <p className="text-sm text-muted">{t('settings.privacy.version', { version: VERSION })}</p>
        <a
          className="underline underline-offset-4"
          href="https://github.com/kyou40/familyhub/issues"
          target="_blank"
          rel="noopener noreferrer"
        >
          {t('settings.privacy.feedback')}
        </a>
      </Section>
    </div>
  );
}

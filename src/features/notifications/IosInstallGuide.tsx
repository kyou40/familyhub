import { useTranslation } from 'react-i18next';

/** FR-096: on iOS, push needs the app on the Home Screen. */
export function IosInstallGuide() {
  const { t } = useTranslation();
  return (
    <section aria-labelledby="ios-guide" className="flex flex-col gap-2 rounded-lg border-2 border-border p-3">
      <h4 id="ios-guide" className="font-semibold">
        {t('notifications.ios.title')}
      </h4>
      <p>{t('notifications.ios.body')}</p>
      <ol className="list-decimal pl-6">
        <li>{t('notifications.ios.step1')}</li>
        <li>{t('notifications.ios.step2')}</li>
        <li>{t('notifications.ios.step3')}</li>
      </ol>
    </section>
  );
}

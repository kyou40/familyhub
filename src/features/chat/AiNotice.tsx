import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useMe } from '@/features/auth/SessionContext';
import { useFamily } from '@/features/family/api';

export const AI_NOTICE_KEY = 'fh.aiNotice';

/** FR-074: the first time a member opens the chat, say that messages go to an AI service. */
export function AiNotice() {
  const { t } = useTranslation();
  const me = useMe();
  const family = useFamily();
  const [seen, setSeen] = useState(() => localStorage.getItem(AI_NOTICE_KEY) === me.id);
  if (seen || !family.data?.ai_suggestions_enabled) return null;
  return (
    <section
      aria-labelledby="ai-notice-title"
      className="flex flex-col gap-2 rounded-lg border-2 border-primary/40 bg-surface p-3"
    >
      <h2 id="ai-notice-title" className="flex items-center gap-2 font-semibold">
        <Sparkles className="h-4 w-4" aria-hidden />
        {t('ai.notice.title')}
      </h2>
      <p>{t('ai.notice.body')}</p>
      <Button
        size="sm"
        className="self-start"
        onClick={() => {
          localStorage.setItem(AI_NOTICE_KEY, me.id);
          setSeen(true);
        }}
      >
        {t('ai.notice.ok')}
      </Button>
    </section>
  );
}

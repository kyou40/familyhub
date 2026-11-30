import { Briefcase, Cake, Stethoscope, Tag, Users, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Category } from './expand';

/** Categories always show an icon and a word, not only a colour (FR-060). */
export const CATEGORY_META: Record<Category, { icon: LucideIcon; color: string; bg: string }> = {
  medical: { icon: Stethoscope, color: '#B42318', bg: '#FDE8E7' },
  family: { icon: Users, color: '#2F7D4F', bg: '#E3F4EA' },
  work_school: { icon: Briefcase, color: '#1D4ED8', bg: '#E0E9FD' },
  birthday: { icon: Cake, color: '#B45309', bg: '#FDF0DC' },
  other: { icon: Tag, color: '#52606D', bg: '#ECEFF2' },
};

export const CATEGORIES: Category[] = ['medical', 'family', 'work_school', 'birthday', 'other'];

export function CategoryLabel({ category }: { category: Category }) {
  const { t } = useTranslation();
  const meta = CATEGORY_META[category];
  const Icon = meta.icon;
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-sm font-medium text-text"
      style={{ backgroundColor: meta.bg }}
    >
      <Icon className="h-4 w-4" style={{ color: meta.color }} aria-hidden />
      {t(`calendar.categories.${category}`)}
    </span>
  );
}

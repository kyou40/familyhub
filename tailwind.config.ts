import type { Config } from 'tailwindcss';
import animate from 'tailwindcss-animate';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        background: 'var(--fh-background)',
        surface: 'var(--fh-surface)',
        text: 'var(--fh-text)',
        muted: 'var(--fh-muted)',
        primary: { DEFAULT: 'var(--fh-primary)', foreground: 'var(--fh-on-primary)', soft: 'var(--fh-primary-soft)' },
        bubble: { mine: 'var(--fh-bubble-mine)', other: 'var(--fh-bubble-other)' },
        accent: 'var(--fh-accent)',
        danger: 'var(--fh-danger)',
        success: 'var(--fh-success)',
        focus: 'var(--fh-focus)',
        border: 'var(--fh-border)',
        macaron: {
          rose: 'var(--fh-macaron-rose)',
          mint: 'var(--fh-macaron-mint)',
          lavender: 'var(--fh-macaron-lavender)',
          lemon: 'var(--fh-macaron-lemon)',
          peach: 'var(--fh-macaron-peach)',
          sky: 'var(--fh-macaron-sky)',
          pistachio: 'var(--fh-macaron-pistachio)',
        },
        seen: 'var(--fh-tick-seen)',
      },
      borderRadius: { lg: '12px', md: '8px', sm: '4px' },
      minHeight: { touch: '44px' },
      minWidth: { touch: '44px' },
    },
  },
  plugins: [animate],
} satisfies Config;

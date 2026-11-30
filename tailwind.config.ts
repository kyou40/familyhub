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
        primary: { DEFAULT: 'var(--fh-primary)', foreground: 'var(--fh-on-primary)' },
        accent: 'var(--fh-accent)',
        danger: 'var(--fh-danger)',
        success: 'var(--fh-success)',
        focus: 'var(--fh-focus)',
        border: 'var(--fh-border)',
      },
      borderRadius: { lg: '12px', md: '8px', sm: '4px' },
      minHeight: { touch: '44px' },
      minWidth: { touch: '44px' },
    },
  },
  plugins: [animate],
} satisfies Config;

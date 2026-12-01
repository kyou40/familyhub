/**
 * The v0 demo family (H.5, TS-23). The addresses use the reserved example.com domain, so
 * a "Forgot password" for them never mails a real person. Shared by the Demo login and
 * scripts/create-demo-users.ts, so it imports nothing.
 */
export const DEMO_MEMBERS = [
  { key: 'mum', email: 'mum.demo@example.com' },
  { key: 'dad', email: 'dad.demo@example.com' },
  { key: 'kid', email: 'kid.demo@example.com' },
] as const;

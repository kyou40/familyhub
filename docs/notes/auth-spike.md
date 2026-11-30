# Auth spike (Task 5), 1 December 2026

Local Supabase stack (CLI 3.4, auth with `enable_signup = false`, email and SMS confirmations on, `test_otp` numbers).

| Check | Result |
| --- | --- |
| (a) `auth.admin.createUser` with email and phone unconfirmed while public sign-up is off | Works |
| Wrong registration code | 403 `forbidden:bad_code`, and Mailpit receives nothing |
| (b) Anon `auth.resend({ type: 'signup', email })` after createUser | Confirmation email delivered |
| (c) `auth.resend({ type: 'sms', phone })` then `verifyOtp({ type: 'sms' })` | Phone confirmed; a session is returned |
| (d) `signInWithPassword({ phone, password })` after phone confirmation | Works |

**Finding.** Email and phone confirmation share one pending token in Supabase Auth. Confirming the phone first invalidates the email link already sent ("One-time token not found"). A fresh `resend({ type: 'signup' })` after that works.

**Decision.** The Verify screen asks for the email link first and unlocks the SMS step once the email is confirmed. No fallback path is needed.

**Local SMS.** Phone auth needs an enabled SMS provider even for `test_otp` numbers, so `config.jsonc` enables Twilio with fake values from the git-ignored `supabase/.env`. Production uses the real provider set in the dashboard.

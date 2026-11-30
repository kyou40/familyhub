// POST /functions/v1/signup (spec H.5 "Registration gate", FR-001, FR-006).
// Public sign-up is off in Supabase Auth. This function checks the owner's
// registration code or a valid family invite code BEFORE creating the user or
// sending any email or SMS. The response is the same for new and existing
// addresses so it never reveals who is registered.
import { z } from 'zod';
import { adminClient, anonClient, env } from '../_shared/admin.ts';
import { corsHeaders, errorResponse, json, safeEqual } from '../_shared/http.ts';

const Body = z.object({
  display_name: z.string().trim().min(2).max(50),
  email: z.string().trim().toLowerCase().email().max(254),
  phone: z
    .string()
    .trim()
    .regex(/^\+[1-9][0-9]{7,14}$/),
  password: z
    .string()
    .min(8)
    .max(72)
    .regex(/[A-Za-z]/)
    .regex(/[0-9]/),
  consent: z.literal(true),
  code: z.string().trim().min(1).max(64),
  captcha_token: z.string().optional(),
});

const PENDING = { status: 'pending_verification' };

async function codeIsValid(code: string): Promise<boolean> {
  const registration = Deno.env.get('REGISTRATION_CODE') ?? '';
  if (registration && safeEqual(code, registration)) return true;

  const invite = code.toUpperCase();
  if (!/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/.test(invite)) return false;
  const { data } = await adminClient()
    .from('invites')
    .select('id')
    .eq('code', invite)
    .is('used_at', null)
    .is('revoked_at', null)
    .gt('expires_at', new Date().toISOString())
    .maybeSingle();
  return Boolean(data);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return errorResponse(405, 'validation_error', 'Use POST.');

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return errorResponse(400, 'validation_error', 'Invalid JSON.');
  }
  const parsed = Body.safeParse(raw);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) fields[String(issue.path[0])] = issue.message;
    return errorResponse(
      400,
      'validation_error',
      'Please check the highlighted fields.',
      undefined,
      fields,
    );
  }
  const b = parsed.data;
  if (b.password.toLowerCase() === b.email || b.password === b.phone) {
    return errorResponse(
      400,
      'validation_error',
      'Please check the highlighted fields.',
      undefined,
      {
        password: 'Do not use your email address or phone number as the password.',
      },
    );
  }

  // Gate first: nothing is created or sent for a wrong code.
  if (!(await codeIsValid(b.code))) {
    return errorResponse(
      403,
      'forbidden',
      'That registration or invite code is not valid.',
      'bad_code',
    );
  }

  const admin = adminClient();
  const { error: createError } = await admin.auth.admin.createUser({
    email: b.email,
    password: b.password,
    phone: b.phone,
    email_confirm: false,
    phone_confirm: false,
    user_metadata: { display_name: b.display_name, consent: true },
  });
  if (createError) {
    // An address or number that is already registered gets the same answer (FR-006).
    const msg = createError.message.toLowerCase();
    if (msg.includes('already') || msg.includes('exists') || createError.status === 422) {
      return json(200, PENDING);
    }
    console.error('signup: createUser failed', createError.status);
    return errorResponse(
      500,
      'internal_error',
      'Something went wrong on our side. Please try again.',
    );
  }

  const { error: resendError } = await anonClient().auth.resend({
    type: 'signup',
    email: b.email,
    options: {
      emailRedirectTo: `${env('APP_URL')}/verify`,
      captchaToken: b.captcha_token,
    },
  });
  if (resendError) {
    // The account exists; the Verify screen offers Resend. Never leak details.
    console.error('signup: confirmation email not sent', resendError.status);
  }
  return json(200, PENDING);
});

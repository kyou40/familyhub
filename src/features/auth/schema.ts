import { z } from 'zod';
import { LIMITS, charLength } from '@shared/limits';

export const phoneSchema = z
  .string()
  .trim()
  .regex(
    /^\+[1-9][0-9]{7,14}$/,
    'Enter the number with its country code, for example +60123456789.',
  );

export const passwordSchema = z
  .string()
  .min(LIMITS.password.min, 'Use at least 8 characters.')
  .max(LIMITS.password.max, 'Use at most 72 characters.')
  .regex(/[A-Za-z]/, 'Include at least one letter.')
  .regex(/[0-9]/, 'Include at least one number.');

export const displayNameSchema = z
  .string()
  .trim()
  .refine(
    (s) => charLength(s) >= LIMITS.displayName.min && charLength(s) <= LIMITS.displayName.max,
    {
      message: 'Name must be 2 to 50 characters.',
    },
  );

export const signupSchema = z
  .object({
    display_name: displayNameSchema,
    email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(254),
    phone: phoneSchema,
    password: passwordSchema,
    code: z.string().trim().min(1, 'Enter the registration code or an invite code.').max(64),
    consent: z.literal(true, {
      errorMap: () => ({ message: 'Please accept the privacy notice.' }),
    }),
  })
  .superRefine((v, ctx) => {
    if (v.password.toLowerCase() === v.email || v.password === v.phone) {
      ctx.addIssue({
        code: 'custom',
        path: ['password'],
        message: 'Do not use your email address or phone number as the password.',
      });
    }
  });
export type SignupInput = z.infer<typeof signupSchema>;

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Enter your email address or phone number.'),
  password: z.string().min(1, 'Enter your password.'),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const otpSchema = z
  .string()
  .trim()
  .regex(/^[0-9]{6}$/, 'Enter the 6-digit code.');

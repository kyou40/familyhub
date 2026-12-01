import { z } from 'zod';
import { LIMITS, charLength } from '@shared/limits';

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
    password: passwordSchema,
    code: z.string().trim().min(1, 'Enter the registration code or an invite code.').max(64),
    consent: z.literal(true, {
      errorMap: () => ({ message: 'Please accept the privacy notice.' }),
    }),
  })
  .superRefine((v, ctx) => {
    if (v.password.toLowerCase() === v.email) {
      ctx.addIssue({
        code: 'custom',
        path: ['password'],
        message: 'Do not use your email address as the password.',
      });
    }
  });
export type SignupInput = z.infer<typeof signupSchema>;

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Enter your email address.'),
  password: z.string().min(1, 'Enter your password.'),
});
export type LoginInput = z.infer<typeof loginSchema>;

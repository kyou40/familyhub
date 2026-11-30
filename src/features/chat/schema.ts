import { z } from 'zod';
import { LIMITS, charLength } from '@shared/limits';

/** 1 to 1000 characters (code points) after trimming (FR-022). */
export const messageSchema = z
  .string()
  .transform((s) => s.trim())
  .refine((s) => charLength(s) >= LIMITS.message.min && charLength(s) <= LIMITS.message.max);

import { z } from 'zod';
import type { RepeatRule } from './recurrence.ts';

// Kept apart from recurrence.ts so the date maths there does not pull zod into the
// app's first screen.
export const repeatRuleSchema: z.ZodType<RepeatRule> = z.discriminatedUnion('type', [
  z.object({ type: z.literal('daily') }),
  z.object({
    type: z.literal('weekly'),
    days: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  }),
  z.object({ type: z.literal('monthly') }),
  z.object({ type: z.literal('yearly') }),
  z.object({ type: z.literal('interval'), every_days: z.number().int().min(2).max(30) }),
]);

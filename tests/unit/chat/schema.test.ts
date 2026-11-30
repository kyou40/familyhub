import { messageSchema } from '@/features/chat/schema';

describe('messageSchema (FR-022)', () => {
  it('messageSchema counts code points', () => {
    expect(messageSchema.safeParse('😀'.repeat(1000)).success).toBe(true);
    expect(messageSchema.safeParse('😀'.repeat(1001)).success).toBe(false);
  });
  it('trims and rejects blank messages', () => {
    expect(messageSchema.safeParse('  \n ').success).toBe(false);
    expect(messageSchema.parse('  hello  ')).toBe('hello');
  });
});

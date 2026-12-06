import { checkMessage } from '@/features/chat/schema';

describe('checkMessage (FR-022)', () => {
  it('counts code points', () => {
    expect(checkMessage('😀'.repeat(1000))).toBe('😀'.repeat(1000));
    expect(checkMessage('😀'.repeat(1001))).toBeNull();
  });
  it('trims and rejects blank messages', () => {
    expect(checkMessage('  \n ')).toBeNull();
    expect(checkMessage('  hello  ')).toBe('hello');
  });
});

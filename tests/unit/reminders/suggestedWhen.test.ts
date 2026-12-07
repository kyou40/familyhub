import { describe, expect, it } from 'vitest';
import { suggestedWhen } from '@/features/reminders/suggestedWhen';

const TZ = 'Asia/Kuala_Lumpur'; // UTC+8
const at = (local: string) => new Date(`${local}+08:00`);

describe('suggestedWhen (DEC-65: a new reminder never starts at night)', () => {
  it('is the next full hour in the day', () => {
    expect(suggestedWhen(at('2026-12-08T14:20:00'), TZ)).toEqual({ date: '2026-12-08', time: '15:00' });
    expect(suggestedWhen(at('2026-12-08T20:59:00'), TZ)).toEqual({ date: '2026-12-08', time: '21:00' });
  });
  it('is 9 AM the same morning after midnight', () => {
    expect(suggestedWhen(at('2026-12-08T02:54:00'), TZ)).toEqual({ date: '2026-12-08', time: '09:00' });
    expect(suggestedWhen(at('2026-12-08T05:30:00'), TZ)).toEqual({ date: '2026-12-08', time: '09:00' });
    expect(suggestedWhen(at('2026-12-08T06:30:00'), TZ)).toEqual({ date: '2026-12-08', time: '07:00' });
  });
  it('is 9 AM the next morning late in the evening', () => {
    expect(suggestedWhen(at('2026-12-08T21:10:00'), TZ)).toEqual({ date: '2026-12-09', time: '09:00' });
    expect(suggestedWhen(at('2026-12-08T23:40:00'), TZ)).toEqual({ date: '2026-12-09', time: '09:00' });
  });
  it('is 9 AM on a later day that is given', () => {
    expect(suggestedWhen(at('2026-12-08T02:54:00'), TZ, '2026-12-09')).toEqual({ date: '2026-12-09', time: '09:00' });
    expect(suggestedWhen(at('2026-12-08T14:20:00'), TZ, '2026-12-12')).toEqual({ date: '2026-12-12', time: '09:00' });
  });
  it('treats today or a past day like no day', () => {
    expect(suggestedWhen(at('2026-12-08T14:20:00'), TZ, '2026-12-08')).toEqual({ date: '2026-12-08', time: '15:00' });
    expect(suggestedWhen(at('2026-12-08T14:20:00'), TZ, '2026-12-01')).toEqual({ date: '2026-12-08', time: '15:00' });
  });
});

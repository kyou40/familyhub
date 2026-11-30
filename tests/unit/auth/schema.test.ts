import { signupSchema } from '@/features/auth/schema';

const valid = {
  display_name: 'Mum',
  email: 'mum@example.com',
  phone: '+60123456789',
  password: 'garden2026',
  consent: true as const,
  code: 'FAMILY-CODE',
};

describe('signupSchema (D.1 validation)', () => {
  it('accepts a valid form', () => {
    expect(signupSchema.safeParse(valid).success).toBe(true);
  });
  it('rejects a password without a number', () => {
    expect(signupSchema.safeParse({ ...valid, password: 'abcdefgh' }).success).toBe(false);
  });
  it('rejects a short password', () => {
    expect(signupSchema.safeParse({ ...valid, password: 'a1' }).success).toBe(false);
  });
  it('rejects a password equal to the email address', () => {
    expect(
      signupSchema.safeParse({ ...valid, email: 'mum1@x.co', password: 'mum1@x.co' }).success,
    ).toBe(false);
  });
  it('accepts an international phone number and rejects a local one', () => {
    expect(signupSchema.safeParse({ ...valid, phone: '+60123456789' }).success).toBe(true);
    expect(signupSchema.safeParse({ ...valid, phone: '0123456789' }).success).toBe(false);
  });
  it('rejects a one-character display name', () => {
    expect(signupSchema.safeParse({ ...valid, display_name: 'A' }).success).toBe(false);
  });
  it('requires the privacy checkbox and a code', () => {
    expect(signupSchema.safeParse({ ...valid, consent: false }).success).toBe(false);
    expect(signupSchema.safeParse({ ...valid, code: '' }).success).toBe(false);
  });
});

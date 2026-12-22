import { PasswordHasher } from '@nestjs/authentication';
import { randomBytes } from 'node:crypto';

const { BcryptPasswordHasher } = await import(
  /* @vite-ignore */ new URL(
    '../dist/auth/bcrypt-password.hasher.js',
    import.meta.url,
  ).href
);

it('uses bcrypt and rejects incorrect, unknown and truncated passwords', async () => {
  const hasher = new BcryptPasswordHasher(4);
  const password = randomBytes(20).toString('hex');
  const encoded = await hasher.hash(password);
  expect(encoded).toMatch(/^\$2[aby]\$04\$/);
  expect(await hasher.verify(password, encoded)).toBe(true);
  expect(await hasher.verify('incorrect', encoded)).toBe(false);
  expect(await hasher.verify(password, undefined)).toBe(false);
  const maximum = 'a'.repeat(72);
  const maximumHash = await hasher.hash(maximum);
  expect(await hasher.verify(maximum + 'b', maximumHash)).toBe(false);
  expect(() => hasher.hash('é'.repeat(37))).toThrow('72 UTF-8 bytes');
});

it('preserves verification of existing scrypt accounts without changing their hash', async () => {
  const password = randomBytes(20).toString('hex');
  const encoded = await new PasswordHasher({ logN: 10 }).hash(password);
  expect(await new BcryptPasswordHasher(4).verify(password, encoded)).toBe(
    true,
  );
});

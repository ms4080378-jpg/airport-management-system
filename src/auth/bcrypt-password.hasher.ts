import { BadRequestException } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { hash, compare, getRounds, truncates } from 'bcryptjs';
import { randomBytes } from 'node:crypto';

export class BcryptPasswordHasher extends PasswordHasher {
  private fallbackHash?: Promise<string>;
  constructor(private readonly rounds = 12) {
    super();
  }
  override hash(password: string): Promise<string> {
    if (!password || truncates(password))
      throw new BadRequestException('Password must contain 1-72 UTF-8 bytes');
    return hash(password, this.rounds);
  }
  override async verify(
    password: string,
    encoded: string | null | undefined,
  ): Promise<boolean> {
    if (encoded?.startsWith('$scrypt$')) return super.verify(password, encoded);
    const known = encoded && /^\$2[aby]\$\d{2}\$/.test(encoded);
    const target = known
      ? encoded
      : await (this.fallbackHash ??= hash(
          randomBytes(32).toString('hex'),
          this.rounds,
        ));
    const valid = await compare(password, target);
    return !!known && !truncates(password) && valid;
  }
  override needsRehash(encoded: string): boolean {
    return !encoded.startsWith('$2') || getRounds(encoded) !== this.rounds;
  }
}

import { BcryptPasswordHasher } from '../auth/bcrypt-password.hasher.js';
import { isEmail } from 'class-validator';
import dataSource from './data-source.js';
import { User } from '../users/user.entity.js';
import { UserRole } from '../common/enums.js';
import { databaseError } from '../common/database-error.js';

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;
if (
  !email ||
  !isEmail(email) ||
  !password ||
  password.length < 12 ||
  Buffer.byteLength(password) > 72
) {
  throw new Error(
    'Set ADMIN_EMAIL and ADMIN_PASSWORD (12+ characters, maximum 72 UTF-8 bytes) in the local environment',
  );
}
try {
  await dataSource.initialize();
  // Never promote or overwrite an existing account through this command.
  await dataSource.getRepository(User).insert({
    email,
    passwordHash: await new BcryptPasswordHasher().hash(password),
    role: UserRole.ADMIN,
  });
  console.log(
    'Admin account created. Clear ADMIN_PASSWORD from your environment after use.',
  );
} catch (error) {
  try {
    databaseError(error);
  } catch (safeError) {
    console.error(
      safeError instanceof Error && safeError.name === 'ConflictException'
        ? safeError.message
        : 'Admin creation failed. Check the database connection and migrations.',
    );
    process.exitCode = 1;
  }
} finally {
  if (dataSource.isInitialized) await dataSource.destroy();
}

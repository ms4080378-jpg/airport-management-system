import { Module } from '@nestjs/common';
import { AuthenticationModule, PasswordHasher } from '@nestjs/authentication';
import { ConfigService } from '@nestjs/config';
import { UsersModule } from '../users/users.module.js';
import { JwtStrategy } from './jwt.strategy.js';
import { AuthResolver } from './auth.resolver.js';
import { AuthService } from './auth.service.js';
import { BcryptPasswordHasher } from './bcrypt-password.hasher.js';

const authentication = AuthenticationModule.forRootAsync({
  inject: [ConfigService],
  useFactory: (config: ConfigService) => ({
    accessToken: {
      key: config.getOrThrow<string>('JWT_SECRET'),
      ttl: '15m',
      issuer: 'airport-management',
      audience: 'airport-api',
    },
    refreshToken: false,
  }),
});
authentication.providers = [
  ...(authentication.providers ?? []),
  { provide: PasswordHasher, useFactory: () => new BcryptPasswordHasher() },
];

@Module({
  imports: [authentication, UsersModule],
  providers: [JwtStrategy, AuthService, AuthResolver],
})
export class AuthModule {}

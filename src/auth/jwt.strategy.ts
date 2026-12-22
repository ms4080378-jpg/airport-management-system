import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  JwtBearerProvider,
  type JwtClaims,
} from '@nestjs/authentication';
import { UsersService } from '../users/users.service.js';
import { User } from '../users/user.entity.js';

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: User;
    refreshTokens: false;
  }
}

@Injectable()
export class JwtStrategy extends JwtBearerProvider<User> {
  constructor(
    private readonly users: UsersService,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }
  validate({ sub }: JwtClaims) {
    return typeof sub === 'string' && /^[0-9a-f-]{36}$/i.test(sub)
      ? this.users.findById(sub)
      : null;
  }
}

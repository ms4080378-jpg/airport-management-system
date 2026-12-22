import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PasswordHasher, TokenService } from '@nestjs/authentication';
import { Field, Int, ObjectType } from '@nestjs/graphql';
import { UsersService } from '../users/users.service.js';
import { User } from '../users/user.entity.js';
import type { LoginInput } from '../common/inputs.js';

@ObjectType()
export class AuthPayload {
  @Field() accessToken: string;
  @Field(() => Int, { description: 'Access token lifetime in seconds' })
  expiresIn: number;
  @Field(() => User) user: Omit<User, 'passwordHash'>;
}
@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly hasher: PasswordHasher,
    private readonly tokens: TokenService,
  ) {}
  async login(input: LoginInput): Promise<AuthPayload> {
    const user = await this.users.credentials(input.email);
    const valid = await this.hasher.verify(input.password, user?.passwordHash);
    if (!valid || !user)
      throw new UnauthorizedException('Invalid email or password');
    const { passwordHash: _passwordHash, ...safeUser } = user;
    return {
      ...(await this.tokens.issue(user.id, { method: 'password' })),
      user: safeUser,
    };
  }
}

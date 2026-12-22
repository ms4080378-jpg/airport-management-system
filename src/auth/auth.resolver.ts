import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { CurrentUser, Public } from '@nestjs/authentication';
import { AuthPayload, AuthService } from './auth.service.js';
import { LoginInput } from '../common/inputs.js';
import { User } from '../users/user.entity.js';
import { Throttle } from '@nestjs/throttler';

@Resolver()
export class AuthResolver {
  constructor(private readonly auth: AuthService) {}
  @Public()
  @Mutation(() => AuthPayload)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  login(@Args('input') input: LoginInput) {
    return this.auth.login(input);
  }
  @Query(() => User)
  me(@CurrentUser() user: User) {
    return user;
  }
}

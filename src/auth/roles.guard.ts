import {
  Injectable,
  SetMetadata,
  ForbiddenException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { GqlExecutionContext } from '@nestjs/graphql';
import { UserRole } from '../common/enums.js';
import type { User } from '../users/user.entity.js';

export const Roles = (...roles: UserRole[]) =>
  SetMetadata('airport:roles', roles);
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}
  canActivate(context: ExecutionContext) {
    const roles = this.reflector.getAllAndOverride<UserRole[]>(
      'airport:roles',
      [context.getHandler(), context.getClass()],
    );
    if (!roles) return true; // AuthenticationGuard still protects every non-public resolver.
    const { req } = GqlExecutionContext.create(context).getContext<{
      req: { user?: User };
    }>();
    if (!req?.user || !roles.includes(req.user.role))
      throw new ForbiddenException(
        'You do not have permission for this operation',
      );
    return true;
  }
}

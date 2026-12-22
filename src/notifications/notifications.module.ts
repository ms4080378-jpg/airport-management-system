import { Injectable, Module } from '@nestjs/common';
import { InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import { Args, Query, Resolver } from '@nestjs/graphql';
import { CurrentUser } from '@nestjs/authentication';
import { Repository, type EntityManager } from 'typeorm';
import { Notification } from './notification.entity.js';
import { User } from '../users/user.entity.js';
import { UserRole } from '../common/enums.js';
import { Roles } from '../auth/roles.guard.js';
import { PaginationInput } from '../common/inputs.js';

// Local inbox transport: persisted atomically with its triggering operation.
export async function recordNotifications(
  manager: EntityManager,
  userIds: string[],
  type: string,
  message: string,
): Promise<void> {
  const unique = [...new Set(userIds)];
  if (unique.length)
    await manager
      .getRepository(Notification)
      .insert(unique.map((userId) => ({ userId, type, message })));
}
@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(Notification)
    private readonly notifications: Repository<Notification>,
  ) {}
  list(user: User, pagination: PaginationInput) {
    return this.notifications.find({
      where: user.role === UserRole.ADMIN ? {} : { userId: user.id },
      order: { createdAt: 'DESC', id: 'ASC' },
      skip: (pagination.page - 1) * pagination.limit,
      take: pagination.limit,
    });
  }
}
@Roles(UserRole.ADMIN, UserRole.PASSENGER)
@Resolver(() => Notification)
export class NotificationsResolver {
  constructor(private readonly notifications: NotificationsService) {}
  @Query(() => [Notification])
  notificationsList(
    @CurrentUser() user: User,
    @Args('pagination', { nullable: true }) pagination?: PaginationInput,
  ) {
    return this.notifications.list(user, pagination ?? new PaginationInput());
  }
}
@Module({
  imports: [TypeOrmModule.forFeature([Notification])],
  providers: [NotificationsService, NotificationsResolver],
})
export class NotificationsModule {}

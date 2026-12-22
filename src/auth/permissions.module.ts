import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { RolesGuard } from './roles.guard.js';
import { GraphqlThrottlerGuard } from './graphql-throttler.guard.js';

// Import after AuthModule: authentication must run before role checks.
@Module({
  imports: [
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60000, limit: 120 }]),
  ],
  providers: [
    RolesGuard,
    { provide: APP_GUARD, useExisting: RolesGuard },
    GraphqlThrottlerGuard,
    { provide: APP_GUARD, useExisting: GraphqlThrottlerGuard },
  ],
})
export class PermissionsModule {}

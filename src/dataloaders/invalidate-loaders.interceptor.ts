import {
  Injectable,
  type NestInterceptor,
  type ExecutionContext,
  type CallHandler,
} from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { tap } from 'rxjs';
import type { Loaders } from './dataloaders.js';

@Injectable()
export class InvalidateLoadersInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler) {
    if (context.getType<string>() !== 'graphql') return next.handle();
    const gql = GqlExecutionContext.create(context);
    if (gql.getInfo().parentType.name !== 'Mutation') return next.handle();
    return next.handle().pipe(
      tap(() => {
        const { loaders } = gql.getContext<{ loaders: Loaders }>();
        for (const loader of Object.values(loaders)) loader.clearAll();
      }),
    );
  }
}

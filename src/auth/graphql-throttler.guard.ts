import { Injectable, type ExecutionContext } from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { ThrottlerGuard } from '@nestjs/throttler';

@Injectable()
export class GraphqlThrottlerGuard extends ThrottlerGuard {
  protected getRequestResponse(context: ExecutionContext) {
    if (context.getType<string>() !== 'graphql')
      return super.getRequestResponse(context);
    return GqlExecutionContext.create(context).getContext();
  }
  protected shouldSkip(context: ExecutionContext) {
    return Promise.resolve(
      context.getType<string>() === 'graphql' &&
        GqlExecutionContext.create(context).getInfo().operation.operation ===
          'subscription',
    );
  }
}

import { Resolver, Query } from '@nestjs/graphql';
import { Public } from '@nestjs/authentication';

@Resolver()
export class AppResolver {
  @Query(() => String)
  @Public()
  apiStatus(): string {
    return 'Airport Management API is working';
  }
}

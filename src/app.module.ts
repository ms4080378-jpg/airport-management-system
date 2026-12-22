import { Module, ValidationPipe } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GraphQLModule } from '@nestjs/graphql';
import { ApolloDriver, type ApolloDriverConfig } from '@nestjs/apollo';
import { APP_PIPE, APP_INTERCEPTOR } from '@nestjs/core';
import { databaseOptions } from './database/options.js';
import { AuthModule } from './auth/auth.module.js';
import { PermissionsModule } from './auth/permissions.module.js';
import { FlightsModule } from './flights/flights.module.js';
import { PassengersModule } from './passengers/passengers.module.js';
import { StaffModule } from './staff/staff.module.js';
import { BookingsModule } from './bookings/bookings.module.js';
import { DataLoadersModule, LoaderFactory } from './dataloaders/dataloaders.js';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AppResolver } from './app.resolver.js';
import type { IncomingMessage } from 'node:http';
import { InvalidateLoadersInterceptor } from './dataloaders/invalidate-loaders.interceptor.js';
import { BaggageModule } from './baggage/baggage.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        ...databaseOptions(config),
        retryAttempts: 1,
      }),
    }),
    AuthModule,
    PermissionsModule,
    GraphQLModule.forRootAsync<ApolloDriverConfig>({
      driver: ApolloDriver,
      imports: [DataLoadersModule],
      inject: [LoaderFactory],
      useFactory: (factory: LoaderFactory) => ({
        autoSchemaFile: 'schema.gql',
        sortSchema: true,
        playground: process.env.NODE_ENV !== 'production',
        introspection: process.env.NODE_ENV !== 'production',
        includeStacktraceInErrorResponses: false,
        fieldResolverEnhancers: ['guards', 'interceptors'],
        subscriptions: {
          'graphql-ws': {
            onConnect: (context) => {
              const authorization =
                context.connectionParams?.authorization ??
                context.connectionParams?.Authorization;
              if (typeof authorization === 'string')
                (
                  context.extra as { request: IncomingMessage }
                ).request.headers.authorization = authorization;
            },
          },
        },
        context: ({
          req,
          res,
          extra,
        }: {
          req?: IncomingMessage;
          res?: unknown;
          extra?: { request: IncomingMessage };
        }) => ({ req: req ?? extra?.request, res, loaders: factory.create() }),
        formatError: (error) => {
          const original = error.extensions?.originalError as
            { statusCode?: number } | undefined;
          const codes: Record<number, string> = {
            400: 'BAD_REQUEST',
            401: 'UNAUTHENTICATED',
            403: 'FORBIDDEN',
            404: 'NOT_FOUND',
            409: 'CONFLICT',
            429: 'TOO_MANY_REQUESTS',
          };
          const status =
            original?.statusCode ?? Number(error.extensions?.status);
          const code = codes[status] || error.extensions?.code;
          if (code === 'INTERNAL_SERVER_ERROR')
            return {
              message: 'An unexpected error occurred',
              extensions: { code },
            };
          return {
            message:
              code === 'TOO_MANY_REQUESTS'
                ? 'Too many requests; try again later'
                : error.message,
            path: error.path,
            extensions: {
              code,
              ...(error.extensions?.originalError
                ? { originalError: error.extensions.originalError }
                : {}),
            },
          };
        },
      }),
    }),
    FlightsModule,
    PassengersModule,
    StaffModule,
    BookingsModule,
    BaggageModule,
    NotificationsModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    AppResolver,
    { provide: APP_INTERCEPTOR, useClass: InvalidateLoadersInterceptor },
    {
      provide: APP_PIPE,
      useFactory: () =>
        new ValidationPipe({
          transform: true,
          whitelist: true,
          forbidNonWhitelisted: true,
          forbidUnknownValues: true,
          validationError: { target: false, value: false },
        }),
    },
  ],
})
export class AppModule {}

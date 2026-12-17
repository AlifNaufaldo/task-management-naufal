import { Controller, Get, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { MongooseModule } from '@nestjs/mongoose';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module.js';
import { CommentsModule } from './comments/comments.module.js';
import { ensureProcessEnvLoaded, getEnv, validateEnv } from './config/env.js';
import { DatabaseModule } from './database/database.module.js';
import { EventsModule } from './events/events.module.js';
import { HealthModule } from './health/health.module.js';
import { TasksModule } from './tasks/tasks.module.js';
import { UsersModule } from './users/users.module.js';

ensureProcessEnvLoaded();

@ApiTags('Root')
@Controller()
export class AppController {
  @Get()
  @ApiOperation({ summary: 'Service metadata' })
  getRoot() {
    return { service: 'task-platform-api', status: 'ok' };
  }
}

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      ignoreEnvFile: true,
      validate: (config) => validateEnv(config),
    }),
    ThrottlerModule.forRootAsync({
      useFactory: () => {
        const env = getEnv();
        const limit = env.NODE_ENV === 'test' ? 5000 : 300;
        return {
          throttlers: [
            {
              name: 'default',
              ttl: 60_000,
              limit,
            },
          ],
        };
      },
    }),
    MongooseModule.forRootAsync({
      useFactory: () => ({
        uri: getEnv().MONGO_URI,
      }),
    }),
    DatabaseModule,
    AuthModule,
    UsersModule,
    TasksModule,
    CommentsModule,
    EventsModule,
    HealthModule,
  ],
  controllers: [AppController],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}

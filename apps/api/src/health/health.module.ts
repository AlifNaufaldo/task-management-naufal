import {
  Controller,
  Get,
  Module,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Connection } from 'mongoose';
import { PrismaService } from '../database/prisma.service.js';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    @InjectConnection() private readonly mongoConnection: Connection,
  ) {}

  @Get()
  @SkipThrottle()
  @ApiOperation({ summary: 'Check PostgreSQL and MongoDB liveness' })
  @ApiResponse({ status: 200, description: 'All backing stores reachable' })
  @ApiResponse({ status: 503, description: 'One or more backing stores unreachable' })
  async check() {
    const [postgresUp, mongoUp] = await Promise.all([
      this.checkPostgres(),
      this.checkMongo(),
    ]);

    const body = {
      status: postgresUp && mongoUp ? 'ok' : 'degraded',
      postgres: postgresUp ? 'up' : 'down',
      mongo: mongoUp ? 'up' : 'down',
      timestamp: new Date().toISOString(),
    };

    if (!postgresUp || !mongoUp) {
      throw new ServiceUnavailableException(body);
    }

    return body;
  }

  private async checkPostgres(): Promise<boolean> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }

  private async checkMongo(): Promise<boolean> {
    try {
      if (!this.mongoConnection.db) {
        return false;
      }
      await this.mongoConnection.db.admin().command({ ping: 1 });
      return true;
    } catch {
      return false;
    }
  }
}

@Module({
  controllers: [HealthController],
})
export class HealthModule {}

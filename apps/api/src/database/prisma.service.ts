import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import { ensureProcessEnvLoaded } from '../config/env.js';
import { PrismaClient } from '../generated/prisma/client.js';

ensureProcessEnvLoaded();

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  private readonly pool: pg.Pool;

  constructor() {
    const pool = new pg.Pool({
      connectionString: process.env.DATABASE_URL,
    });
    const adapter = new PrismaPg(pool);
    super({ adapter });
    this.pool = pool;
  }

  async onModuleInit(): Promise<void> {
    const maxAttempts = 8;
    const retryDelayMs = 1000;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        await this.$connect();
        if (attempt > 1) {
          this.logger.log(`PostgreSQL connected after ${attempt} attempts.`);
        }
        return;
      } catch (error) {
        if (attempt === maxAttempts) {
          this.logger.error(
            `PostgreSQL connection failed after ${maxAttempts} attempts.`,
          );
          throw error;
        }
        this.logger.warn(
          `Waiting for PostgreSQL readiness (attempt ${attempt}/${maxAttempts}), retrying in ${retryDelayMs}ms...`,
        );
        await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
      }
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
    await this.pool.end();
  }
}

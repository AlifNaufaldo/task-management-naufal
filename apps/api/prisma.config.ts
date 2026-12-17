import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, env } from 'prisma/config';

const rootEnv = resolve(import.meta.dirname, '../../.env');
const localEnv = resolve(import.meta.dirname, '.env');
if (!process.env.DATABASE_URL) {
  if (existsSync(rootEnv)) {
    process.loadEnvFile(rootEnv);
  } else if (existsSync(localEnv)) {
    process.loadEnvFile(localEnv);
  }
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'npm run db:seed',
  },
  datasource: {
    url: env('DATABASE_URL'),
  },
});

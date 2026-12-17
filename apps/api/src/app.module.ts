import { Controller, Get, Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module.js';

@Controller()
export class AppController {
  @Get()
  getRoot() {
    return { service: 'task-platform-api', status: 'ok' };
  }
}

@Module({
  imports: [DatabaseModule],
  controllers: [AppController],
})
export class AppModule {}

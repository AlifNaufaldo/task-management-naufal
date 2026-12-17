import { Controller, Get, Module } from '@nestjs/common';

@Controller()
export class AppController {
  @Get()
  getRoot() {
    return { service: 'task-platform-api', status: 'ok' };
  }
}

@Module({
  controllers: [AppController],
})
export class AppModule {}

import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Module,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { getEnv } from '../config/env.js';
import { Role } from '../generated/prisma/enums.js';
import {
  BatchEventsDto,
  EventStatsQueryDto,
  ListEventsQueryDto,
} from './dto/events.dto.js';
import { EventsService } from './events.service.js';
import { Event, EventSchema } from './schemas/event.schema.js';

const eventsLimit = () => (getEnv().NODE_ENV === 'test' ? 5000 : 240);

@ApiTags('Events')
@Controller('events')
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Post('batch')
  @HttpCode(HttpStatus.OK)
  @UseGuards(OptionalJwtAuthGuard)
  @Throttle({ default: { ttl: 60_000, limit: eventsLimit } })
  @ApiOperation({
    summary: 'Ingest batch of up to 50 client events idempotently (optional cookie auth)',
  })
  @ApiOkResponse({ description: 'Accepted and duplicate counts' })
  @ApiBadRequestResponse({ description: 'Invalid event name, batch length, or properties size' })
  async ingestBatch(
    @Body() dto: BatchEventsDto,
    @Req() req: Request & { user?: AuthenticatedUser | null },
  ) {
    const rawUserAgent = req.headers['user-agent'];
    const userAgent =
      typeof rawUserAgent === 'string' && rawUserAgent.length > 0
        ? rawUserAgent.slice(0, 512)
        : 'unknown';

    return this.eventsService.ingestBatch({
      dto,
      userId: req.user?.id ?? null,
      userAgent,
    });
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @ApiCookieAuth('access_token')
  @ApiOperation({ summary: 'List stored analytics events newest-first (ADMIN only)' })
  @ApiOkResponse({ description: 'Paginated events' })
  @ApiForbiddenResponse({ description: 'Requires ADMIN role' })
  async list(@Query() query: ListEventsQueryDto) {
    return this.eventsService.list(query);
  }

  @Get('stats')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @ApiCookieAuth('access_token')
  @ApiOperation({ summary: 'Aggregate event counts by name and daily timeline (ADMIN only)' })
  @ApiOkResponse({ description: 'Aggregated event statistics' })
  @ApiForbiddenResponse({ description: 'Requires ADMIN role' })
  async stats(@Query() query: EventStatsQueryDto) {
    return this.eventsService.stats(query);
  }
}

@Module({
  imports: [
    MongooseModule.forFeature([{ name: Event.name, schema: EventSchema }]),
  ],
  controllers: [EventsController],
  providers: [EventsService],
  exports: [EventsService],
})
export class EventsModule {}

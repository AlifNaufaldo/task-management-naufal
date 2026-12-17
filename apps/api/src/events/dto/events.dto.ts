import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  registerDecorator,
  ValidateNested,
  type ValidationArguments,
  type ValidationOptions,
} from 'class-validator';
import {
  ALLOWED_EVENT_NAMES,
  type AllowedEventName,
} from '../schemas/event.schema.js';

function MaxSerializedBytes(
  maxBytes: number,
  validationOptions?: ValidationOptions,
) {
  return function register(object: object, propertyName: string) {
    registerDecorator({
      name: 'maxSerializedBytes',
      target: object.constructor,
      propertyName,
      constraints: [maxBytes],
      options: validationOptions,
      validator: {
        validate(value: unknown, args: ValidationArguments): boolean {
          if (value === undefined) {
            return true;
          }
          if (typeof value !== 'object' || value === null || Array.isArray(value)) {
            return false;
          }
          try {
            const serialized = JSON.stringify(value);
            return Buffer.byteLength(serialized, 'utf8') <= (args.constraints[0] as number);
          } catch {
            return false;
          }
        },
        defaultMessage(args: ValidationArguments): string {
          return `${args.property} must serialize to at most ${args.constraints[0]} bytes`;
        },
      },
    });
  };
}

export class EventIngestItemDto {
  @ApiProperty({ example: 'evt-550e8400-e29b-41d4-a716-446655440000' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  eventId: string;

  @ApiProperty({ enum: ALLOWED_EVENT_NAMES, example: 'page_view' })
  @IsString()
  @IsIn(ALLOWED_EVENT_NAMES)
  name: AllowedEventName;

  @ApiProperty({ example: 'anon-92f1a8c3' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  anonymousId: string;

  @ApiProperty({ example: 'sess-73b2d9e1' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  sessionId: string;

  @ApiProperty({ example: 'http://localhost:3000/tasks' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2048)
  url: string;

  @ApiPropertyOptional({ type: 'object', additionalProperties: true })
  @IsOptional()
  @IsObject()
  @MaxSerializedBytes(4096)
  properties?: Record<string, unknown>;

  @ApiProperty({ example: '2026-12-17T10:00:00.000Z' })
  @IsDateString()
  clientTs: string;
}

export class BatchEventsDto {
  @ApiProperty({ type: [EventIngestItemDto], minItems: 1, maxItems: 50 })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => EventIngestItemDto)
  events: EventIngestItemDto[];
}

export class ListEventsQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 25, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 25;

  @ApiPropertyOptional({ enum: ALLOWED_EVENT_NAMES })
  @IsOptional()
  @IsIn(ALLOWED_EVENT_NAMES)
  name?: AllowedEventName;

  @ApiPropertyOptional({ description: 'Filter by userId UUID' })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  userId?: string;

  @ApiPropertyOptional({ description: 'ISO start timestamp inclusive' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ description: 'ISO end timestamp inclusive' })
  @IsOptional()
  @IsDateString()
  to?: string;
}

export class EventStatsQueryDto {
  @ApiPropertyOptional({ default: 14, minimum: 1, maximum: 90 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(90)
  days?: number = 14;

  @ApiPropertyOptional({ enum: ALLOWED_EVENT_NAMES })
  @IsOptional()
  @IsIn(ALLOWED_EVENT_NAMES)
  name?: AllowedEventName;
}

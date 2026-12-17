import {
  Body,
  Controller,
  Delete,
  Get,
  Module,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import {
  CreateTaskDto,
  ListTasksQueryDto,
  UpdateTaskDto,
} from './dto/tasks.dto.js';
import { TasksService } from './tasks.service.js';

@ApiTags('Tasks')
@ApiCookieAuth('access_token')
@UseGuards(JwtAuthGuard)
@Controller('tasks')
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  @Get()
  @ApiOperation({ summary: 'List visible tasks with filtering, search, sort, and pagination' })
  @ApiOkResponse({ description: 'Paginated tasks list' })
  @ApiBadRequestResponse({ description: 'Invalid filter or sort query parameter' })
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListTasksQueryDto,
  ) {
    return this.tasksService.list(user, query);
  }

  @Post()
  @ApiOperation({ summary: 'Create a task owned by the authenticated user' })
  @ApiCreatedResponse({ description: 'Created task' })
  @ApiBadRequestResponse({ description: 'Validation error or unknown assigneeId' })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateTaskDto,
  ) {
    return this.tasksService.create(user, dto);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Fetch a single visible task by ID' })
  @ApiOkResponse({ description: 'Hydrated task details' })
  @ApiForbiddenResponse({ description: 'Task outside user visibility scope' })
  @ApiNotFoundResponse({ description: 'Task not found' })
  async getOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.tasksService.getById(user, id);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Update task (full edit for creator/admin; status-only for non-creator assignee)',
  })
  @ApiOkResponse({ description: 'Updated task' })
  @ApiForbiddenResponse({ description: 'Insufficient task mutation permissions' })
  @ApiNotFoundResponse({ description: 'Task not found' })
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateTaskDto,
  ) {
    return this.tasksService.update(user, id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete task (creator or admin only)' })
  @ApiOkResponse({ description: 'Task deleted' })
  @ApiForbiddenResponse({ description: 'Only creator or admin can delete' })
  @ApiNotFoundResponse({ description: 'Task not found' })
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.tasksService.remove(user, id);
  }
}

@Module({
  controllers: [TasksController],
  providers: [TasksService],
  exports: [TasksService],
})
export class TasksModule {}

import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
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
import { PrismaService } from '../database/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { Role } from '../generated/prisma/enums.js';
import { TasksModule } from '../tasks/tasks.module.js';
import { canViewTask } from '../tasks/tasks.policy.js';
import { TasksService } from '../tasks/tasks.service.js';
import {
  CreateCommentDto,
  ListCommentsQueryDto,
  UpdateCommentDto,
} from './dto/comments.dto.js';

const COMMENT_HYDRATED_SELECT = {
  id: true,
  taskId: true,
  authorId: true,
  body: true,
  author: {
    select: {
      id: true,
      name: true,
    },
  },
  createdAt: true,
  updatedAt: true,
} as const satisfies Prisma.CommentSelect;

@Injectable()
export class CommentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tasksService: TasksService,
  ) {}

  async listForTask(
    user: AuthenticatedUser,
    taskId: string,
    query: ListCommentsQueryDto,
  ) {
    await this.tasksService.assertTaskVisible(user, taskId);

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      this.prisma.comment.findMany({
        where: { taskId },
        orderBy: { createdAt: 'asc' },
        skip,
        take: limit,
        select: COMMENT_HYDRATED_SELECT,
      }),
      this.prisma.comment.count({ where: { taskId } }),
    ]);

    return {
      items,
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async createForTask(
    user: AuthenticatedUser,
    taskId: string,
    dto: CreateCommentDto,
  ) {
    await this.tasksService.assertTaskVisible(user, taskId);

    return this.prisma.comment.create({
      data: {
        taskId,
        authorId: user.id,
        body: dto.body,
      },
      select: COMMENT_HYDRATED_SELECT,
    });
  }

  async update(
    user: AuthenticatedUser,
    commentId: string,
    dto: UpdateCommentDto,
  ) {
    await this.assertCanMutateComment(user, commentId);

    return this.prisma.comment.update({
      where: { id: commentId },
      data: { body: dto.body },
      select: COMMENT_HYDRATED_SELECT,
    });
  }

  async remove(user: AuthenticatedUser, commentId: string) {
    await this.assertCanMutateComment(user, commentId);

    await this.prisma.comment.delete({ where: { id: commentId } });
    return { deleted: true, id: commentId };
  }

  private async assertCanMutateComment(
    user: AuthenticatedUser,
    commentId: string,
  ): Promise<void> {
    const comment = await this.prisma.comment.findUnique({
      where: { id: commentId },
      select: {
        id: true,
        authorId: true,
        task: {
          select: {
            creatorId: true,
            assigneeId: true,
          },
        },
      },
    });

    if (!comment) {
      throw new NotFoundException('Comment not found');
    }

    if (user.role === Role.ADMIN) {
      return;
    }

    if (!canViewTask(user, comment.task)) {
      throw new ForbiddenException('You do not have access to this task');
    }

    if (comment.authorId !== user.id) {
      throw new ForbiddenException('Only the comment author or an admin can modify this comment');
    }
  }
}

@ApiTags('Comments')
@ApiCookieAuth('access_token')
@UseGuards(JwtAuthGuard)
@Controller()
export class CommentsController {
  constructor(private readonly commentsService: CommentsService) {}

  @Get('tasks/:id/comments')
  @ApiOperation({ summary: 'List paginated comments for a visible task (chronological)' })
  @ApiOkResponse({ description: 'Paginated comments list' })
  @ApiForbiddenResponse({ description: 'Parent task not visible to user' })
  @ApiNotFoundResponse({ description: 'Parent task not found' })
  async listTaskComments(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) taskId: string,
    @Query() query: ListCommentsQueryDto,
  ) {
    return this.commentsService.listForTask(user, taskId, query);
  }

  @Post('tasks/:id/comments')
  @ApiOperation({ summary: 'Add a comment to a visible task' })
  @ApiCreatedResponse({ description: 'Created comment' })
  @ApiForbiddenResponse({ description: 'Parent task not visible to user' })
  @ApiNotFoundResponse({ description: 'Parent task not found' })
  async createTaskComment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) taskId: string,
    @Body() dto: CreateCommentDto,
  ) {
    return this.commentsService.createForTask(user, taskId, dto);
  }

  @Patch('comments/:id')
  @ApiOperation({ summary: 'Edit comment body (author with visible task or ADMIN)' })
  @ApiOkResponse({ description: 'Updated comment' })
  @ApiForbiddenResponse({ description: 'Insufficient comment permissions' })
  @ApiNotFoundResponse({ description: 'Comment not found' })
  async updateComment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) commentId: string,
    @Body() dto: UpdateCommentDto,
  ) {
    return this.commentsService.update(user, commentId, dto);
  }

  @Delete('comments/:id')
  @ApiOperation({ summary: 'Delete comment (author with visible task or ADMIN)' })
  @ApiOkResponse({ description: 'Comment deleted' })
  @ApiForbiddenResponse({ description: 'Insufficient comment permissions' })
  @ApiNotFoundResponse({ description: 'Comment not found' })
  async deleteComment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) commentId: string,
  ) {
    return this.commentsService.remove(user, commentId);
  }
}

@Module({
  imports: [TasksModule],
  controllers: [CommentsController],
  providers: [CommentsService],
  exports: [CommentsService],
})
export class CommentsModule {}

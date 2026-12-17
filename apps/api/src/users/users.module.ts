import { Controller, Get, Injectable, Module, UseGuards } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { PrismaService } from '../database/prisma.service.js';
import { Role } from '../generated/prisma/enums.js';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async listAll() {
    const items = await this.prisma.user.findMany({
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        createdAt: true,
      },
    });
    return { items };
  }

  async listOptions() {
    const items = await this.prisma.user.findMany({
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
      },
    });
    return { items };
  }
}

@ApiTags('Users')
@ApiCookieAuth('access_token')
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'List all user accounts (ADMIN only)' })
  @ApiOkResponse({ description: 'List of user accounts' })
  @ApiForbiddenResponse({ description: 'Requires ADMIN role' })
  async listUsers() {
    return this.usersService.listAll();
  }

  @Get('options')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'List id and name directory options for assignee filters' })
  @ApiOkResponse({ description: 'Lightweight user options ordered by name' })
  async listUserOptions() {
    return this.usersService.listOptions();
  }
}

@Module({
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}

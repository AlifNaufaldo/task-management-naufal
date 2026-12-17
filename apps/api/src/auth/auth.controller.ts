import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { getEnv } from '../config/env.js';
import { AuthService } from './auth.service.js';
import type { AuthenticatedUser } from './auth.types.js';
import {
  clearAuthCookies,
  REFRESH_COOKIE_NAME,
  setAuthCookies,
} from './cookie.util.js';
import { CurrentUser } from './decorators/current-user.decorator.js';
import { LoginDto, RegisterDto } from './dto/auth.dto.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';

const authLimit = () => (getEnv().NODE_ENV === 'test' ? 5000 : 30);

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @Throttle({ default: { ttl: 60_000, limit: authLimit } })
  @ApiOperation({ summary: 'Register a standard USER account and set auth cookies' })
  @ApiCreatedResponse({ description: 'Account created and cookies issued' })
  @ApiConflictResponse({ description: 'Email already registered' })
  async register(
    @Body() dto: RegisterDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const session = await this.authService.register(dto);
    setAuthCookies(res, {
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
    });
    return { user: session.user };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { ttl: 60_000, limit: authLimit } })
  @ApiOperation({ summary: 'Authenticate with email and password' })
  @ApiOkResponse({ description: 'Authenticated and cookies issued' })
  @ApiUnauthorizedResponse({ description: 'Invalid credentials' })
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const session = await this.authService.login(dto);
    setAuthCookies(res, {
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
    });
    return { user: session.user };
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { ttl: 60_000, limit: authLimit } })
  @ApiCookieAuth('refresh_token')
  @ApiOperation({ summary: 'Rotate refresh token cookie and issue fresh access token' })
  @ApiOkResponse({ description: 'Tokens rotated' })
  @ApiUnauthorizedResponse({ description: 'Invalid, expired, or reused refresh token' })
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const rawRefresh = (req.cookies as Record<string, unknown> | undefined)?.[
      REFRESH_COOKIE_NAME
    ];
    const token = typeof rawRefresh === 'string' ? rawRefresh : undefined;

    try {
      const session = await this.authService.refresh(token);
      setAuthCookies(res, {
        accessToken: session.accessToken,
        refreshToken: session.refreshToken,
      });
      return { user: session.user };
    } catch (err) {
      clearAuthCookies(res);
      throw err;
    }
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke refresh token family if present and clear cookies' })
  @ApiOkResponse({ description: 'Logged out' })
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const rawRefresh = (req.cookies as Record<string, unknown> | undefined)?.[
      REFRESH_COOKIE_NAME
    ];
    const token = typeof rawRefresh === 'string' ? rawRefresh : undefined;
    await this.authService.logout(token);
    clearAuthCookies(res);
    return { ok: true };
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiCookieAuth('access_token')
  @ApiOperation({ summary: 'Fetch current authenticated user profile' })
  @ApiOkResponse({ description: 'Current user profile' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
  async me(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.getMe(user.id);
  }
}

import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { getEnv } from '../../config/env.js';
import type { AccessJwtPayload, AuthenticatedUser } from '../auth.types.js';
import { ACCESS_COOKIE_NAME } from '../cookie.util.js';

export function verifyAccessCookie(
  jwtService: JwtService,
  req: Request,
): AuthenticatedUser | null {
  const rawToken = (req.cookies as Record<string, unknown> | undefined)?.[
    ACCESS_COOKIE_NAME
  ];
  if (typeof rawToken !== 'string' || rawToken.length === 0) {
    return null;
  }

  try {
    const payload = jwtService.verify<AccessJwtPayload>(rawToken, {
      secret: getEnv().JWT_ACCESS_SECRET,
    });
    if (!payload?.sub || !payload.email || !payload.role) {
      return null;
    }
    return {
      id: payload.sub,
      email: payload.email,
      role: payload.role,
      name: payload.name,
    };
  } catch {
    return null;
  }
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwtService: JwtService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedUser }>();
    const user = verifyAccessCookie(this.jwtService, req);
    if (!user) {
      throw new UnauthorizedException('Authentication required');
    }
    req.user = user;
    return true;
  }
}

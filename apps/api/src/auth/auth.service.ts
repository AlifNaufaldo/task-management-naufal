import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import argon2 from 'argon2';
import { getEnv } from '../config/env.js';
import { PrismaService } from '../database/prisma.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { Role } from '../generated/prisma/enums.js';
import type { AccessJwtPayload } from './auth.types.js';
import type { LoginDto, RegisterDto } from './dto/auth.dto.js';
import {
  classifyRefreshToken,
  computeRefreshExpiry,
  generateRefreshToken,
  hashRefreshToken,
  newTokenFamilyId,
} from './token-family.js';

export type PublicUserSummary = {
  id: string;
  email: string;
  name: string;
  role: Role;
};

export type PublicUserProfile = PublicUserSummary & {
  createdAt: Date;
};

export type AuthSessionResult = {
  user: PublicUserSummary;
  accessToken: string;
  refreshToken: string;
};

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async register(dto: RegisterDto): Promise<AuthSessionResult> {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('Email is already registered');
    }

    const passwordHash = await argon2.hash(dto.password);

    let createdUser: PublicUserSummary;
    try {
      createdUser = await this.prisma.user.create({
        data: {
          email,
          name: dto.name.trim(),
          passwordHash,
          role: Role.USER,
        },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
        },
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException('Email is already registered');
      }
      throw err;
    }

    return this.issueNewSession(createdUser);
  }

  async login(dto: LoginDto): Promise<AuthSessionResult> {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        passwordHash: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const validPassword = await argon2.verify(user.passwordHash, dto.password);
    if (!validPassword) {
      throw new UnauthorizedException('Invalid email or password');
    }

    return this.issueNewSession({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });
  }

  async refresh(rawRefreshToken: string | undefined): Promise<AuthSessionResult> {
    if (!rawRefreshToken || rawRefreshToken.length === 0) {
      throw new UnauthorizedException('Missing refresh token');
    }

    const tokenHash = hashRefreshToken(rawRefreshToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        userId: true,
        familyId: true,
        expiresAt: true,
        revokedAt: true,
      },
    });

    const now = new Date();
    const state = classifyRefreshToken(stored, now);

    if (state.kind === 'missing') {
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (state.kind === 'reuse') {
      await this.revokeFamily(state.familyId, now);
      throw new UnauthorizedException(
        'Refresh token reuse detected; session revoked',
      );
    }

    if (state.kind === 'expired') {
      await this.prisma.refreshToken.updateMany({
        where: { id: state.id, revokedAt: null },
        data: { revokedAt: now },
      });
      throw new UnauthorizedException('Refresh token expired');
    }

    const nextRawRefresh = generateRefreshToken();
    const nextHash = hashRefreshToken(nextRawRefresh);
    const nextExpiresAt = computeRefreshExpiry(now);

    const user = await this.prisma.$transaction(async (tx) => {
      const revoked = await tx.refreshToken.updateMany({
        where: { id: state.id, revokedAt: null },
        data: { revokedAt: now },
      });

      if (revoked.count === 0) {
        await tx.refreshToken.updateMany({
          where: { familyId: state.familyId, revokedAt: null },
          data: { revokedAt: now },
        });
        return null;
      }

      const foundUser = await tx.user.findUnique({
        where: { id: state.userId },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
        },
      });

      if (!foundUser) {
        return null;
      }

      await tx.refreshToken.create({
        data: {
          userId: foundUser.id,
          tokenHash: nextHash,
          familyId: state.familyId,
          expiresAt: nextExpiresAt,
        },
      });

      return foundUser;
    });

    if (!user) {
      throw new UnauthorizedException(
        'Refresh token reuse detected; session revoked',
      );
    }

    return {
      user,
      accessToken: this.signAccessToken(user),
      refreshToken: nextRawRefresh,
    };
  }

  async logout(rawRefreshToken: string | undefined): Promise<void> {
    if (!rawRefreshToken || rawRefreshToken.length === 0) {
      return;
    }

    const tokenHash = hashRefreshToken(rawRefreshToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      select: { familyId: true },
    });

    if (stored) {
      await this.revokeFamily(stored.familyId, new Date());
    }
  }

  async getMe(userId: string): Promise<PublicUserProfile> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        createdAt: true,
      },
    });
    if (!user) {
      throw new UnauthorizedException('User account not found');
    }
    return user;
  }

  private async revokeFamily(familyId: string, now: Date): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: now },
    });
  }

  private async issueNewSession(
    user: PublicUserSummary,
  ): Promise<AuthSessionResult> {
    const now = new Date();
    const rawRefreshToken = generateRefreshToken();
    const tokenHash = hashRefreshToken(rawRefreshToken);
    const familyId = newTokenFamilyId();

    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash,
        familyId,
        expiresAt: computeRefreshExpiry(now),
      },
    });

    return {
      user,
      accessToken: this.signAccessToken(user),
      refreshToken: rawRefreshToken,
    };
  }

  private signAccessToken(user: PublicUserSummary): string {
    const payload: AccessJwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      name: user.name,
    };
    return this.jwtService.sign(payload, {
      secret: getEnv().JWT_ACCESS_SECRET,
      expiresIn: '15m',
    });
  }
}

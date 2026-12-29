import type { UserWithRoles } from '../users/user.repository.js';
import type { LoginInput, RegisterInput, RefreshInput } from './auth.dto.js';
import { toUserResponse, type UserResponseDTO } from '../users/user.dto.js';
import { ConflictError, NotFoundError, UnauthorizedError } from '../../common/errors/AppError.js';
import {
  refreshTokenRepository,
  type RefreshTokenRepository,
} from './refresh-token.repository.js';
import { userRepository, type UserRepository } from '../users/user.repository.js';
import { hashPassword, verifyPassword } from '../../common/utils/password.js';
import { hashToken, issueTokenPair, verifyRefreshToken } from '../../common/utils/token.js';

export interface AuthResult {
  user: UserResponseDTO;
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export class AuthService {
  constructor(
    private readonly users: UserRepository,
    private readonly refreshTokens: RefreshTokenRepository,
  ) {}

  async register(input: RegisterInput): Promise<AuthResult> {
    const existing = await this.users.findByEmail(input.email);
    if (existing) {
      throw new ConflictError('Email already in use');
    }

    const passwordHash = await hashPassword(input.password);
    const user = await this.users.create({
      email: input.email,
      name: input.name,
      passwordHash,
      // Đăng ký công khai luôn gán CUSTOMER, tránh leo thang đặc quyền.
      userRoles: { create: [{ role: { connect: { code: 'CUSTOMER' } } }] },
    });

    return this.issueTokens(user);
  }

  async login(input: LoginInput): Promise<AuthResult> {
    const user = await this.users.findByEmail(input.email);
    if (!user || !(await verifyPassword(user.passwordHash, input.password))) {
      throw new UnauthorizedError('Invalid email or password');
    }

    return this.issueTokens(user);
  }

  async refresh(input: RefreshInput): Promise<AuthResult> {
    const payload = verifyRefreshToken(input.refreshToken);
    const tokenHash = hashToken(input.refreshToken);
    const record = await this.refreshTokens.findByTokenHash(tokenHash);

    if (!record || record.revokedAt || record.expiresAt <= new Date() || record.userId !== payload.sub) {
      throw new UnauthorizedError('Invalid or revoked refresh token');
    }

    const user = await this.users.findById(payload.sub);
    if (!user) {
      throw new NotFoundError('Account no longer exists');
    }
    if (user.status !== 'ACTIVE') {
      throw new UnauthorizedError('Account is suspended');
    }

    const tokens = issueTokenPair({ id: user.id, roles: user.userRoles.map((ur) => ur.role.code) });
    await this.refreshTokens.rotate(record, {
      tokenHash: hashToken(tokens.refreshToken),
      userId: user.id,
      expiresAt: tokens.expiresAt,
    });

    return {
      user: toUserResponse(user),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresIn: tokens.expiresIn,
    };
  }

  async logout(input: RefreshInput): Promise<void> {
    verifyRefreshToken(input.refreshToken);
    const record = await this.refreshTokens.findByTokenHash(hashToken(input.refreshToken));
    if (record && !record.revokedAt) {
      await this.refreshTokens.revoke(record);
    }
  }

  async me(userId: string): Promise<UserResponseDTO> {
    const user = await this.users.findById(userId);
    if (!user) {
      throw new NotFoundError('User not found');
    }
    return toUserResponse(user);
  }

  private async issueTokens(user: UserWithRoles): Promise<AuthResult> {
    const tokens = issueTokenPair({ id: user.id, roles: user.userRoles.map((ur) => ur.role.code) });
    await this.refreshTokens.create({
      tokenHash: hashToken(tokens.refreshToken),
      userId: user.id,
      expiresAt: tokens.expiresAt,
    });

    return {
      user: toUserResponse(user),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresIn: tokens.expiresIn,
    };
  }
}

export const authService = new AuthService(userRepository, refreshTokenRepository);

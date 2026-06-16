import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import type { LoginDto, Permission } from '@noteme/shared';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findFirst({
      where: { email: dto.email, active: true },
      include: { role: { include: { permissions: true } } },
    });
    if (!user || !(await bcrypt.compare(dto.password, user.passwordHash))) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const permissions = (user.role?.permissions ?? []).map((p) => p.key) as Permission[];
    const token = await this.jwt.signAsync({
      sub: user.id,
      rid: user.restaurantId,
      perms: permissions,
    });

    return {
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        restaurantId: user.restaurantId,
        role: user.role?.name ?? null,
        permissions,
      },
    };
  }
}

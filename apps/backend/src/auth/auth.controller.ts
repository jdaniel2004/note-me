import { Body, Controller, Get, Post, UseGuards, UsePipes } from '@nestjs/common';
import { LoginDto } from '@noteme/shared';
import { AuthService } from './auth.service';
import { ZodValidationPipe } from '../common/zod.pipe';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { CurrentUser, type AuthUser } from '../common/auth-context';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('login')
  @UsePipes(new ZodValidationPipe(LoginDto))
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() user: AuthUser) {
    return user;
  }
}

import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  CreateUserDto,
  Permission,
  UpdateSettingsDto,
  UpdateUserDto,
} from '@noteme/shared';
import { AdminService } from './admin.service';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { PermissionsGuard } from '../common/permissions.guard';
import {
  CurrentUser,
  RequirePermissions,
  type AuthUser,
} from '../common/auth-context';
import { ZodValidationPipe } from '../common/zod.pipe';

@Controller('admin')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('analytics')
  @RequirePermissions(Permission.ADMIN_ANALYTICS)
  analytics(
    @CurrentUser() user: AuthUser,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.admin.analytics(user.restaurantId, from, to);
  }

  @Get('settings')
  @RequirePermissions(Permission.ADMIN_SETTINGS)
  getSettings(@CurrentUser() user: AuthUser) {
    return this.admin.getSettings(user.restaurantId);
  }

  @Put('settings')
  @RequirePermissions(Permission.ADMIN_SETTINGS)
  updateSettings(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(UpdateSettingsDto)) dto: UpdateSettingsDto,
  ) {
    return this.admin.updateSettings(user.restaurantId, dto);
  }

  @Get('permissions')
  @RequirePermissions(Permission.ADMIN_USERS)
  permissions() {
    return this.admin.permissionsCatalog();
  }

  @Get('roles')
  @RequirePermissions(Permission.ADMIN_USERS)
  roles(@CurrentUser() user: AuthUser) {
    return this.admin.roles(user.restaurantId);
  }

  @Get('users')
  @RequirePermissions(Permission.ADMIN_USERS)
  users(@CurrentUser() user: AuthUser) {
    return this.admin.users(user.restaurantId);
  }

  @Post('users')
  @RequirePermissions(Permission.ADMIN_USERS)
  createUser(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(CreateUserDto)) dto: CreateUserDto,
  ) {
    return this.admin.createUser(user.restaurantId, dto);
  }

  @Patch('users/:id')
  @RequirePermissions(Permission.ADMIN_USERS)
  updateUser(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(UpdateUserDto)) dto: UpdateUserDto,
  ) {
    return this.admin.updateUser(user.restaurantId, id, dto);
  }
}

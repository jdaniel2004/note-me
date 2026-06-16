import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  CreateRoomDto,
  CreateTableDto,
  MergeTablesDto,
  Permission,
  UnmergeTableDto,
  UpdateTableDto,
} from '@noteme/shared';
import { FloorService } from './floor.service';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { PermissionsGuard } from '../common/permissions.guard';
import {
  CurrentUser,
  RequirePermissions,
  type AuthUser,
} from '../common/auth-context';
import { ZodValidationPipe } from '../common/zod.pipe';

@Controller()
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class FloorController {
  constructor(private readonly floor: FloorService) {}

  @Get('tables/counter')
  @RequirePermissions(Permission.POS_USE)
  counter(@CurrentUser() u: AuthUser) {
    return this.floor.getCounter(u.restaurantId);
  }

  @Post('rooms')
  @RequirePermissions(Permission.POS_MANAGE_TABLES)
  createRoom(@CurrentUser() u: AuthUser, @Body(new ZodValidationPipe(CreateRoomDto)) dto: CreateRoomDto) {
    return this.floor.createRoom(u.restaurantId, dto);
  }

  @Post('tables')
  @RequirePermissions(Permission.POS_MANAGE_TABLES)
  createTable(@CurrentUser() u: AuthUser, @Body(new ZodValidationPipe(CreateTableDto)) dto: CreateTableDto) {
    return this.floor.createTable(u.restaurantId, dto);
  }

  @Patch('tables/:id')
  @RequirePermissions(Permission.POS_MANAGE_TABLES)
  updateTable(
    @CurrentUser() u: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(UpdateTableDto)) dto: UpdateTableDto,
  ) {
    return this.floor.updateTable(u.restaurantId, id, dto);
  }

  @Delete('tables/:id')
  @RequirePermissions(Permission.POS_MANAGE_TABLES)
  deleteTable(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.floor.deleteTable(u.restaurantId, id);
  }

  @Post('tables/merge')
  @RequirePermissions(Permission.POS_MANAGE_TABLES)
  merge(@CurrentUser() u: AuthUser, @Body(new ZodValidationPipe(MergeTablesDto)) dto: MergeTablesDto) {
    return this.floor.merge(u.restaurantId, dto);
  }

  @Post('tables/unmerge')
  @RequirePermissions(Permission.POS_MANAGE_TABLES)
  unmerge(@CurrentUser() u: AuthUser, @Body(new ZodValidationPipe(UnmergeTableDto)) dto: UnmergeTableDto) {
    return this.floor.unmerge(u.restaurantId, dto);
  }
}

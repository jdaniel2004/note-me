import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Permission } from '@noteme/shared';

/** Shape of the verified JWT, attached to req.user by JwtAuthGuard. */
export interface AuthUser {
  userId: string;
  restaurantId: string;
  permissions: Permission[];
}

export const PERMISSIONS_KEY = 'required_permissions';

/** Decorate a route/handler with the permissions it requires. */
export const RequirePermissions = (...perms: Permission[]) =>
  SetMetadata(PERMISSIONS_KEY, perms);

/** Inject the authenticated user into a handler param. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser => {
    const req = ctx.switchToHttp().getRequest();
    return req.user as AuthUser;
  },
);

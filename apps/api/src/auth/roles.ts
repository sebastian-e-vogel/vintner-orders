import {
  applyDecorators,
  type CanActivate,
  type ExecutionContext,
  Injectable,
  SetMetadata,
  UseGuards,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { CurrentUser, Role } from '@vintner/contracts';

const ROLES = 'roles';

// A class or method guard, so the global authentication guard always runs first.
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES, [
      context.getHandler(),
      context.getClass(),
    ]);
    const user = context
      .switchToHttp()
      .getRequest<{ user?: CurrentUser | null }>().user;
    return !!user && !!roles?.includes(user.role);
  }
}

/** Restricts a handler or controller to these roles; answers 403 otherwise. */
export const Roles = (...roles: Role[]) =>
  applyDecorators(SetMetadata(ROLES, roles), UseGuards(RolesGuard));

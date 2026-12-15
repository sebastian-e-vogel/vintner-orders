import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { CurrentUser, Role } from '@vintner/contracts';
import { Roles, RolesGuard } from './roles.js';

const user = (role: Role) => ({ role }) as CurrentUser;

function run(
  target: { handler?: () => void; cls?: new () => unknown },
  currentUser: CurrentUser | null | undefined,
) {
  const context = {
    getHandler: () => target.handler ?? (() => undefined),
    getClass: () => target.cls ?? class {},
    switchToHttp: () => ({ getRequest: () => ({ user: currentUser }) }),
  } as unknown as ExecutionContext;
  return new RolesGuard(new Reflector()).canActivate(context);
}

describe('RolesGuard', () => {
  class Admin {
    @Roles('admin')
    change() {}
    @Roles('admin', 'sales_rep')
    both() {}
  }
  const change = Admin.prototype.change;

  it('lets a listed role through', () => {
    expect(run({ handler: change }, user('admin'))).toBe(true);
    expect(run({ handler: Admin.prototype.both }, user('sales_rep'))).toBe(
      true,
    );
  });

  it('denies a role that is not listed', () => {
    expect(run({ handler: change }, user('sales_rep'))).toBe(false);
  });

  it('denies when there is no user', () => {
    expect(run({ handler: change }, null)).toBe(false);
    expect(run({ handler: change }, undefined)).toBe(false);
  });

  it('denies when no roles are set', () => {
    expect(run({}, user('admin'))).toBe(false);
  });

  it('uses the class roles, and the handler roles win over them', () => {
    @Roles('sales_rep')
    class Controller {
      @Roles('admin')
      own() {}
      inherited() {}
    }
    const cls = Controller;
    expect(
      run({ cls, handler: Controller.prototype.inherited }, user('sales_rep')),
    ).toBe(true);
    expect(
      run({ cls, handler: Controller.prototype.own }, user('sales_rep')),
    ).toBe(false);
    expect(run({ cls, handler: Controller.prototype.own }, user('admin'))).toBe(
      true,
    );
  });
});

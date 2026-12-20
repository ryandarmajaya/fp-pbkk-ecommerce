import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';

const ctx = (user?: object) =>
  ({
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  }) as unknown as ExecutionContext;

describe('RolesGuard (unit)', () => {
  const reflector = { getAllAndOverride: jest.fn() };
  const guard = new RolesGuard(reflector as unknown as Reflector);

  it('tanpa @Roles -> lolos', () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);
    expect(guard.canActivate(ctx())).toBe(true);
    reflector.getAllAndOverride.mockReturnValue([]);
    expect(guard.canActivate(ctx())).toBe(true);
  });

  it('role cocok -> lolos, tidak cocok / tanpa user -> 403', () => {
    reflector.getAllAndOverride.mockReturnValue(['ADMIN']);
    expect(guard.canActivate(ctx({ role: 'ADMIN' }))).toBe(true);
    expect(() => guard.canActivate(ctx({ role: 'CUSTOMER' }))).toThrow(
      ForbiddenException,
    );
    expect(() => guard.canActivate(ctx())).toThrow(ForbiddenException);
  });
});

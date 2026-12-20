import { ArgumentsHost } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { PrismaExceptionFilter } from './prisma-exception.filter';

describe('PrismaExceptionFilter (unit)', () => {
  const filter = new PrismaExceptionFilter();
  const json = jest.fn();
  const status = jest.fn(() => ({ json }));
  const host = {
    switchToHttp: () => ({ getResponse: () => ({ status }) }),
  } as unknown as ArgumentsHost;
  const err = (code: string) =>
    new Prisma.PrismaClientKnownRequestError('x', {
      code,
      clientVersion: 'test',
    });

  beforeEach(() => jest.clearAllMocks());

  it.each([
    ['P2002', 409],
    ['P2025', 404],
    ['P2003', 400],
    ['P2004', 400],
  ])('%s -> %i', (code, expected) => {
    filter.catch(err(code), host);
    expect(status).toHaveBeenCalledWith(expected);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: expected }),
    );
  });

  it('kode lain -> 500 tanpa detail internal', () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const logger = (filter as unknown as { logger: { error: jest.Mock } })
      .logger;
    jest.spyOn(logger, 'error').mockImplementation(() => undefined);
    filter.catch(err('P1001'), host);
    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith({
      statusCode: 500,
      message: 'Terjadi kesalahan pada database',
    });
  });
});

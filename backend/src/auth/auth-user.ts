import type { Role } from '../generated/prisma/client';

export type { Role };
export const ROLES = ['CUSTOMER', 'SELLER', 'ADMIN'] as const satisfies Role[];

// Isi req.user setelah token diperiksa.
export interface AuthUser {
  id: string;
  email: string;
  role: Role;
}

// Isi access token.
export interface JwtPayload {
  sub: string;
  email: string;
  role: Role;
}

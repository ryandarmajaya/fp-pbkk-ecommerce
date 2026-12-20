import { User } from '../generated/prisma/client';

export type PublicUser = Omit<User, 'password'>;

// Membuang password sebelum user dikirim ke client.
export function toPublicUser(user: User): PublicUser {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { password, ...rest } = user;
  return rest;
}

// Kolom penjual yang boleh dilihat umum.
export const SELLER_SUMMARY = {
  select: { id: true, name: true, storeName: true },
} as const;

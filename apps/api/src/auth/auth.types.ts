import type { Role } from '../generated/prisma/enums.js';

export type AccessJwtPayload = {
  sub: string;
  email: string;
  role: Role;
  name: string;
};

export type AuthenticatedUser = {
  id: string;
  email: string;
  role: Role;
  name: string;
};

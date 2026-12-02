import { AdminRole } from "../config/constants";


export interface AuthPayload {
  sub: string;
  role: string;
  actorType: 'USER' | 'ADMIN';
}

export interface AdminJwt extends AuthPayload {
  actorType: 'ADMIN';
  role: AdminRole;
}

export interface UserJwt extends AuthPayload {
  actorType: 'USER';
  role: 'USER';
}
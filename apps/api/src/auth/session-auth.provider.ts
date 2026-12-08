import {
  AuthenticationRegistry,
  SessionCookieProvider,
  type SessionRecord,
} from '@nestjs/authentication';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { CurrentUser } from '@vintner/contracts';
import { Repository } from 'typeorm';
import { AppUser } from '../database/entities/index.js';
import { toCurrentUser } from './current-user.js';

// Loads the user of a live session; a deleted user ends the session.
@Injectable()
export class SessionAuth extends SessionCookieProvider<CurrentUser> {
  constructor(
    @InjectRepository(AppUser) private readonly users: Repository<AppUser>,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  protected async validate(session: SessionRecord) {
    const user = await this.users.findOneBy({ id: session.userId });
    return user ? toCurrentUser(user) : null;
  }
}

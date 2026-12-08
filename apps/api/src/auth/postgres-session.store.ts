import {
  AuthenticationStorage,
  type SessionRecord,
  type SessionStore,
} from '@nestjs/authentication';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Repository } from 'typeorm';
import { AppSession } from '../database/entities/index.js';

const toRecord = (row: AppSession): SessionRecord => ({
  id: row.id,
  userId: row.userId,
  createdAt: row.createdAt,
  expiresAt: row.expiresAt,
  lastActiveAt: row.lastActiveAt,
  ...(row.mfa ? { mfa: row.mfa } : {}),
  ...(row.metadata ? { metadata: row.metadata } : {}),
});

@Injectable()
export class PostgresSessionStore implements SessionStore {
  constructor(
    @InjectRepository(AppSession)
    private readonly sessions: Repository<AppSession>,
    storage: AuthenticationStorage,
  ) {
    storage.registerSource({ sessions: this });
  }

  async getSession(id: string) {
    const row = await this.sessions.findOneBy({ id });
    return row ? toRecord(row) : undefined;
  }

  async createSession(record: SessionRecord) {
    // Keeps the table bounded. "Now" is the new session's creation time: the store never reads its own clock.
    await this.sessions.delete({ expiresAt: LessThan(record.createdAt) });
    await this.sessions.insert({
      id: record.id,
      userId: record.userId,
      createdAt: record.createdAt,
      expiresAt: record.expiresAt,
      lastActiveAt: record.lastActiveAt,
      mfa: record.mfa ?? null,
      // TypeORM's deep-partial insert type rejects a plain JSON record.
      metadata: (record.metadata ?? null) as never,
    });
  }

  async touchSession(id: string, lastActiveAt: Date) {
    // One conditional write: never revives a deleted session, never moves back.
    await this.sessions
      .createQueryBuilder()
      .update()
      .set({ lastActiveAt })
      .where('id = :id AND last_active_at < :lastActiveAt', {
        id,
        lastActiveAt,
      })
      .execute();
  }

  async deleteSession(id: string) {
    const result = await this.sessions.delete({ id });
    return (result.affected ?? 0) > 0;
  }

  async listUserSessions(userId: string) {
    return (await this.sessions.findBy({ userId })).map(toRecord);
  }

  async deleteUserSessions(userId: string) {
    await this.sessions.delete({ userId });
  }
}

import { AuthenticationModule } from '@nestjs/authentication';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppSession, AppUser } from '../database/entities/index.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { PostgresSessionStore } from './postgres-session.store.js';
import { SessionAuth } from './session-auth.provider.js';

@Module({
  imports: [
    AuthenticationModule.forRoot({
      // Only AuthController applies the guard until the web login lands.
      globalGuard: false,
      session: { idleTtl: '8h', absoluteTtl: '7d' },
    }),
    // No global throttler guard: only sign-in is limited.
    ThrottlerModule.forRoot({ throttlers: [{ ttl: 60_000, limit: 5 }] }),
    TypeOrmModule.forFeature([AppUser, AppSession]),
  ],
  controllers: [AuthController],
  providers: [AuthService, PostgresSessionStore, SessionAuth],
})
export class AuthModule {}

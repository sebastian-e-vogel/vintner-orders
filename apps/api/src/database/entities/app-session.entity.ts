import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  type Relation,
} from 'typeorm';
import { AppUser } from './app-user.entity.js';

@Entity('app_session')
export class AppSession {
  // SHA-256 of the cookie token; the token itself is never stored.
  @PrimaryColumn({ type: 'varchar' })
  id: string;

  @ManyToOne(() => AppUser, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: Relation<AppUser>;

  @Index()
  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'timestamptz' })
  createdAt: Date;

  @Index()
  @Column({ type: 'timestamptz' })
  expiresAt: Date;

  @Column({ type: 'timestamptz' })
  lastActiveAt: Date;

  // Unused until two-factor exists; the store contract round-trips it.
  @Column({ type: 'varchar', nullable: true })
  mfa: 'pending' | 'verified' | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, unknown> | null;
}

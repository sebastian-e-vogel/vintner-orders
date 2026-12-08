import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { SalesRep } from './sales-rep.entity.js';

// `user` is reserved in Postgres, hence the table name.
@Entity('app_user')
@Check('CHK_app_user_role', `"role" IN ('sales_rep', 'admin')`)
@Check(
  'CHK_app_user_rep_has_sales_rep',
  `("role" = 'sales_rep') = ("sales_rep_id" IS NOT NULL)`,
)
export class AppUser {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', unique: true })
  email: string;

  @Column({ type: 'varchar' })
  name: string;

  @Column({ type: 'varchar' })
  passwordHash: string;

  @Column({ type: 'varchar' })
  role: 'sales_rep' | 'admin';

  @ManyToOne(() => SalesRep, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'sales_rep_id' })
  salesRep: Relation<SalesRep> | null;

  // Unique: at most one user per rep. Null for admins.
  @Index({ unique: true })
  @Column({ type: 'uuid', nullable: true })
  salesRepId: string | null;
}

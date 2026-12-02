import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity()
export class SalesRep {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar' })
  name: string;

  @Column({ type: 'varchar', unique: true })
  email: string;
}

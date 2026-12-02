import type { MigrationInterface, QueryRunner } from 'typeorm';

// Customer search matches without accents.
export class EnableUnaccent1795044389165 implements MigrationInterface {
  name = 'EnableUnaccent1795044389165';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS unaccent`);
  }

  public async down(): Promise<void> {
    // No-op: the extension is shared with the wine search, so it stays.
  }
}

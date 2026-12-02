import type { MigrationInterface, QueryRunner } from 'typeorm';

// Serves GET /order-requests: Postgres scans it backward for newest first, no sort.
export class OrderRequestKeysetIndex1795044389163 implements MigrationInterface {
  name = 'OrderRequestKeysetIndex1795044389163';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX "IDX_order_request_created_at_id" ON "order_request" ("created_at", "id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_order_request_created_at_id"`);
  }
}

import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAuth1795044389166 implements MigrationInterface {
  name = 'CreateAuth1795044389166';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "app_user" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "email" character varying NOT NULL, "name" character varying NOT NULL, "password_hash" character varying NOT NULL, "role" character varying NOT NULL, "sales_rep_id" uuid, CONSTRAINT "UQ_app_user_email" UNIQUE ("email"), CONSTRAINT "CHK_app_user_role" CHECK ("role" IN ('sales_rep', 'admin')), CONSTRAINT "CHK_app_user_rep_has_sales_rep" CHECK (("role" = 'sales_rep') = ("sales_rep_id" IS NOT NULL)), CONSTRAINT "PK_app_user" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_39c96495dd3538a4c5fe34d4b4" ON "app_user" ("sales_rep_id")`,
    );
    await queryRunner.query(
      `ALTER TABLE "app_user" ADD CONSTRAINT "FK_39c96495dd3538a4c5fe34d4b4a" FOREIGN KEY ("sales_rep_id") REFERENCES "sales_rep"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `CREATE TABLE "app_session" ("id" character varying NOT NULL, "user_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL, "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "last_active_at" TIMESTAMP WITH TIME ZONE NOT NULL, "mfa" character varying, "metadata" jsonb, CONSTRAINT "PK_app_session" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_b4956d159d2d94c92510f0986a" ON "app_session" ("user_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_8bd0b3eb393863a2fbac3b70bc" ON "app_session" ("expires_at")`,
    );
    await queryRunner.query(
      `ALTER TABLE "app_session" ADD CONSTRAINT "FK_b4956d159d2d94c92510f0986a1" FOREIGN KEY ("user_id") REFERENCES "app_user"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "app_session"`);
    await queryRunner.query(`DROP TABLE "app_user"`);
  }
}

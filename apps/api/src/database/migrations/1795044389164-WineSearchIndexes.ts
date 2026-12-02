import type { MigrationInterface, QueryRunner } from 'typeorm';

// Serves GET /wines: the order index for browsing and paging, trigram indexes
// for the `q` substring match on name and sku (case and accent insensitive).
export class WineSearchIndexes1795044389164 implements MigrationInterface {
  name = 'WineSearchIndexes1795044389164';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS pg_trgm`);
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS unaccent`);
    // OR REPLACE: dropDatabase() in tests leaves functions behind.
    // unaccent() is only STABLE; an index expression needs an immutable wrapper.
    await queryRunner.query(
      `CREATE OR REPLACE FUNCTION immutable_unaccent(text) RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT AS $$ SELECT public.unaccent('public.unaccent'::regdictionary, $1) $$`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_wine_producer_name_vintage_id" ON "wine" ("producer", "name", "vintage", "id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_wine_name_trgm" ON "wine" USING gin (immutable_unaccent("name") gin_trgm_ops)`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_wine_sku_trgm" ON "wine" USING gin (immutable_unaccent("sku") gin_trgm_ops)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_wine_sku_trgm"`);
    await queryRunner.query(`DROP INDEX "IDX_wine_name_trgm"`);
    await queryRunner.query(`DROP INDEX "IDX_wine_producer_name_vintage_id"`);
    await queryRunner.query(`DROP FUNCTION immutable_unaccent(text)`);
    // unaccent is shared with another migration, so down leaves it installed.
    await queryRunner.query(`DROP EXTENSION pg_trgm`);
  }
}

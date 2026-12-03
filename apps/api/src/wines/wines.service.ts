import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { ProducerList, WinePage, WinesQuery } from '@vintner/contracts';
import { EntityManager, In, Repository } from 'typeorm';
import { invalidRequest } from '../common/invalid-request.js';
import { Wine } from '../database/entities/index.js';

@Injectable()
export class WinesService {
  constructor(
    @InjectRepository(Wine) private readonly wines: Repository<Wine>,
  ) {}

  // One page in producer, name, vintage (NULLS LAST), id order, served by the
  // (producer, name, vintage, id) index. The cursor is the id of the last wine.
  async list({
    q,
    producer,
    sku,
    cursor,
    limit,
  }: WinesQuery): Promise<WinePage> {
    const query = this.wines
      .createQueryBuilder('wine')
      .select([
        'wine.id',
        'wine.name',
        'wine.producer',
        'wine.vintage',
        'wine.region',
        'wine.sizeMl',
        'wine.sku',
        'wine.available',
      ])
      .orderBy('wine.producer', 'ASC')
      .addOrderBy('wine.name', 'ASC')
      .addOrderBy('wine.vintage', 'ASC', 'NULLS LAST')
      .addOrderBy('wine.id', 'ASC')
      .limit(limit + 1);
    if (producer) query.andWhere('wine.producer = :producer', { producer });
    if (sku) query.andWhere('wine.sku = :sku', { sku });
    if (q) {
      // q is a literal substring: escape the LIKE wildcards.
      const pattern = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
      query.andWhere(
        `(immutable_unaccent(wine.name) ILIKE immutable_unaccent(:pattern)
          OR immutable_unaccent(wine.sku) ILIKE immutable_unaccent(:pattern))`,
        { pattern },
      );
    }
    if (cursor) {
      const after = await this.wines.findOne({
        select: { producer: true, name: true, vintage: true },
        where: { id: cursor },
      });
      if (!after) throw invalidRequest({ cursor: 'Unknown cursor' });
      // The row comparison gives the index its start; the rest is exact and
      // handles a NULL vintage, which sorts after every vintage.
      query.andWhere(
        `(wine.producer, wine.name) >= (:cp, :cn) AND (
          wine.producer > :cp OR wine.name > :cn
          OR (:cv::int IS NOT NULL AND (wine.vintage > :cv OR wine.vintage IS NULL
              OR (wine.vintage = :cv AND wine.id > :cid)))
          OR (:cv::int IS NULL AND wine.vintage IS NULL AND wine.id > :cid))`,
        {
          cp: after.producer,
          cn: after.name,
          cv: after.vintage,
          cid: cursor,
        },
      );
    }
    const rows = await query.getMany();
    const items = rows.slice(0, limit);
    const nextCursor = rows.length > limit ? items[items.length - 1].id : null;
    return { items, nextCursor };
  }

  async listProducers(): Promise<ProducerList> {
    const rows = await this.wines
      .createQueryBuilder('wine')
      .select('wine.producer', 'producer')
      .distinct(true)
      .orderBy('wine.producer', 'ASC')
      .getRawMany<{ producer: string }>();
    return rows.map((row) => row.producer);
  }

  // Wine id to available stock; ids that do not exist are left out.
  async findAvailability(
    ids: string[],
    manager?: EntityManager,
  ): Promise<Record<string, number>> {
    const wines = await (manager?.getRepository(Wine) ?? this.wines).find({
      select: { id: true, available: true },
      where: { id: In(ids) },
    });
    return Object.fromEntries(wines.map((wine) => [wine.id, wine.available]));
  }
}

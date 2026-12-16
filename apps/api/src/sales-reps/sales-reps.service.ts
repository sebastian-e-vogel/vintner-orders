import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { SalesRep as SalesRepResponse } from '@vintner/contracts';
import { EntityManager, Repository } from 'typeorm';
import { SalesRep } from '../database/entities/index.js';

@Injectable()
export class SalesRepsService {
  constructor(
    @InjectRepository(SalesRep)
    private readonly salesReps: Repository<SalesRep>,
  ) {}

  list(): Promise<SalesRepResponse[]> {
    return this.salesReps.find({
      select: { id: true, name: true },
      order: { name: 'ASC', id: 'ASC' },
    });
  }

  // Pass the manager of an open transaction to check inside it.
  exists(id: string, manager?: EntityManager): Promise<boolean> {
    return (manager?.getRepository(SalesRep) ?? this.salesReps).existsBy({
      id,
    });
  }
}

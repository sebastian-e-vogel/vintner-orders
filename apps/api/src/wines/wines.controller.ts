import { Controller, Get, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiResponse } from '@nestjs/swagger';
import {
  errorResponseSchema,
  producerListSchema,
  saveOrderRequestInvalidSchema,
  winePageSchema,
  winesQuerySchema,
  type ProducerList,
  type WinePage,
  type WinesQuery,
} from '@vintner/contracts';
import { WinesService } from './wines.service.js';

@ApiCookieAuth()
@ApiResponse({
  status: 401,
  description: 'No valid session',
  standardSchema: errorResponseSchema,
})
@Controller('wines')
export class WinesController {
  constructor(private readonly wines: WinesService) {}

  @Get()
  @ApiOperation({
    summary: 'Search and browse wines, ordered by producer, name, vintage',
  })
  @ApiResponse({
    status: 200,
    description: 'One page; `nextCursor` is null on the last page',
    standardSchema: winePageSchema,
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid `q`, `producer`, `sku`, `limit` or `cursor`',
    standardSchema: saveOrderRequestInvalidSchema,
  })
  list(
    @Query({ schema: winesQuerySchema }) query: WinesQuery,
  ): Promise<WinePage> {
    return this.wines.list(query);
  }

  @Get('producers')
  @ApiOperation({ summary: 'List every distinct wine producer, sorted' })
  @ApiResponse({
    status: 200,
    description: 'Producer names',
    standardSchema: producerListSchema,
  })
  listProducers(): Promise<ProducerList> {
    return this.wines.listProducers();
  }
}

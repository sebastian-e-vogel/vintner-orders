import { CurrentUser } from '@nestjs/authentication';
import { Body, Controller, Get, Post, Query, Res } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiHeader,
  ApiOperation,
  ApiResponse,
} from '@nestjs/swagger';
import {
  errorResponseSchema,
  orderRequestSchema,
  saveOrderRequestInvalidSchema,
  saveOrderRequestRejectedSchema,
  saveOrderRequestResponseSchema,
  savedRequestCountSchema,
  savedRequestPageSchema,
  savedRequestsQuerySchema,
  type CurrentUser as Me,
  type OrderRequest,
  type SaveOrderRequestResponse,
  type SavedRequestCount,
  type SavedRequestPage,
  type SavedRequestsQuery,
} from '@vintner/contracts';
import type { Response } from 'express';
import { invalidRequest } from '../common/invalid-request.js';
import { IdempotencyKey } from '../common/idempotency-key.decorator.js';
import { OrderRequestsService } from './order-requests.service.js';

@ApiCookieAuth()
@ApiResponse({
  status: 401,
  description: 'No valid session',
  standardSchema: errorResponseSchema,
})
@Controller('order-requests')
export class OrderRequestsController {
  constructor(private readonly orderRequests: OrderRequestsService) {}

  @Post()
  @ApiOperation({ summary: 'Save an order request' })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    schema: { type: 'string', format: 'uuid' },
  })
  @ApiResponse({
    status: 200,
    description: 'Repeated key and body (`duplicate: true`)',
    standardSchema: saveOrderRequestResponseSchema,
  })
  @ApiResponse({
    status: 201,
    description: 'Saved',
    standardSchema: saveOrderRequestResponseSchema,
  })
  @ApiResponse({
    status: 400,
    description:
      'Invalid request, including a missing `salesRepId` from an admin or one sent by a sales rep',
    standardSchema: saveOrderRequestInvalidSchema,
  })
  @ApiResponse({
    status: 422,
    description:
      'Well formed but cannot be saved (`unknown_sales_rep` when the chosen rep does not exist)',
    standardSchema: saveOrderRequestRejectedSchema,
  })
  async save(
    @IdempotencyKey() key: string,
    @Body({ schema: orderRequestSchema }) body: OrderRequest,
    @Res({ passthrough: true }) res: Response,
    @CurrentUser() user: Me,
  ): Promise<SaveOrderRequestResponse> {
    // A rep always saves as themselves; an admin names the rep.
    let salesRepId = user.salesRepId;
    if (user.role === 'admin') {
      salesRepId = body.salesRepId ?? null;
      if (!salesRepId)
        throw invalidRequest({ salesRepId: 'Choose a sales rep.' });
    } else if (body.salesRepId) {
      throw invalidRequest({
        salesRepId: 'Only an admin can choose the sales rep.',
      });
    }
    const saved = await this.orderRequests.save(key, body, salesRepId!);
    if (saved.duplicate) res.status(200);
    return saved;
  }

  @Get()
  @ApiOperation({ summary: 'List saved order requests, newest first' })
  @ApiResponse({
    status: 200,
    description: 'One page; `nextCursor` is null on the last page',
    standardSchema: savedRequestPageSchema,
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid `limit` or `cursor`',
    standardSchema: saveOrderRequestInvalidSchema,
  })
  list(
    @Query({ schema: savedRequestsQuerySchema }) query: SavedRequestsQuery,
  ): Promise<SavedRequestPage> {
    return this.orderRequests.list(query);
  }

  @Get('count')
  @ApiOperation({ summary: 'Count saved order requests' })
  @ApiResponse({
    status: 200,
    description: 'Count',
    standardSchema: savedRequestCountSchema,
  })
  count(): Promise<SavedRequestCount> {
    return this.orderRequests.count();
  }
}

import { CurrentUser } from '@nestjs/authentication';
import { Controller, Get, NotFoundException, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiResponse } from '@nestjs/swagger';
import {
  errorResponseSchema,
  recentWinesQuerySchema,
  saveOrderRequestInvalidSchema,
  type RecentWinesQuery,
  wineListSchema,
  type CurrentUser as Me,
  type Wine,
} from '@vintner/contracts';
import { invalidRequest } from '../common/invalid-request.js';
import { SalesRepsService } from '../sales-reps/sales-reps.service.js';
import { RecentWinesService } from './recent-wines.service.js';

@ApiCookieAuth()
@ApiResponse({
  status: 401,
  description: 'No valid session',
  standardSchema: errorResponseSchema,
})
@Controller('recent-wines')
export class RecentWinesController {
  constructor(
    private readonly recentWines: RecentWinesService,
    private readonly salesReps: SalesRepsService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List recently ordered wines' })
  @ApiResponse({
    status: 200,
    description:
      "A rep's own recent wines. An admin gets those of `salesRepId`, or none without it",
    standardSchema: wineListSchema,
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid `salesRepId`, or sent by a sales rep',
    standardSchema: saveOrderRequestInvalidSchema,
  })
  @ApiResponse({
    status: 404,
    description: 'Unknown `salesRepId` (admin only)',
    standardSchema: errorResponseSchema,
  })
  async list(
    @Query({ schema: recentWinesQuerySchema }) { salesRepId }: RecentWinesQuery,
    @CurrentUser() user: Me,
  ): Promise<Wine[]> {
    if (user.role !== 'admin') {
      if (salesRepId) {
        throw invalidRequest({
          salesRepId: 'Only an admin can choose the sales rep.',
        });
      }
      return this.recentWines.list(user.salesRepId!);
    }
    if (!salesRepId) return [];
    if (!(await this.salesReps.exists(salesRepId))) {
      throw new NotFoundException('Sales rep not found.');
    }
    return this.recentWines.list(salesRepId);
  }
}

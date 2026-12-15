import { CurrentUser } from '@nestjs/authentication';
import { Controller, Get } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiResponse } from '@nestjs/swagger';
import {
  errorResponseSchema,
  wineListSchema,
  type CurrentUser as Me,
  type Wine,
} from '@vintner/contracts';
import { RecentWinesService } from './recent-wines.service.js';

@ApiCookieAuth()
@ApiResponse({
  status: 401,
  description: 'No valid session',
  standardSchema: errorResponseSchema,
})
@Controller('recent-wines')
export class RecentWinesController {
  constructor(private readonly recentWines: RecentWinesService) {}

  @Get()
  @ApiOperation({ summary: 'List recently ordered wines' })
  @ApiResponse({
    status: 200,
    description: 'Wines; empty for an admin',
    standardSchema: wineListSchema,
  })
  async list(@CurrentUser() user: Me): Promise<Wine[]> {
    // An admin has no sales rep, so no recent wines.
    if (!user.salesRepId) return [];
    return this.recentWines.list(user.salesRepId);
  }
}

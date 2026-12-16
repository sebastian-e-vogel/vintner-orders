import { Controller, Get } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiResponse } from '@nestjs/swagger';
import {
  errorResponseSchema,
  salesRepListSchema,
  type SalesRep,
} from '@vintner/contracts';
import { Roles } from '../auth/roles.js';
import { SalesRepsService } from './sales-reps.service.js';

@ApiCookieAuth()
@ApiResponse({
  status: 401,
  description: 'No valid session',
  standardSchema: errorResponseSchema,
})
@Controller('sales-reps')
export class SalesRepsController {
  constructor(private readonly salesReps: SalesRepsService) {}

  @Get()
  @Roles('admin')
  @ApiOperation({ summary: 'List sales reps' })
  @ApiResponse({
    status: 200,
    description: 'All sales reps ordered by name',
    standardSchema: salesRepListSchema,
  })
  @ApiResponse({
    status: 403,
    description: 'Only an admin can list sales reps',
    standardSchema: errorResponseSchema,
  })
  list(): Promise<SalesRep[]> {
    return this.salesReps.list();
  }
}

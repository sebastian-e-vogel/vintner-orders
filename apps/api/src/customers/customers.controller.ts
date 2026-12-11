import { Controller, Get, Param, Query, Res } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiResponse } from '@nestjs/swagger';
import type { Response } from 'express';
import {
  errorResponseSchema,
  customerIdSchema,
  customerListSchema,
  customerSchema,
  customersQuerySchema,
  lastTimeResponseSchema,
  saveOrderRequestInvalidSchema,
  type Customer,
  type CustomersQuery,
  type LastTime,
} from '@vintner/contracts';
import { CustomersService } from './customers.service.js';

@ApiCookieAuth()
@ApiResponse({
  status: 401,
  description: 'No valid session',
  standardSchema: errorResponseSchema,
})
@Controller('customers')
export class CustomersController {
  constructor(private readonly customers: CustomersService) {}

  @Get()
  @ApiOperation({ summary: 'Search customers by name or contact name' })
  @ApiResponse({
    status: 200,
    description: 'Up to `limit` customers ordered by name',
    standardSchema: customerListSchema,
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid request',
    standardSchema: saveOrderRequestInvalidSchema,
  })
  list(
    @Query({ schema: customersQuerySchema }) query: CustomersQuery,
  ): Promise<Customer[]> {
    return this.customers.list(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get one customer' })
  @ApiResponse({
    status: 200,
    description: 'The customer',
    standardSchema: customerSchema,
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid request',
    standardSchema: saveOrderRequestInvalidSchema,
  })
  @ApiResponse({ status: 404, description: 'Customer not found' })
  get(
    @Param('id', { schema: customerIdSchema }) id: string,
  ): Promise<Customer> {
    return this.customers.get(id);
  }

  @Get(':id/last-time')
  @ApiOperation({ summary: 'What the customer ordered last time' })
  @ApiResponse({
    status: 200,
    description: 'The last order or request, or null without history',
    standardSchema: lastTimeResponseSchema,
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid request',
    standardSchema: saveOrderRequestInvalidSchema,
  })
  async lastTime(
    @Param('id', { schema: customerIdSchema }) id: string,
    // Nest sends an empty body for null; res.json writes the literal `null`.
    @Res() res: Response,
  ): Promise<void> {
    const lastTime: LastTime | null = await this.customers.lastTime(id);
    res.json(lastTime);
  }
}

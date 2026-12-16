import { PasswordHasher } from '@nestjs/authentication';
import { DataSource } from 'typeorm';
import {
  AppUser,
  Customer,
  HistoricalOrder,
  HistoricalOrderItem,
  SalesRep,
  Settings,
  Wine,
} from '../entities/index.js';
import { InventoryPolicy } from '../entities/order-request.entity.js';
import {
  adminUser,
  repUser,
  customers,
  orders,
  otherSalesRep,
  salesRep,
  wines,
} from './seed-data.js';

// Every app table, never the migrations table. One statement, so FK order does not matter.
export const appTables = [
  'order_request_item',
  'order_request',
  'historical_order_item',
  'historical_order',
  'app_session',
  'app_user',
  'wine',
  'customer',
  'sales_rep',
  'settings',
];

export function seedPasswordFromEnv(env: NodeJS.ProcessEnv): string {
  const password = env.SEED_USER_PASSWORD;
  if (!password) {
    throw new Error(
      'SEED_USER_PASSWORD is missing. Set it in .env (see .env.example): every seeded user signs in with it.',
    );
  }
  return password;
}

export async function seedDatabase(dataSource: DataSource, password: string) {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to seed: NODE_ENV is production.');
  }
  const passwordHash = await new PasswordHasher().hash(password);

  await dataSource.transaction(async (manager) => {
    await manager.query(
      `TRUNCATE ${appTables.map((t) => `"${t}"`).join(', ')}`,
    );
    await manager.insert(SalesRep, [salesRep, otherSalesRep]);
    await manager.insert(AppUser, [
      {
        id: repUser.id,
        email: salesRep.email,
        name: salesRep.name,
        passwordHash,
        role: 'sales_rep',
        salesRepId: salesRep.id,
      },
      { ...adminUser, passwordHash, role: 'admin', salesRepId: null },
    ]);
    await manager.insert(Customer, customers);
    await manager.insert(Wine, wines);
    await manager.insert(
      HistoricalOrder,
      orders.map(({ items: _items, ...order }) => order),
    );
    await manager.insert(
      HistoricalOrderItem,
      orders.flatMap((order) =>
        order.items.map((item) => ({ ...item, orderId: order.id })),
      ),
    );
    await manager.insert(Settings, { inventoryPolicy: InventoryPolicy.Strict });
  });

  return {
    salesReps: 2,
    users: 2,
    wines: wines.length,
    customers: customers.length,
    orders: orders.length,
    orderLines: orders.reduce((sum, o) => sum + o.items.length, 0),
  };
}

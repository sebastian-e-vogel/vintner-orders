import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

// Every sign-in reaches the API from the Next server, so an IP key would share one
// bucket across all users. The guard runs before the body is validated: normalize here too.
@Injectable()
export class EmailThrottlerGuard extends ThrottlerGuard {
  protected override getTracker(req: Record<string, any>): Promise<string> {
    const email: unknown = req.body?.email;
    return Promise.resolve(
      typeof email === 'string' ? email.trim().toLowerCase() : '',
    );
  }
}

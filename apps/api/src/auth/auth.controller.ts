import {
  AuthenticationGuard,
  CurrentUser,
  Public,
  SignInService,
} from '@nestjs/authentication';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  currentUserSchema,
  errorResponseSchema,
  saveOrderRequestInvalidSchema,
  signInBodySchema,
  type CurrentUser as Me,
  type SignInBody,
} from '@vintner/contracts';
import { AuthService } from './auth.service.js';
import { toCurrentUser } from './current-user.js';
import { EmailThrottlerGuard } from './email-throttler.guard.js';

// The guard is applied here, not globally: the other endpoints do not require a session yet.
@Controller('auth')
@UseGuards(AuthenticationGuard)
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly signInService: SignInService,
  ) {}

  @Public()
  @Post('sign-in')
  @HttpCode(200)
  @UseGuards(EmailThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Sign in',
    description:
      'Sets the httpOnly session cookie. Limited to 5 attempts per minute per email.',
  })
  @ApiResponse({
    status: 200,
    description: 'The signed-in user',
    standardSchema: currentUserSchema,
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid request',
    standardSchema: saveOrderRequestInvalidSchema,
  })
  @ApiResponse({
    status: 401,
    description: 'Wrong email or password (same body for both)',
    standardSchema: errorResponseSchema,
  })
  @ApiResponse({
    status: 403,
    description: 'Sign-in posted from another origin',
    standardSchema: errorResponseSchema,
  })
  @ApiResponse({
    status: 429,
    description: 'Too many attempts',
    standardSchema: errorResponseSchema,
  })
  async signIn(
    @Body({ schema: signInBodySchema }) body: SignInBody,
  ): Promise<Me> {
    const user = await this.auth.verifyCredentials(body.email, body.password);
    if (!user) throw new UnauthorizedException('Wrong email or password');
    await this.signInService.signIn(user.id);
    return toCurrentUser(user);
  }

  @Post('sign-out')
  @HttpCode(204)
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Sign out and clear the session cookie' })
  @ApiResponse({ status: 204, description: 'Signed out' })
  @ApiResponse({
    status: 401,
    description: 'No valid session',
    standardSchema: errorResponseSchema,
  })
  async signOut(): Promise<void> {
    await this.signInService.signOut();
  }

  @Get('me')
  @ApiCookieAuth()
  @ApiOperation({ summary: 'The signed-in user' })
  @ApiResponse({
    status: 200,
    description: 'The signed-in user',
    standardSchema: currentUserSchema,
  })
  @ApiResponse({
    status: 401,
    description: 'No valid session',
    standardSchema: errorResponseSchema,
  })
  me(@CurrentUser() user: Me): Me {
    return user;
  }
}

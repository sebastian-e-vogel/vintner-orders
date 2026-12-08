import { PasswordHasher } from '@nestjs/authentication';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppUser } from '../database/entities/index.js';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(AppUser) private readonly users: Repository<AppUser>,
    private readonly hasher: PasswordHasher,
  ) {}

  /** The user, or null for an unknown email or a wrong password. */
  async verifyCredentials(email: string, password: string) {
    const user = await this.users.findOneBy({ email });
    // With no user, verify() checks a dummy hash so the timing does not leak which emails exist.
    const valid = await this.hasher.verify(password, user?.passwordHash);
    return valid && user ? user : null;
  }
}

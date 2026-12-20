import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

// Menolak request tanpa token yang valid (401).
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {}

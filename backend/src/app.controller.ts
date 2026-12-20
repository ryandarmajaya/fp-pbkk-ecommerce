import { Controller, Get } from '@nestjs/common';

@Controller()
export class AppController {
  // Memastikan API hidup.
  @Get()
  health() {
    return { status: 'ok' };
  }
}

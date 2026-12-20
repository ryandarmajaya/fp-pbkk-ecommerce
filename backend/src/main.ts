import { config } from 'dotenv';
config({ quiet: true });
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { setupApp } from './app.setup';
import { assertEnv, env } from './config/env';

async function bootstrap() {
  assertEnv();
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  setupApp(app);
  await app.listen(env.port);
  console.log(`API berjalan di http://localhost:${env.port}`);
}
void bootstrap();

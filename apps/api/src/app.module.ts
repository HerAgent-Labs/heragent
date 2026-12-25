import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import configuration from './config/configuration';
import { FinanceController } from './finance.controller';
import { HealthModule } from './health/health.module';

@Module({
  controllers: [FinanceController],
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['../../.env', '.env'],
      load: [configuration],
    }),

    HealthModule,
  ],
})
export class AppModule {}
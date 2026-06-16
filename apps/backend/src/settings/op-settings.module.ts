import { Module } from '@nestjs/common';
import { OpSettingsController } from './op-settings.controller';

@Module({
  controllers: [OpSettingsController],
})
export class OpSettingsModule {}

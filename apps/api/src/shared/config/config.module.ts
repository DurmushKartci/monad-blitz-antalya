import { Global, Module } from '@nestjs/common';
import { CLOCK, systemClock } from '../kernel/clock';
import { validateConfig } from './app-config';
@Global()
@Module({
    providers: [{
            provide: 'VALIDATED_CONFIG', useFactory: () => {
                validateConfig();
                return true;
            }
        }, {
            provide: CLOCK, useValue: systemClock
        }], exports: [CLOCK]
})
export class ConfigModule {
}

import { Global, Module } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CERTIFICATE_READER } from './application/certificate.port';
import { GetCertificate } from './application/get-certificate.usecase.ts';
import { CERTIFICATE_REPOSITORY } from './domain/certificate.repository.port.ts';
import { TypeOrmCertificateRepository } from './infrastructure/typeorm-certificate.repository.ts';
import { CertificatesController } from './presentation/certificates.controller.ts';
@Global()
@Module({
    providers: [
        {
            provide: CERTIFICATE_REPOSITORY, useFactory: (p0: ConstructorParameters<typeof TypeOrmCertificateRepository>[0]) => new TypeOrmCertificateRepository(p0), inject: [DataSource]
        },
        {
            provide: GetCertificate, useFactory: (p0: ConstructorParameters<typeof GetCertificate>[0]) => new GetCertificate(p0), inject: [CERTIFICATE_REPOSITORY]
        }, {
            provide: CERTIFICATE_READER, useExisting: GetCertificate
        }
    ],
    controllers: [CertificatesController], exports: [GetCertificate, CERTIFICATE_READER]
})
export class CertificateModule {
}

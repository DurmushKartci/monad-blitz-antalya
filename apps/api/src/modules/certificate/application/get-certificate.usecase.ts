import type * as Api from '../../../../../../packages/shared/src/api';
import { fail } from '../../../shared/kernel/errors';
import { CertificateRepository } from '../domain/certificate.repository.port';
export class GetCertificate {
    constructor(private readonly repo: CertificateRepository) {
    }
    async execute(no: string): Promise<Api.CertificateResponse> {
        const certificate = await this.repo.get(no);
        if (!certificate || !certificate.tx || certificate.simulated)
            fail('CERTIFICATE_NOT_FOUND', 'Sertifika bulunamadı.', 404);
        return {
            certificate: { ...certificate, tx: certificate.tx }
        };
    }
}

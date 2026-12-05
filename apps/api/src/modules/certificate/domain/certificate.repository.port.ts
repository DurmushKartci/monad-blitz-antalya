import { Certificate } from './certificate.ts';
export const CERTIFICATE_REPOSITORY = Symbol('CertificateRepository');
export interface CertificateRepository {
    get(no: string): Promise<Certificate | null>;
}

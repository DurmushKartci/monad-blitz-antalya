import type * as Api from '../../../../../../packages/shared/src/api';
export interface SigningUser {
    id: string;
    wallet: string;
}
export const CERTIFICATE_READER = Symbol('CertificateReader');
export interface CertificateReader {
    execute(no: string): Promise<Api.CertificateResponse>;
}

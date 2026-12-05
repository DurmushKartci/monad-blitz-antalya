import { Controller, Get, Param } from '@nestjs/common';
import { GetCertificate } from '../application/get-certificate.usecase.ts';
@Controller()
export class CertificatesController {
    constructor(private readonly getCertificate: GetCertificate) {
    }
    @Get('certificates/:no')
    get(
    @Param('no')
    no: string) {
        return this.getCertificate.execute(no);
    }
}

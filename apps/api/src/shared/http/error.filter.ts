import { ArgumentsHost, Catch, ExceptionFilter, HttpException } from '@nestjs/common';
import { DomainError } from '../kernel/errors';
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
    catch(error: unknown, host: ArgumentsHost) {
        const response = host.switchToHttp().getResponse();
        if (error instanceof DomainError) {
            response.status(error.status).json({
                error: {
                    code: error.code, message: error.message
                }
            });
        }
        else if (error instanceof HttpException) {
            const body = error.getResponse() as {
                error?: unknown;
            };
            response.status(error.getStatus()).json(body.error ? body : {
                error: {
                    code: 'INVALID_REQUEST', message: 'İstek alanları geçersiz.'
                }
            });
        }
        else
            response.status(500).json({
                error: {
                    code: 'INTERNAL_ERROR', message: 'İşlem tamamlanamadı.'
                }
            });
    }
}

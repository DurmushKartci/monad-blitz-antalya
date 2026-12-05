import { ArgumentsHost, Catch, ExceptionFilter, HttpException } from '@nestjs/common';
export function fail(code: string, message: string, status = 400): never {
  throw new HttpException({ error: { code, message } }, status);
}
export function chainFailure(error: unknown): never {
  // Only contract error names are inspected; never expose RPC requests or signer details.
  const text = error instanceof Error ? error.message : '';
  const reasons: [RegExp, string, string][] = [
    [/Price|Slippage|PRICE/i, 'PRICE_LIMIT', 'Güncel fiyat belirlediğiniz sınırı aşıyor.'],
    [/Budget|BUDGET/i, 'DAILY_BUDGET', 'Günlük alım bütçesi aşılıyor.'],
    [/Supply|Liquidity|SUPPLY/i, 'INSUFFICIENT_SUPPLY', 'Havuzda yeterli enerji yok.'],
    [/Balance|Deposit|Funds|BALANCE/i, 'INSUFFICIENT_BALANCE', 'İşlem için bakiye yetersiz.'],
    [/Owner|Unauthorized|Access|Forbidden/i, 'FORBIDDEN', 'Bu işlem için yetkiniz yok.'],
    [/Duplicate|Already|Slot/i, 'DUPLICATE_SLOT', 'Bu sayaç dilimi daha önce kaydedilmiş.'],
    [/Disabled|RuleOff|RuleDisabled/i, 'RULE_DISABLED', 'Otomatik alım kuralı kapalı.'],
  ];
  const reason = reasons.find(([regex]) => regex.test(text));
  return fail(reason?.[1] || 'CHAIN_REJECTED', reason?.[2] || 'Zincir işlemi tamamlanamadı. Kural ve bakiyenizi kontrol edin.');
}
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse();
    if (error instanceof HttpException) {
      const body = error.getResponse() as { error?: unknown };
      response.status(error.getStatus()).json(body.error ? body : { error: { code: 'INVALID_REQUEST', message: 'İstek alanları geçersiz.' } });
    } else response.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'İşlem tamamlanamadı.' } });
  }
}

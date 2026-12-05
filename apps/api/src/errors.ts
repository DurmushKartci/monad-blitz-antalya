import { ArgumentsHost, Catch, ExceptionFilter, HttpException } from '@nestjs/common';
export function fail(code: string, message: string, status = 400): never {
  throw new HttpException({ error: { code, message } }, status);
}
/** GunesPayi custom errors (packages/shared/abi/GunesPayi.json) → Turkish API errors. */
export const CONTRACT_ERRORS: Record<string, [string, string]> = {
  Unauthorized: ['FORBIDDEN', 'Bu işlem için yetkiniz yok.'],
  InvalidMarket: ['MARKET_NOT_FOUND', 'Pazar zincirde bulunamadı.'],
  InvalidAmount: ['INVALID_AMOUNT', 'Miktar geçersiz veya çok küçük.'],
  InvalidRule: ['INVALID_RULE', 'Kural geçersiz ya da otomatik alım kapalı.'],
  DuplicateReading: ['DUPLICATE_SLOT', 'Bu sayaç dilimi daha önce kaydedilmiş.'],
  InsufficientDeposit: ['INSUFFICIENT_DEPOSIT', 'Alım bakiyesi (deposit) yetersiz.'],
  InsufficientPool: ['INSUFFICIENT_SUPPLY', 'Havuzda yeterli enerji yok.'],
  PriceLimit: ['PRICE_LIMIT', 'Güncel fiyat belirlediğiniz sınırı aşıyor.'],
  BudgetLimit: ['DAILY_BUDGET', 'Günlük alım bütçesi aşılıyor.'],
  ModeLimit: ['MODE_LIMIT', 'Alım miktarı kuralın izin verdiği açığı veya günlük hedefi aşıyor.'],
  NothingToClaim: ['NOTHING_TO_CLAIM', 'Çekilecek gelir yok.'],
  PaymentTooSmall: ['PAYMENT_TOO_SMALL', 'Gönderilen ödeme alım tutarını karşılamıyor.'],
  TransferFailed: ['TRANSFER_FAILED', 'MON aktarımı tamamlanamadı.'],
  DirectPoolTransfer: ['DIRECT_POOL_TRANSFER', 'Havuza doğrudan aktarım yapılamaz; satış ucunu kullanın.'],
  ReentrancyGuardReentrantCall: ['CHAIN_REJECTED', 'Zincir işlemi tamamlanamadı.'],
  ERC1155InsufficientBalance: ['INSUFFICIENT_BALANCE', 'Cüzdandaki enerji yetersiz.'],
  ERC1155InvalidReceiver: ['INVALID_RECEIVER', 'Alıcı adresi geçersiz.'],
  ERC1155InvalidSender: ['INVALID_SENDER', 'Gönderen adresi geçersiz.'],
  ERC1155MissingApprovalForAll: ['FORBIDDEN', 'Bu işlem için onay yok.'],
};
/** Custom error name from a viem error chain; never exposes RPC request or signer details. */
export function contractErrorName(error: unknown): string | undefined {
  let current: any = error;
  for (let depth = 0; current && depth < 8; depth++, current = current.cause) {
    const name = current.data?.errorName;
    if (typeof name === 'string') return name;
    if (current.name === 'InsufficientFundsError') return 'InsufficientGas';
  }
  return undefined;
}
export function chainFailure(error: unknown): never {
  if (error instanceof HttpException) throw error;
  const name = contractErrorName(error);
  if (name === 'InsufficientGas') return fail('INSUFFICIENT_GAS', 'Cüzdanda işlem ücreti (gaz) için yeterli MON yok.');
  const mapped = name ? CONTRACT_ERRORS[name] : undefined;
  return fail(mapped?.[0] || 'CHAIN_REJECTED', mapped?.[1] || 'Zincir işlemi tamamlanamadı. Kural ve bakiyenizi kontrol edin.');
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

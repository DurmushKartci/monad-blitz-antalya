import type * as Api from '../../../../../../packages/shared/src/api';
import { fail } from '../../../shared/kernel/errors';
import type { AssetReaderPort as AssetReader } from '../../asset/application/asset.port';
import type { CertificateReader as GetCertificate } from '../../certificate/application/certificate.port';
import type { MarketReaderPort as MarketReader } from '../../market/application/market.port';
import type { UserSigner as SignAsUserService } from '../../wallet/application/wallet.port';
import type { BalanceReader as GetBalance } from './trading.port';
export class RetireEnergy {
    constructor(private readonly markets: MarketReader, private readonly assets: AssetReader, private readonly signer: SignAsUserService, private readonly balances: GetBalance, private readonly certificates: GetCertificate) {
    }
    async execute(user: {
        id: string;
        wallet: string;
    }, input: Api.RetireRequest): Promise<Api.RetireResponse> {
        const market = await this.markets.get(input.marketId);
        if (input.connectionId) {
            const connection = await this.assets.connection(input.connectionId, user);
            if (connection.marketId !== market.id)
                fail('MARKET_MISMATCH', 'Bağlantı başka bir pazarda.');
        }
        const result = await this.signer.execute(user, 'retire', [BigInt(market.chainId), BigInt(input.wh)]);
        const event = result.events.find(event => event.eventName === 'CertificateIssued');
        if (!event)
            fail('MISSING_CHAIN_EVENT', 'Sertifika zincirden doğrulanamadı.', 502);
        return {
            tx: result.tx, certificate: (await this.certificates.execute(String(event.args.no))).certificate, balance: await this.balances.execute(user, market)
        };
    }
}

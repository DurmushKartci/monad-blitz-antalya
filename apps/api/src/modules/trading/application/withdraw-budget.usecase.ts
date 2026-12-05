import type { DepositRequest } from '../../../../../../packages/shared/src/api';
import type { BudgetDepositor as DepositBudget } from './trading.port';
export class WithdrawBudget {
    constructor(private readonly funds: DepositBudget) {
    }
    execute(user: {
        id: string;
        wallet: string;
    }, input: DepositRequest) {
        return this.funds.execute(user, input, true);
    }
}

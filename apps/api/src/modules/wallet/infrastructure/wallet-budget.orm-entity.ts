import { Column, Entity, PrimaryColumn } from 'typeorm';
@Entity('wallet_budgets')
export class WalletBudgetEntity {
    @PrimaryColumn('text')
    wallet!: string;
    @Column('text', {
        name: 'amount_wei'
    })
    amountWei!: string;
}

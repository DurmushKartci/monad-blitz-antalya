export class Event {
    id!: string;
    blockNumber!: string;
    logIndex!: number;
    marketId!: string;
    event!: import('../../../../../../packages/shared/src/events').ServerEvent;
}

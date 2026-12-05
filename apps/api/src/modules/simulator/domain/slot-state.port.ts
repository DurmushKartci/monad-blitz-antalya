export const SLOT_STATE = Symbol('SlotState');
export interface SlotState {
    load(): Promise<string | undefined>;
    save(slot: string): Promise<void>;
}

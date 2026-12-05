export const DEMO_CONTROL = Symbol('DemoControl');
export interface DemoControl { readonly running: boolean; stop(): void; }

/// The seam between the screens and the Rust core. The combat entry gives
/// `Atlas` from `native.ts`; tests give a stand-in that talks to the test host.
export interface Core {
  start(): Promise<unknown>;
  nextEvents(): Promise<unknown[]>;
  command(name: string, args: unknown): void;
  graphInput(event: unknown): void;
}

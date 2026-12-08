declare module "@biowasm/aioli" {
  type Tool = string | { tool: string; program?: string; version: string; loading?: "lazy" | "eager" };
  interface Result { stdout: string; stderr?: string }
  interface AioliInstance {
    mount(input: unknown): Promise<unknown>;
    exec(program: string, args?: string[]): Promise<string | Result>;
  }
  export default class Aioli implements PromiseLike<AioliInstance> {
    constructor(tools: Tool[], options?: unknown);
    then<TResult1 = AioliInstance, TResult2 = never>(onfulfilled?: ((value: AioliInstance) => TResult1 | PromiseLike<TResult1>) | null, onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null): PromiseLike<TResult1 | TResult2>;
  }
}

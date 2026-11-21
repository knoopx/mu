declare module "bun:ffi" {
  export const FFIType: {
    readonly void: number;
    readonly u8: number;
    readonly i8: number;
    readonly u16: number;
    readonly i16: number;
    readonly u32: number;
    readonly i32: number;
    readonly u64: number;
    readonly i64: number;
    readonly f32: number;
    readonly f64: number;
    readonly ptr: number;
  };

  export interface FFISignature {
    args: readonly number[];
    returns: number;

    returnsString?: boolean;
  }

  export interface FFIResult {
    ptr: number;
    offset?: number;
  }

  export type FFISymbolTable<T> = {
    [K in keyof T]: (...args: never[]) => unknown;
  };

  export interface DLOpenHandle<T extends Record<string, FFISignature>> {
    handle: number;
    path: string;
    symbols: { [K in keyof T]: (...args: unknown[]) => unknown };
  }

  export function dlopen<T extends Record<string, FFISignature>>(
    path: string,
    symbols: T,
  ): DLOpenHandle<T>;

  export function ptr(value: BufferSource | FFIResult | number): FFIResult;
}

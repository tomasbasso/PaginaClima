// jsfive (NIST, HDF5 reader) ships no types. Only what goesGlm.ts uses.
declare module 'jsfive' {
  export class File {
    constructor(buffer: ArrayBuffer, filename?: string)
    get(path: string): { value: unknown }
  }
}

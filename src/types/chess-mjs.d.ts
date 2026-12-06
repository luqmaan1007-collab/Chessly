declare module "chess.mjs" {
  export const Chess: new (fenOrOptions?: string | { chess960?: boolean }, options?: { chess960?: boolean }) => unknown;
}
declare module "chess.mjs/src/Chess960.js" {
  export const Chess960: {
    generateStartPosition(id?: number): string;
    detectStartPosition(fen: string): number;
  };
}

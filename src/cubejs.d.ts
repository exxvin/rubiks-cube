declare module 'cubejs' {
  export default class Cube {
    static initSolver(): void;
    static fromString(facelets: string): Cube;
    static random(): Cube;
    constructor(other?: Cube);
    move(alg: string): void;
    solve(maxDepth?: number): string;
    asString(): string;
    isSolved(): boolean;
  }
}

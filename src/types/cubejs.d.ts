declare module "cubejs" {
  export default class Cube {
    static initSolver(): void;
    static fromString(s: string): Cube;
    static random(): Cube;
    static inverse(alg: string): string;
    solve(maxDepth?: number): string;
    asString(): string;
  }
}

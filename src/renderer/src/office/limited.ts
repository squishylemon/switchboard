/** Keeps what was used last: between `n` and twice as many. Looking something up doesn't cost more than in a plain Map. */
export class Limited<V> {
  private now = new Map<string, V>()
  private before = new Map<string, V>()
  constructor(private n: number) {}

  get(key: string): V | undefined {
    const v = this.now.get(key)
    if (v !== undefined) return v
    const old = this.before.get(key)
    if (old !== undefined) this.set(key, old)
    return old
  }

  set(key: string, v: V): void {
    if (this.now.size >= this.n) { this.before = this.now; this.now = new Map() }
    this.now.set(key, v)
  }
}

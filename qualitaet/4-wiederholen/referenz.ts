export async function wiederhole<T>(aktion: (v: number) => Promise<T>, o: { versuche: number; basisMs: number; maxMs: number; signal?: AbortSignal; sollWiederholen?: (f: unknown, v: number) => boolean }): Promise<T> {
  if (!(o.versuche >= 1)) throw new RangeError('versuche');
  for (let n = 1; ; n++) {
    if (o.signal?.aborted) throw o.signal.reason;
    try { return await aktion(n); } catch (e: any) {
      if (o.signal?.aborted) throw o.signal.reason;
      if (n >= o.versuche || o.sollWiederholen?.(e, n) === false) throw e;
      const ms = typeof e?.retryAfterMs === 'number' ? e.retryAfterMs : Math.min(o.maxMs, o.basisMs * 2 ** (n - 1));
      await new Promise<void>((res, rej) => {
        const ab = () => { clearTimeout(u); rej(o.signal!.reason); };
        const u = setTimeout(() => { o.signal?.removeEventListener('abort', ab); res(); }, ms);
        o.signal?.addEventListener('abort', ab, { once: true });
      });
    }
  }
}

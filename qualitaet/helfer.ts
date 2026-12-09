import assert from 'node:assert/strict';
const tests: [string, () => unknown][] = [];
export const t = (name: string, fn: () => unknown) => { tests.push([name, fn]); };
export const gleich = (ist: unknown, soll: unknown, text?: string) => assert.deepEqual(ist, soll, text ?? `erwartet ${JSON.stringify(soll)}, erhalten ${JSON.stringify(ist)}`);
export const wirft = (fn: () => unknown, pruefe: (e: any) => boolean = () => true) => {
  try { fn(); } catch (e) { assert.ok(pruefe(e), `falscher Fehler: ${e}`); return; }
  assert.fail('kein Fehler geworfen');
};
export async function los() {
  console.log(`TESTS ${tests.length}`);
  for (const [name, fn] of tests) {
    let uhr: any;
    try {
      await Promise.race([Promise.resolve().then(fn), new Promise((_, r) => { uhr = setTimeout(() => r(new Error('Zeitueberschreitung')), 3000); })]);
      console.log(`OK ${name}`);
    } catch (e: any) { console.log(`FAIL ${name}: ${String(e?.message ?? e).split('\n')[0].slice(0, 300)}`); }
    clearTimeout(uhr);
  }
  process.exit(0);
}

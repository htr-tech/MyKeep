import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { checkMigrations, verifyMigrations } from '../scripts/check-migrations.mjs';

const expected = ['0001_notes.sql', '0002_attachments.sql'];
const databaseId = '11111111-1111-4111-8111-111111111111';
const result = names => JSON.stringify([{ success: true, results: names.map(name => ({ name })) }]);
const databaseList = JSON.stringify([{ uuid: databaseId, name: 'mykeep' }]);

test('matching production schema passes regardless of row order', () => {
  assert.equal(verifyMigrations(expected, result([...expected].reverse())), 2);
  assert.equal(verifyMigrations(expected, JSON.stringify({ result: [{ success: true, results: expected.map(name => ({ name })) }] })), 2);
});

test('missing migrations and older checkouts stop deployment', () => {
  assert.throws(() => verifyMigrations(expected, result([expected[0]])), /Not applied: 0002_attachments.sql/);
  assert.throws(() => verifyMigrations([expected[0]], result(expected)), /Only in production: 0002_attachments.sql/);
});

test('failed, missing, malformed or duplicate responses fail closed', () => {
  for (const output of ['not JSON', 'null', '[]', '{}', '[{"success":false,"results":[]}]',
    '[{"success":true,"results":[{}]}]', result([expected[0], expected[0]]), result([])]) {
    assert.throws(() => verifyMigrations(expected, output));
  }
  assert.throws(() => verifyMigrations([], result([])));
});

test('check resolves the production DB by name and issues one read-only SELECT', async () => {
  const calls = [];
  const message = await checkMigrations(async (program, args, options) => {
    calls.push(args);
    assert.equal(program, process.execPath);
    assert.equal(args[0].replaceAll('\\', '/').endsWith('/node_modules/cf/bin/cf'), true);
    assert.equal(options.timeout, 60_000);
    assert.equal(options.env.CI, 'true');
    if (calls.length === 1) {
      assert.deepEqual(args.slice(1), ['d1', 'list', '--name', 'mykeep', '--fields', 'uuid,name']);
      return { stdout: databaseList };
    }
    assert.deepEqual(args.slice(1, 4), ['d1', 'query', databaseId]);
    assert.equal(args[args.indexOf('--sql') + 1], 'SELECT name FROM d1_migrations ORDER BY name');
    assert.equal(args.includes('--local'), false);
    assert.equal(args.some(arg => ['apply', 'execute', '--command', '--json'].includes(arg)), false);
    return { stdout: result(expected) };
  }, async () => [...expected, 'README.md']);
  assert.equal(calls.length, 2);
  assert.match(message, /all 2 migrations match/);
});

test('database lookup failures or ambiguity fail closed without querying D1', async () => {
  for (const output of ['not JSON', 'null', '[]', '{}', JSON.stringify([{ uuid: databaseId, name: 'other' }]),
    JSON.stringify([{ uuid: 'not-a-uuid', name: 'mykeep' }]),
    JSON.stringify([{ uuid: databaseId, name: 'mykeep' }, { uuid: databaseId, name: 'mykeep' }])]) {
    let calls = 0;
    await assert.rejects(checkMigrations(async () => {
      calls++;
      return { stdout: output };
    }, async () => expected), /Could not resolve the production D1 database/);
    assert.equal(calls, 1);
  }
});

test('network and auth failures stop the check without leaking CLI output', async () => {
  await assert.rejects(checkMigrations(async () => { throw new Error('private output'); }, async () => expected),
    error => /Deployment stopped/.test(error.message) && !error.message.includes('private output'));
  let calls = 0;
  await assert.rejects(checkMigrations(async () => {
    calls++;
    if (calls === 1) return { stdout: databaseList };
    throw new Error('private output');
  }, async () => expected),
  error => /Deployment stopped/.test(error.message) && !error.message.includes('private output'));
});

test('supported deployment commands cannot reach Wrangler after a failed check', async () => {
  const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.scripts['deploy:checked'], 'node scripts/deploy-guard.mjs && npm run db:check && cf deploy --prebuilt');
  assert.equal(pkg.scripts.deploy, 'npm run build && npm run deploy:checked');
  assert.equal(pkg.scripts['deploy:dry'], 'npm run build && cf deploy --prebuilt --dry-run');
  for (const script of Object.values(pkg.scripts)) assert.equal(/\bwrangler\b/i.test(script), false);
  assert.equal('wrangler' in pkg.dependencies || 'wrangler' in pkg.devDependencies, false);
});

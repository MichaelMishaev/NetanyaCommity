/**
 * `pnpm admin:hash`: asks for the admin password without showing it and prints the two lines to put in
 * `.env.local` and in Railway's variables. The password itself is not stored anywhere.
 */
import { randomBytes } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { hashPassword, MIN_PASSWORD_LENGTH } from './password';

let muted = false;
const output = new Writable({
  write(chunk, _encoding, done) {
    if (!muted) process.stderr.write(chunk);
    done();
  },
});

const reader = createInterface({ input: process.stdin, output, terminal: process.stdin.isTTY === true });
const lines = reader[Symbol.asyncIterator]();

async function ask(prompt: string): Promise<string> {
  process.stderr.write(prompt);
  muted = true;
  const { value } = await lines.next();
  muted = false;
  process.stderr.write('\n');
  return value ?? '';
}

try {
  const password = await ask(`New admin password (${MIN_PASSWORD_LENGTH} characters or more): `);
  if ((await ask('Again: ')) !== password) throw new Error('The two passwords differ');
  const hash = await hashPassword(password);
  process.stdout.write(`ADMIN_PASSWORD_HASH=${hash}\nADMIN_SESSION_SECRET=${randomBytes(32).toString('base64url')}\n`);
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
} finally {
  reader.close();
}

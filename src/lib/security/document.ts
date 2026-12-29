import { readFileSync } from 'node:fs';
import { join } from 'node:path';

let policies: Record<string, string> | undefined;

// Load once per server instance, from this build only. No user-controlled file paths.
export function secureDocument<T extends Response>(response: T, path: string): T {
  if (process.env.NODE_ENV === 'production' && !response.headers.has('location')) {
    policies ??= JSON.parse(
      readFileSync(join(process.cwd(), 'src/content/generated/csp.json'), 'utf8'),
    );
    const policy = policies?.[path];
    if (!policy) throw new Error('Missing document policy. Use pnpm build.');
    response.headers.set('Content-Security-Policy', policy);
  }
  return response;
}

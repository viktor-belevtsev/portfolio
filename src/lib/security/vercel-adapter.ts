import { pathToFileURL } from 'node:url';
import type { NextAdapter } from 'next';
import { generateAdapterPolicies } from './build-csp.ts';

// Vercel supplies its own adapter path in the build environment. Preserve its
// configuration, capabilities and packaging, adding only our pre-packaging check.
const path = process.env.NEXT_ADAPTER_PATH;
if (!path) throw new Error('The deployment adapter path is required');
const upstream: NextAdapter = (await import(pathToFileURL(path).href)).default;
if (typeof upstream?.onBuildComplete !== 'function')
  throw new Error('The deployment adapter must provide onBuildComplete');

const adapter: NextAdapter = {
  ...upstream,
  name: upstream.name + ' + static document policies',
  async onBuildComplete(context) {
    generateAdapterPolicies(context);
    await upstream.onBuildComplete!(context);
  },
};

export default adapter;

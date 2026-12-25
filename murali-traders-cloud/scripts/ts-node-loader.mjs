import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve as tsNodeResolve, load as tsNodeLoad } from 'ts-node/esm';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export async function resolve(specifier, context, defaultResolve) {
  if (specifier.startsWith('@/')) {
    const target = path.resolve(projectRoot, specifier.slice(2));
    return tsNodeResolve(pathToFileURL(`${target}.ts`).href, context, defaultResolve);
  }

  if (specifier === 'next/headers') {
    return defaultResolve('vinext/shims/headers', context, defaultResolve);
  }

  return tsNodeResolve(specifier, context, defaultResolve);
}

export const load = tsNodeLoad;

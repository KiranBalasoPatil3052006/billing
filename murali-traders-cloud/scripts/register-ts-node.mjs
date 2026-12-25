import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { register } from 'node:module';

const scriptsDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptsDirectory, '..');

register(
  pathToFileURL(path.join(scriptsDirectory, 'ts-node-loader.mjs')).href,
  pathToFileURL(`${projectRoot}${path.sep}`).href,
);

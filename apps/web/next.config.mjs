import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  output: 'standalone',
  // packages/shared uygulamanın dışında; göreli kaynak olarak derlenir.
  experimental: { externalDir: true },
  outputFileTracingRoot: path.join(dir, '../..'),
  turbopack: { root: path.join(dir, '../..') },
};
export default nextConfig;

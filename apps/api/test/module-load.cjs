// Source entry points must load the shared ESM package under the API's CommonJS runner.
process.env.NODE_ENV = 'test';
const { resolve } = require('node:path');
require('ts-node').register({ project: resolve(__dirname, '../tsconfig.json') });
require('../src/app.module.ts');
console.log('PASS: ts-node source module load; no server or chain writes');

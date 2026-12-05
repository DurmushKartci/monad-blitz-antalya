import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { ApiClient } from './client.ts';
import { createServer } from './tools.ts';

const server = createServer(new ApiClient({
  url: process.env.GUNES_PAYI_API_URL,
  email: process.env.GUNES_PAYI_EMAIL,
  password: process.env.GUNES_PAYI_PASSWORD
}));
await server.connect(new StdioServerTransport());

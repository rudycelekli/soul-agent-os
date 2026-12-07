import type { IncomingMessage, ServerResponse } from 'node:http';
import type { z } from 'zod';

export type McpCall = { client: string };

export type McpTool = {
  name: string;
  title: string;
  description: string;
  input: z.ZodRawShape;
  run: (args: Record<string, unknown>, call: McpCall) => Promise<unknown>;
};

export type McpResource = {
  name: string;
  uri: string;
  title: string;
  description: string;
  read: (call: McpCall) => Promise<unknown>;
};

export type McpPrompt = {
  name: string;
  title: string;
  description: string;
  text: (call: McpCall) => Promise<string>;
};

export type McpCatalog = {
  name: string;
  version: string;
  instructions: string;
  tools: McpTool[];
  resources: McpResource[];
  prompts: McpPrompt[];
};

export type McpHttpHandler = (
  catalog: McpCatalog,
  call: McpCall,
  request: IncomingMessage,
  response: ServerResponse,
  body: unknown,
) => Promise<void>;

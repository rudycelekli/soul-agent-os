import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { McpHttpHandler } from '../ports/business-mcp.ts';

const json = (value: unknown) => JSON.stringify(value, null, 2);

export const serveBusinessMcp: McpHttpHandler = async (catalog, call, request, response, body) => {
  const server = new McpServer(
    { name: catalog.name, version: catalog.version },
    { instructions: catalog.instructions },
  );
  for (const tool of catalog.tools)
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: tool.input,
        annotations: { readOnlyHint: true, openWorldHint: false },
      },
      async (args: Record<string, unknown>) => ({
        content: [{ type: 'text' as const, text: json(await tool.run(args, call)) }],
      }),
    );
  for (const resource of catalog.resources)
    server.registerResource(
      resource.name,
      resource.uri,
      { title: resource.title, description: resource.description, mimeType: 'application/json' },
      async (uri) => ({
        contents: [
          { uri: uri.href, mimeType: 'application/json', text: json(await resource.read(call)) },
        ],
      }),
    );
  for (const prompt of catalog.prompts)
    server.registerPrompt(
      prompt.name,
      { title: prompt.title, description: prompt.description },
      async () => ({
        messages: [
          {
            role: 'user' as const,
            content: { type: 'text' as const, text: await prompt.text(call) },
          },
        ],
      }),
    );
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  response.on('close', () => {
    void transport.close();
    void server.close();
  });
  await server.connect(transport);
  await transport.handleRequest(request, response, body);
};

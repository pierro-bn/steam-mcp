import assert from 'node:assert/strict';
import { test } from 'node:test';
import { encodeOutput } from '../dist/output.js';
import { matchOwnership } from '../dist/ownership.js';
import { registerLibraryTools } from '../dist/tools/library.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';

test('compact retains identifiers, null prices and coverage; detailed restores metadata', () => {
  const value = { total_games: 900, showing: 1, games: [{ app_id: 1, name: 'Game',
    description: 'Long text', header_image: 'https://example.com/image.jpg', price: null,
    categories: ['Single-player'], genres: ['RPG'] }] };
  const text = encodeOutput(value, 'compact');
  assert.deepEqual(JSON.parse(text), { total_games: 900, showing: 1, games: [{ app_id: 1,
    name: 'Game', price: null, categories: ['Single-player'], genres: ['RPG'] }] });
  assert.deepEqual(JSON.parse(encodeOutput(value, 'detailed')), value);
  assert.ok(text.length < JSON.stringify(value, null, 2).length);
});

test('membership uses full library beyond 500 and never labels private or incomplete data absent', () => {
  const games = Array.from({ length: 650 }, (_, i) => ({ appid: i + 1 }));
  assert.deepEqual(matchOwnership([650, 700, 650], { games, game_count: 650 }), {
    complete: true, items: [{ app_id: 650, status: 'owned' }, { app_id: 700, status: 'not_owned' }],
  });
  assert.equal(matchOwnership([1], {}).items[0].status, 'unknown');
  assert.equal(matchOwnership([700], { games, game_count: 900 }).items[0].status, 'unknown');
  assert.equal(matchOwnership([1], { game_count: 0 }).items[0].status, 'not_owned');
});

test('MCP exposes detail and validates membership input without networking', async () => {
  const server = new McpServer({ name: 'test', version: '1' });
  registerLibraryTools(server);
  const client = new Client({ name: 'test', version: '1' });
  const [serverTransport, clientTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  try {
    const { tools } = await client.listTools();
    const detail = tools.find(tool => tool.name === 'get_owned_games')?.inputSchema.properties?.detail;
    assert.ok(detail && 'default' in detail);
    assert.equal(detail.default, 'compact');
    assert.equal((await client.callTool({ name: 'check_owned_games', arguments: { app_ids: [] } })).isError, true);
    assert.equal((await client.callTool({ name: 'get_owned_games', arguments: { detail: 'invalid' } })).isError, true);
  } finally {
    await client.close();
    await server.close();
  }
});

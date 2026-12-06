import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js';
import { registerGameInfoTools } from '../dist/tools/game-info.js';

interface ReviewsQuery {
  appid: number;
  languages: string[];
  filter: number;
  num_per_page: number;
}

test('get_game_reviews calls the public reviews API and maps its response', async (t) => {
  const requests: ReviewsQuery[] = [];
  t.mock.method(globalThis, 'fetch', async (url: Parameters<typeof fetch>[0]) => {
    assert.ok(typeof url === 'string');
    const request = new URL(url);
    assert.equal(request.origin, 'https://api.steampowered.com');
    assert.equal(request.pathname, '/IUserReviewsService/GetAppReviews/v1/');
    assert.deepEqual([...request.searchParams.keys()], ['input_json']);
    const input = request.searchParams.get('input_json');
    assert.ok(input);
    const query: ReviewsQuery = JSON.parse(input);
    assert.deepEqual(query.languages, ['english']);
    requests.push(query);

    if (query.appid === 999999999) return Response.json({ response: {} });
    return Response.json({
      response: {
        query_summary: { review_score_desc: 'Positive', total_positive: 9, total_negative: 1 },
        reviews: [{
          author: { playtime_forever: 180, playtime_at_review: 0 },
          review: 'A review',
          timestamp_created: 1700000000,
          voted_up: true,
          votes_up: 7,
          votes_funny: 2,
          written_during_early_access: false,
        }],
      },
    });
  });

  const server = new McpServer({ name: 'test', version: '1' });
  registerGameInfoTools(server);
  const client = new Client({ name: 'test', version: '1' });
  const [serverTransport, clientTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  try {
    async function getReviews(args: {
      app_id: number;
      filter?: 'recent' | 'updated' | 'all';
      count?: number;
    }): Promise<unknown> {
      const result = await client.callTool({ name: 'get_game_reviews', arguments: args }, CallToolResultSchema);
      assert.ok(Array.isArray(result.content));
      const [content] = result.content;
      assert.ok(content?.type === 'text' && typeof content.text === 'string');
      assert.notEqual(result.isError, true, content.text);
      return JSON.parse(content.text);
    }

    const result = await getReviews({ app_id: 620 });
    assert.deepEqual(result, {
      app_id: 620,
      summary: {
        score_description: 'Positive', total_positive: 9, total_negative: 1,
        total_reviews: 10, positive_percent: 90,
      },
      reviews: [{
        recommended: true, text: 'A review', votes_up: 7, votes_funny: 2,
        playtime_at_review_hours: 0, author_playtime_hours: 3,
        created: '2023-11-14T22:13:20.000Z', early_access: false,
      }],
    });
    await getReviews({ app_id: 620, filter: 'recent', count: 100 });
    assert.deepEqual(await getReviews({ app_id: 999999999, filter: 'updated', count: 1 }), {
      error: 'No reviews found for App ID 999999999',
    });
    assert.deepEqual(requests.map(({ filter, num_per_page }) => [filter, num_per_page]), [
      [0, 10], [1, 100], [2, 1],
    ]);
  } finally {
    await client.close();
    await server.close();
  }
});

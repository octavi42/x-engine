import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feedbackLookup } from '../scripts/lib/twitterapi-io.mjs';

test('feedback batches unique IDs and keeps missing posts out of the stamp input', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url.origin, 'https://api.blipbird.com');
    assert.equal(url.pathname, '/twitter/tweets');
    assert.equal(options.headers['x-api-key'], 'metrics');
    assert.equal(options.redirect, 'error');
    const ids = url.searchParams.get('tweet_ids').split(',');
    assert.ok(ids.length <= 100);
    return Response.json({ tweets: [{ id: ids.at(-1), likeCount: 7, bookmarkCount: 4, viewCount: 80 }] });
  });
  const lookup = feedbackLookup({
    X_FEEDBACK_PROVIDER: 'blipbird', BLIPBIRD_API_KEY: 'metrics', TWITTERAPI_IO_KEY: 'legacy',
  });
  const ids = Array.from({ length: 101 }, (_, i) => String(i + 1));
  const rows = await lookup({ ids: [...ids, '101'] });
  assert.equal(fetch.mock.callCount(), 2);
  assert.deepEqual(rows.map(({ id, likes, bookmarks, views }) => [id, likes, bookmarks, views]),
    [['100', 7, 4, 80], ['101', 7, 4, 80]]);
});

test('a missing feedback key never borrows the peer-posts key', () => {
  assert.throws(() => feedbackLookup({ X_FEEDBACK_PROVIDER: 'blipbird', TWITTERAPI_IO_KEY: 'old' }),
    /BLIPBIRD_API_KEY/);
});

test('legacy shutdown bubbles up without a second request', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url.origin, 'https://api.twitterapi.io');
    assert.equal(options.headers['x-api-key'], 'legacy');
    return new Response('service_discontinued', { status: 410 });
  });
  const lookup = feedbackLookup({ TWITTERAPI_IO_KEY: 'legacy', BLIPBIRD_API_KEY: 'unused' });
  await assert.rejects(lookup({ ids: ['42'] }), /410/);
  assert.equal(fetch.mock.callCount(), 1);
});

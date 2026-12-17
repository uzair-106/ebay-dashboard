import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { fetchRecentEbayOrders } from '../services/ebaySyncService';

describe('fetchRecentEbayOrders', () => {
  it('accepts an empty successful orders response', async () => {
    const originalFetch = globalThis.fetch;
    let requestCount = 0;
    globalThis.fetch = async () => {
      requestCount += 1;
      return new Response(JSON.stringify({ orders: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    try {
      const orders = await fetchRecentEbayOrders(
        'test-access-token',
        'https://api.ebay.test',
        '2026-12-01T00:00:00.000Z'
      );
      assert.deepEqual(orders, []);
      assert.equal(requestCount, 1);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('loads all pages when the seller has more than one page of orders', async () => {
    const originalFetch = globalThis.fetch;
    const offsets: string[] = [];
    globalThis.fetch = async (input) => {
      const url = new URL(String(input));
      offsets.push(url.searchParams.get('offset') ?? '');
      const orders =
        offsets.length === 1
          ? Array.from({ length: 200 }, (_, index) => ({ orderId: String(index) }))
          : [{ orderId: 'last-order' }];
      return new Response(JSON.stringify({ orders }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    try {
      const orders = await fetchRecentEbayOrders(
        'test-access-token',
        'https://api.ebay.test',
        '2026-12-01T00:00:00.000Z'
      );
      assert.equal(orders.length, 201);
      assert.deepEqual(offsets, ['0', '200']);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

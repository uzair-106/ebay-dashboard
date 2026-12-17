import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { pool } from '../config/db';
import { EbayApiError } from './ebayApiError';
import { getEbayEndpoints } from './ebayOAuthService';

export interface ActiveEbayListing {
  item_id: string;
  title: string;
  sku: string | null;
  current_price: number | null;
  currency: string | null;
  quantity: number | null;
  quantity_sold: number | null;
  listing_url: string | null;
}

const parser = new XMLParser({
  ignoreAttributes: false,
  removeNSPrefix: true,
  parseTagValue: false,
  trimValues: true,
});

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object'
    ? (value as Record<string, unknown>)
    : {};
}

function textValue(value: unknown): string | null {
  if (typeof value === 'string' || typeof value === 'number') {
    const text = String(value).trim();
    return text || null;
  }
  const text = asRecord(value)['#text'];
  return typeof text === 'string' || typeof text === 'number' ? String(text).trim() || null : null;
}

function numberValue(value: unknown): number | null {
  const text = textValue(value);
  if (text === null) return null;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : null;
}

function xmlErrorMessage(response: Record<string, unknown>): string | null {
  const errors = asRecord(response.Errors);
  const errorList = Array.isArray(response.Errors) ? response.Errors : [response.Errors];
  const messages = errorList
    .map((item) => {
      const error = asRecord(item);
      return textValue(error.LongMessage) ?? textValue(error.ShortMessage);
    })
    .filter((message): message is string => Boolean(message));

  return messages.length > 0
    ? messages.join('; ')
    : textValue(errors.LongMessage) ?? textValue(errors.ShortMessage);
}

export function parseActiveListingsResponse(xml: string): {
  listings: ActiveEbayListing[];
  totalPages: number;
} {
  const validation = XMLValidator.validate(xml);
  if (validation !== true) {
    throw new EbayApiError('eBay Trading API returned malformed XML.');
  }

  const parsed = asRecord(parser.parse(xml));
  const response = asRecord(parsed.GetMyeBaySellingResponse);
  const acknowledgement = textValue(response.Ack);
  if (acknowledgement !== 'Success' && acknowledgement !== 'Warning') {
    throw new EbayApiError(
      xmlErrorMessage(response) ?? 'eBay Trading API rejected the listings request.'
    );
  }

  const activeList = asRecord(response.ActiveList);
  const itemArray = asRecord(activeList.ItemArray);
  const itemValues = itemArray.Item;
  const itemNodes = itemValues === undefined ? [] : Array.isArray(itemValues) ? itemValues : [itemValues];
  const listings = itemNodes.flatMap((itemValue): ActiveEbayListing[] => {
    const item = asRecord(itemValue);
    const itemId = textValue(item.ItemID);
    if (!itemId) return [];

    const sellingStatus = asRecord(item.SellingStatus);
    const currentPrice = asRecord(sellingStatus.CurrentPrice);
    const listingDetails = asRecord(item.ListingDetails);

    return [
      {
        item_id: itemId,
        title: textValue(item.Title) ?? 'Untitled eBay listing',
        sku: textValue(item.SKU),
        current_price: numberValue(currentPrice),
        currency: textValue(currentPrice['@_currencyID']),
        quantity: numberValue(item.Quantity),
        quantity_sold: numberValue(sellingStatus.QuantitySold),
        listing_url: textValue(listingDetails.ViewItemURL),
      },
    ];
  });

  const pagination = asRecord(activeList.PaginationResult);
  const parsedPages = numberValue(pagination.TotalNumberOfPages);
  return {
    listings,
    totalPages: parsedPages === null ? 1 : Math.max(0, Math.floor(parsedPages)),
  };
}

function siteIdForMarketplace(marketplace: string): string {
  const siteIds: Record<string, string> = {
    EBAY_US: '0',
    EBAY_CA: '2',
    EBAY_GB: '3',
    EBAY_AU: '15',
    EBAY_FR: '71',
    EBAY_DE: '77',
  };
  const siteId = siteIds[marketplace];
  if (!siteId) {
    throw new EbayApiError(`Unsupported eBay marketplace for listing sync: ${marketplace}`);
  }
  return siteId;
}

export async function fetchActiveEbayListings(
  accessToken: string,
  marketplace: string
): Promise<ActiveEbayListing[]> {
  const { apiBase } = getEbayEndpoints();
  const endpoint = `${apiBase}/ws/api.dll`;
  const siteId = siteIdForMarketplace(marketplace);
  const listings: ActiveEbayListing[] = [];
  let totalPages = 1;

  for (let page = 1; page <= totalPages && page <= 125; page += 1) {
    const requestBody = `<?xml version="1.0" encoding="utf-8"?>
<GetMyeBaySellingRequest xmlns="urn:ebay:apis:eBLBaseComponents">
  <ActiveList>
    <Include>true</Include>
    <Pagination>
      <EntriesPerPage>200</EntriesPerPage>
      <PageNumber>${page}</PageNumber>
    </Pagination>
  </ActiveList>
</GetMyeBaySellingRequest>`;

    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/xml',
          'X-EBAY-API-CALL-NAME': 'GetMyeBaySelling',
          'X-EBAY-API-COMPATIBILITY-LEVEL': '967',
          'X-EBAY-API-SITEID': siteId,
          'X-EBAY-API-IAF-TOKEN': accessToken,
        },
        body: requestBody,
      });
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'network error';
      throw new EbayApiError(`Could not retrieve active eBay listings: ${reason}`);
    }

    const xml = await response.text();
    if (!response.ok) {
      const validation = XMLValidator.validate(xml);
      if (validation === true) {
        const parsed = asRecord(parser.parse(xml));
        const responseBody = asRecord(parsed.GetMyeBaySellingResponse);
        const detail = xmlErrorMessage(responseBody);
        if (detail) {
          throw new EbayApiError(
            `eBay Trading API listings request failed (HTTP ${response.status}): ${detail}`
          );
        }
      }
      throw new EbayApiError(`eBay Trading API listings request failed (HTTP ${response.status}).`);
    }

    const pageResult = parseActiveListingsResponse(xml);
    listings.push(...pageResult.listings);
    totalPages = pageResult.totalPages;
  }

  if (totalPages > 125) {
    throw new EbayApiError(
      'eBay returned more active listings than the supported 25,000-item limit.'
    );
  }

  return listings;
}

export async function replaceActiveListings(
  accountId: string,
  listings: ActiveEbayListing[]
): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `UPDATE ebay_active_listings
       SET is_active = FALSE
       WHERE account_id = $1 AND is_active = TRUE`,
      [accountId]
    );

    for (const listing of listings) {
      await client.query(
        `INSERT INTO ebay_active_listings (
          account_id, item_id, title, sku, current_price, currency,
          quantity, quantity_sold, listing_url, is_active, last_seen_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, TRUE, NOW())
        ON CONFLICT (account_id, item_id) DO UPDATE SET
          title = EXCLUDED.title,
          sku = EXCLUDED.sku,
          current_price = EXCLUDED.current_price,
          currency = EXCLUDED.currency,
          quantity = EXCLUDED.quantity,
          quantity_sold = EXCLUDED.quantity_sold,
          listing_url = EXCLUDED.listing_url,
          is_active = TRUE,
          last_seen_at = NOW()`,
        [
          accountId,
          listing.item_id,
          listing.title,
          listing.sku,
          listing.current_price,
          listing.currency,
          listing.quantity,
          listing.quantity_sold,
          listing.listing_url,
        ]
      );
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function listActiveListings(accountId: string): Promise<ActiveEbayListing[]> {
  const result = await pool.query(
    `SELECT item_id, title, sku, current_price, currency,
            quantity, quantity_sold, listing_url
     FROM ebay_active_listings
     WHERE account_id = $1 AND is_active = TRUE
     ORDER BY title ASC, item_id ASC`,
    [accountId]
  );

  return result.rows.map((row) => ({
    item_id: String(row.item_id),
    title: String(row.title),
    sku: row.sku === null ? null : String(row.sku),
    current_price: row.current_price === null ? null : Number(row.current_price),
    currency: row.currency === null ? null : String(row.currency),
    quantity: row.quantity === null ? null : Number(row.quantity),
    quantity_sold: row.quantity_sold === null ? null : Number(row.quantity_sold),
    listing_url: row.listing_url === null ? null : String(row.listing_url),
  }));
}

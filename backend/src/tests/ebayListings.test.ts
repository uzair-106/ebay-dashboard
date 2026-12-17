import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseActiveListingsResponse } from '../services/ebayListingsService';

describe('parseActiveListingsResponse', () => {
  it('treats a successful empty active-list response as an empty list', () => {
    const xml = `<?xml version="1.0"?>
      <GetMyeBaySellingResponse xmlns="urn:ebay:apis:eBLBaseComponents">
        <Ack>Success</Ack>
        <ActiveList>
          <ItemArray />
          <PaginationResult>
            <TotalNumberOfPages>0</TotalNumberOfPages>
          </PaginationResult>
        </ActiveList>
      </GetMyeBaySellingResponse>`;

    assert.deepEqual(parseActiveListingsResponse(xml), { listings: [], totalPages: 0 });
  });

  it('extracts listing details when eBay returns one item as an object', () => {
    const xml = `<?xml version="1.0"?>
      <GetMyeBaySellingResponse xmlns="urn:ebay:apis:eBLBaseComponents">
        <Ack>Success</Ack>
        <ActiveList>
          <ItemArray>
            <Item>
              <ItemID>12345</ItemID>
              <Title>Vintage watch</Title>
              <SKU>WATCH-1</SKU>
              <Quantity>4</Quantity>
              <ListingDetails>
                <ViewItemURL>https://www.ebay.com/itm/12345</ViewItemURL>
              </ListingDetails>
              <SellingStatus>
                <CurrentPrice currencyID="USD">19.95</CurrentPrice>
                <QuantitySold>2</QuantitySold>
              </SellingStatus>
            </Item>
          </ItemArray>
          <PaginationResult>
            <TotalNumberOfPages>1</TotalNumberOfPages>
          </PaginationResult>
        </ActiveList>
      </GetMyeBaySellingResponse>`;

    assert.deepEqual(parseActiveListingsResponse(xml), {
      listings: [
        {
          item_id: '12345',
          title: 'Vintage watch',
          sku: 'WATCH-1',
          current_price: 19.95,
          currency: 'USD',
          quantity: 4,
          quantity_sold: 2,
          listing_url: 'https://www.ebay.com/itm/12345',
        },
      ],
      totalPages: 1,
    });
  });

  it('returns eBay error details instead of treating a rejected response as empty', () => {
    const xml = `<GetMyeBaySellingResponse>
      <Ack>Failure</Ack>
      <Errors>
        <ShortMessage>Access denied</ShortMessage>
      </Errors>
    </GetMyeBaySellingResponse>`;

    assert.throws(() => parseActiveListingsResponse(xml), /Access denied/);
  });
});

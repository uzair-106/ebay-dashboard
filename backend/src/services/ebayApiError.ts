export class EbayApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EbayApiError';
  }
}

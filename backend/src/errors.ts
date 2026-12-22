export class HttpError extends Error {
  constructor(public status: number, message: string, public code = message) { super(message); }
}

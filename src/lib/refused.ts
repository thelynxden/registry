/** A request the site refuses, with the HTTP status that says why. */
export class Refused extends Error {
  readonly status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

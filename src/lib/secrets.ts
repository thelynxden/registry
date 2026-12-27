import { createHash, randomBytes } from "node:crypto";

/** 256 random bits, as text for a URL or header. */
export const secret = () => randomBytes(32).toString("base64url");
/** What the database keeps in place of a secret. The secrets are random, so they need no salt. */
export const hashOf = (text: string) => createHash("sha256").update(text).digest("hex");

import { administer } from "../../../../../lib/admin.ts";
import { answer, authorized, body, json } from "../../../../../lib/api.ts";
import { db } from "../../../../../lib/db.ts";

export const POST = (request: Request, { params }: { params: Promise<{ action: string }> }) => answer(async () => {
  const database = await db(), by = await authorized(database, request, true);
  return json(await administer(database, by, (await params).action, await body(request)));
});

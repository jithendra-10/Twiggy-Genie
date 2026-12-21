import { previewOrder } from "@/services/checkout";
import { handle, requireUser } from "../../_lib/http";

export const POST = handle(async (req: Request) => {
  const user = await requireUser(req);
  return Response.json(await previewOrder(user));
});

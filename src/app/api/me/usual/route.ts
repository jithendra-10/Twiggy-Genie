import { orderMemory } from "@/services/memory";
import { handle, requireUser } from "../../_lib/http";

/** The signed-in user's usual orders and last order, from their own history. */
export const GET = handle(async (req: Request) => Response.json(await orderMemory(await requireUser(req))));

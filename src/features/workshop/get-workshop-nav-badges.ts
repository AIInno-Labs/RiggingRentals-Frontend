import { countWorkOrders, getBoard } from "@/features/workshop/api/workshop-api";

export type WorkshopNavBadges = {
  "/workshop": number;
  "/workshop/repairs": number;
};

/** Open workshop workload for sidebar badges: jobs to pick or check in, work orders to confirm or finish. */
export async function getWorkshopNavBadges(): Promise<WorkshopNavBadges> {
  const [board, workOrders] = await Promise.all([
    getBoard(false),
    countWorkOrders("pending_confirmation,open").catch(() => 0),
  ]);
  const returnsOpen = board.returns.filter((o) => o.status !== "returned").length;
  return {
    "/workshop": board.dispatch.length + returnsOpen,
    "/workshop/repairs": workOrders,
  };
}

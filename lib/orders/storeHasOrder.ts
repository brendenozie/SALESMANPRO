import prisma from "@/server/db/prismadb";
import { isValidObjectId } from "@/lib/auth/tenantScope";

/** Whether a store has a part in an order. A shared order holds several stores' items. */
export async function storeHasOrder(orderId: unknown, companyId: string): Promise<boolean> {
  if (!isValidObjectId(String(orderId))) return false;
  const count = await prisma.customerOrder.count({
    where: {
      id: String(orderId),
      OR: [{ companyId }, { items: { some: { OR: [{ marketplaceListing: { companyId } }, { product: { companyId } }] } } }],
    },
  });
  return count > 0;
}

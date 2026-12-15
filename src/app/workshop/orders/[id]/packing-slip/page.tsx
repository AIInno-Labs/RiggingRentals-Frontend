import { redirect } from "next/navigation";

/** The packing slip is printed as the delivery docket (GET /orders/{id}/packing-slip). */
export default async function PackingSlipRedirectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/workshop/orders/${id}/delivery-docket`);
}

"use client";

import { clientPage } from "@/lib/data/client-page";
import { getPackingSlip } from "@/features/workshop/api/workshop-api";
import { lineLabel, plain, shortDate, shortDateTime } from "@/features/workshop/components/parts";
import {
  DocBanner,
  DocBox,
  DocBoxes,
  DocHeader,
  DocNotes,
  DocPage,
  DocSignatures,
  DocTable,
  Tick,
  rowsByKit,
} from "@/features/workshop/components/doc-sheet";

/** Delivery docket / truck docket (GET /orders/{id}/packing-slip): what's on the truck, by serial and pack. */
async function DeliveryDocketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const slip = await getPackingSlip(id);
  const order = slip.order;

  const packOf = new Map<string, string>();
  for (const pack of order.packs) for (const item of pack.items) packOf.set(item.assignmentId, pack.label);
  const hasPacks = order.packs.length > 0;
  const hasMeters = order.lines.some((l) => l.assets.some((a) => a.dispatchMeter !== null));

  const rows = rowsByKit(order.lines, (line) =>
    line.assets.length === 0
      ? [{ key: line.id, muted: true, cells: ["—", lineLabel(line), ...(hasMeters ? ["—"] : []), ...(hasPacks ? ["—"] : []), <Tick key="t" />] }]
      : line.assets.map((a) => ({
          key: a.id,
          cells: [
            <span key="s" className="font-mono font-semibold">{a.serialNo}</span>,
            lineLabel(line),
            ...(hasMeters ? [plain(a.dispatchMeter)] : []),
            ...(hasPacks ? [packOf.get(a.id) ?? "—"] : []),
            <Tick key="t" />,
          ],
        })),
  );

  const packLines = order.packs.map((p) => {
    const size = [p.lengthCm, p.widthCm, p.heightCm].every((v) => v !== null)
      ? `${plain(p.lengthCm)}×${plain(p.widthCm)}×${plain(p.heightCm)} cm`
      : null;
    return `${p.label}: ${p.items.length} item${p.items.length === 1 ? "" : "s"}${size ? ` · ${size}` : ""}${
      p.weightKg !== null ? ` · ${plain(p.weightKg)} kg` : ""
    }`;
  });

  const notes = [
    ...order.lines.filter((l) => l.lineNotes?.trim()).map((l) => `${lineLabel(l)}: ${l.lineNotes}`),
    order.dispatchNotes?.trim() ? `Dispatch: ${order.dispatchNotes}` : "",
    order.jobNotes?.trim() ?? "",
  ]
    .filter(Boolean)
    .join("\n");

  return (
    <DocPage backHref={`/workshop/orders/${order.id}`}>
      <DocHeader
        title="Delivery Docket"
        number={order.orderNo}
        company={slip}
        meta={[
          slip.dispatched ? `Dispatched ${shortDateTime(order.dispatchedAt)}` : "Not dispatched yet",
          `Printed ${shortDateTime(slip.printedAt)}`,
        ]}
      />
      {!slip.dispatched ? <DocBanner tone="draft">Draft — this order hasn&apos;t been dispatched yet.</DocBanner> : null}
      <DocBoxes>
        <DocBox
          label="Deliver to"
          title={order.customerName ?? ""}
          lines={[
            slip.contactName ? `Site contact: ${slip.contactName}${slip.contactPhone ? ` · ${slip.contactPhone}` : ""}` : null,
            order.jobsite ? `Site: ${order.jobsite}` : null,
            order.deliveryAddress,
          ]}
        />
        <DocBox
          label="Delivery"
          title={`Contract ${order.orderNo}${order.customerPo ? ` · PO ${order.customerPo}` : ""}`}
          lines={[
            `Hire ${shortDate(order.hireStart)} → ${shortDate(order.hireEnd)}`,
            `Driver: ${order.driverName || "____________"} · Rego: ${order.vehicleRego || "______"}`,
            hasPacks ? `${order.packs.length} pack${order.packs.length === 1 ? "" : "s"} · ${plain(order.totalWeightKg ?? 0)} kg total` : null,
          ]}
        />
      </DocBoxes>
      <DocTable
        columns={[
          { label: "RRP", className: "w-[16%]" },
          { label: "Item" },
          ...(hasMeters ? [{ label: "Hours out", className: "w-[12%]" }] : []),
          ...(hasPacks ? [{ label: "Pack", className: "w-[14%]" }] : []),
          { label: "Rec'd", className: "w-[8%] text-center" },
        ]}
        rows={rows}
      />
      {packLines.length > 0 ? <DocNotes label="Packs" text={packLines.join("\n")} /> : null}
      <DocNotes text={notes} />
      <DocSignatures
        labels={["Dispatched by", "Received by (print & sign)", "Date / time"]}
        footnote="Check every item on arrival and note any damage or shortage before signing."
      />
    </DocPage>
  );
}

export default clientPage(DeliveryDocketPage);

"use client";

import { clientPage } from "@/lib/data/client-page";
import { getPackingSlip, listAvailableSerials } from "@/features/workshop/api/workshop-api";
import { lineLabel, shortDate, shownStatus, statusWords } from "@/features/workshop/components/parts";
import { summarisePeople } from "@/features/workshop/components/job-board";
import {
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

/** Picking slip: every serial to pull from the yard, line by line, with its certificate. */
async function PickingSlipPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const slip = await getPackingSlip(id);
  const order = slip.order;

  // Certificate dates for the picked serials (the pick list for each line knows them).
  const perLine = await Promise.all(
    order.lines.map((line) => listAvailableSerials(order.id, line.id).catch(() => [])),
  );
  const certOf = new Map<string, string | null>();
  perLine.flat().forEach((s) => certOf.set(s.instrumentId, s.certificateExpiresOn));

  const rows = rowsByKit(order.lines, (line) => {
    const picked = line.assets.map((a) => {
      const cert = certOf.get(a.instrumentId);
      return {
        key: a.id,
        cells: [
          <span key="s" className="font-mono font-semibold">{a.serialNo}</span>,
          lineLabel(line),
          cert ? `to ${shortDate(cert)}` : "—",
          <Tick key="t" />,
        ],
      };
    });
    const empty = Array.from({ length: Math.max(0, (line.qty ?? 0) - line.assets.length) }, (_, i) => ({
      key: `${line.id}-empty-${i}`,
      muted: true,
      cells: ["—", lineLabel(line), "assign serial", <Tick key="t" />],
    }));
    return [...picked, ...empty];
  });

  const notes = [
    ...order.lines.filter((l) => l.lineNotes?.trim()).map((l) => `${lineLabel(l)}: ${l.lineNotes}`),
    order.jobNotes?.trim() ?? "",
  ]
    .filter(Boolean)
    .join("\n");
  const people = summarisePeople(order);

  return (
    <DocPage backHref={`/workshop/orders/${order.id}`}>
      <DocHeader
        title="Picking Slip"
        number={order.orderNo}
        company={slip}
        meta={[`Status: ${statusWords(shownStatus(order))}`, `Hire from ${shortDate(order.hireStart)}`]}
      />
      <DocBoxes>
        <DocBox
          label="Deliver to"
          title={order.customerName ?? ""}
          lines={[
            slip.contactName ? `Contact: ${slip.contactName}${slip.contactPhone ? ` · ${slip.contactPhone}` : ""}` : null,
            order.jobsite ? `Site: ${order.jobsite}` : null,
            order.deliveryAddress,
          ]}
        />
        <DocBox
          label="Order"
          title={`Contract ${order.orderNo}`}
          lines={[
            order.customerPo ? `Cust job / PO: ${order.customerPo}` : null,
            `Hire ${shortDate(order.hireStart)} → ${shortDate(order.hireEnd)}`,
            people || "Picker: ____________",
          ]}
        />
      </DocBoxes>
      <DocTable
        columns={[
          { label: "RRP number", className: "w-[18%]" },
          { label: "Description" },
          { label: "Cert", className: "w-[18%]" },
          { label: "Picked", className: "w-[10%] text-center" },
        ]}
        rows={rows}
      />
      <DocNotes text={notes} />
      <DocSignatures labels={["Picked by", "Checked by", "Date"]} />
    </DocPage>
  );
}

export default clientPage(PickingSlipPage);

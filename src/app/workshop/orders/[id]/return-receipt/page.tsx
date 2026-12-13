"use client";

import { clientPage } from "@/lib/data/client-page";
import { getReturnSlip } from "@/features/workshop/api/workshop-api";
import { money, plain, shortDate, shortDateTime } from "@/features/workshop/components/parts";
import {
  DocBanner,
  DocBox,
  DocBoxes,
  DocHeader,
  DocNotes,
  DocPage,
  DocSignatures,
  DocTable,
} from "@/features/workshop/components/doc-sheet";

/** Return receipt / off-hire docket (GET /orders/{id}/return-slip). */
async function ReturnReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const slip = await getReturnSlip(id);
  const sheet = slip.sheet;
  const items = sheet.categories.flatMap((c) => c.items);
  const lastBack = items
    .map((i) => i.returnedAt)
    .filter((v): v is string => !!v)
    .sort()
    .at(-1);

  const rows = items.map((item) => {
    const flags = [item.damaged && "Damaged", item.cleaningRequired && "Dirty", item.missing && "Missing"].filter(Boolean);
    const fees = (item.damageCharge ?? 0) + (item.cleaningCharge ?? 0) + (item.missingCharge ?? 0);
    return {
      key: item.assignmentId,
      muted: !item.returned,
      cells: [
        <span key="s" className="font-mono font-semibold">{item.serialNo}</span>,
        [item.sku, item.modelName].filter(Boolean).join(" "),
        plain(item.dispatchMeter),
        item.returned ? plain(item.returnMeter) : "—",
        item.returned ? shortDateTime(item.returnedAt) : "Still out",
        item.returned ? (flags.length ? flags.join(", ") : "OK") : "—",
        item.returned ? (fees > 0 ? money(fees) : "None") : "—",
      ],
    };
  });

  const notes = items
    .filter((i) => i.notes?.trim() || i.chargeNotes?.trim())
    .map((i) => `${i.serialNo}: ${[i.notes?.trim(), i.chargeNotes?.trim()].filter(Boolean).join(" · ")}`)
    .join("\n");

  return (
    <DocPage backHref={`/workshop/orders/${sheet.orderId}`}>
      <DocHeader
        title="Return Receipt"
        number={sheet.orderNo}
        company={slip}
        meta={["Off-hire docket", lastBack ? `Returned ${shortDate(lastBack)}` : "Nothing back yet"]}
      />
      {!slip.fullyReturned ? (
        <DocBanner>
          Partial return — {sheet.outstandingCount} unit{sheet.outstandingCount === 1 ? "" : "s"} still on hire.
        </DocBanner>
      ) : null}
      <DocBoxes>
        <DocBox
          label="Hirer"
          title={sheet.customerName ?? ""}
          lines={[
            slip.contactName ? `Contact: ${slip.contactName}${slip.contactPhone ? ` · ${slip.contactPhone}` : ""}` : null,
            sheet.deliveryAddress,
          ]}
        />
        <DocBox
          label="Hire"
          title={`Contract ${sheet.orderNo}`}
          lines={[
            `${shortDate(sheet.hireStart)} → ${shortDate(sheet.hireEnd)}`,
            sheet.offRentAt ? `Off rent ${shortDateTime(sheet.offRentAt)}` : null,
            sheet.jobsite ? `Jobsite: ${sheet.jobsite}` : null,
          ]}
        />
      </DocBoxes>
      <DocTable
        columns={[
          { label: "RRP", className: "w-[13%]" },
          { label: "Item" },
          { label: "Out m", className: "w-[8%]" },
          { label: "Back m", className: "w-[8%]" },
          { label: "Returned", className: "w-[15%]" },
          { label: "Condition", className: "w-[13%]" },
          { label: "Fees", className: "w-[10%]" },
        ]}
        rows={rows}
      />
      {sheet.totalCharges ? (
        <p className="mt-3 text-right text-[13px] font-semibold">Charges to invoice: {money(sheet.totalCharges)}</p>
      ) : null}
      <DocNotes label="Inspection notes" text={notes} />
      <DocSignatures
        labels={["Returned by", "Inspected by", "Date"]}
        footnote="Proof of return — not a tax invoice. Finance issues the final hire invoice separately."
      />
    </DocPage>
  );
}

export default clientPage(ReturnReceiptPage);

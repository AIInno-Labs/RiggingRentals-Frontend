"use client";

import { clientPage } from "@/lib/data/client-page";
import { getOrder, getReturnSlip, type ReturnSheetItem } from "@/features/workshop/api/workshop-api";
import { groupLinesByKit, money, plain, shortDate, shortDateTime } from "@/features/workshop/components/parts";
import {
  DocBanner,
  DocBox,
  DocBoxes,
  DocHeader,
  DocNotes,
  DocPage,
  DocSignatures,
  DocTable,
  type DocRow,
} from "@/features/workshop/components/doc-sheet";

/** Return receipt / off-hire docket (GET /orders/{id}/return-slip). */
async function ReturnReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // The order tells which kit each line came from; the docket still prints without it.
  const [slip, order] = await Promise.all([getReturnSlip(id), getOrder(id).catch(() => null)]);
  const sheet = slip.sheet;
  const items = sheet.categories.flatMap((c) => c.items);
  const lastBack = items
    .map((i) => i.returnedAt)
    .filter((v): v is string => !!v)
    .sort()
    .at(-1);

  const toRow = (item: ReturnSheetItem): DocRow => {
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
  };

  // Kit orders: each kit's serials under a "Kit: name · 3 of 5 back" heading, then the loose ones.
  const groups = order ? groupLinesByKit(order.lines) : [];
  const knownLines = new Set(groups.flatMap((group) => group.lines.map((line) => line.id)));
  const unmatched = items.filter((item) => !knownLines.has(item.orderLineId)).map(toRow);
  const rows: DocRow[] = groups.some((group) => group.kitName !== null)
    ? [...groups.flatMap((group) => {
        const lineIds = new Set(group.lines.map((line) => line.id));
        const groupItems = items.filter((item) => lineIds.has(item.orderLineId));
        if (groupItems.length === 0) return [];
        const back = groupItems.filter((item) => item.returned).length;
        return [
          {
            key: `section-${group.key}`,
            cells: [],
            section:
              group.kitName === null
                ? "Other items"
                : `Kit: ${group.kitName} · ${back} of ${groupItems.length} back`,
          },
          ...groupItems.map(toRow),
        ];
      }), ...unmatched]
    : items.map(toRow);

  const notes = items
    .filter((i) => i.notes?.trim() || i.chargeNotes?.trim())
    .map((i) => `${i.serialNo}: ${[i.notes?.trim(), i.chargeNotes?.trim()].filter(Boolean).join(" · ")}`)
    .join("\n");

  return (
    <DocPage backHref={`/workshop/orders/${sheet.orderId}`}>
      <DocHeader
        title="Return Docket"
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
            sheet.offRentAt ? `Off-hire ${shortDateTime(sheet.offRentAt)}` : null,
            sheet.jobsite ? `Site: ${sheet.jobsite}` : null,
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

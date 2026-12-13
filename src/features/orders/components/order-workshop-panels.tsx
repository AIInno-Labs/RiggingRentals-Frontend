"use client";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DetailList, Panel, PanelHeader, TableFrame } from "@/features/super-admin/components/common/layout-parts";
import { ToneBadge, type Tone } from "@/features/super-admin/components/common/badges";
import type { LineAsset, Order } from "@/features/workshop/api/workshop-api";
import {
  lineLabel,
  money,
  neededCount,
  pickedCount,
  plain,
  shortDateTime,
} from "@/features/workshop/components/parts";

/*
 * Desk view of the real order (GET /orders/{id}): which serials the workshop
 * picked, what happened to them, who worked on it and how it went out.
 */

function assetStage(asset: LineAsset): { label: string; tone: Tone } {
  if (asset.returnedAt) {
    if (asset.missingFlag) return { label: "Missing", tone: "bad" };
    if (asset.damageFlag) return { label: "Returned damaged", tone: "bad" };
    if (asset.cleaningFlag) return { label: "Returned dirty", tone: "warn" };
    return { label: "Returned", tone: "ok" };
  }
  if (asset.dispatchedAt) return { label: "On hire", tone: "brand" };
  return { label: "Picked", tone: "neutral" };
}

function charges(asset: LineAsset): number {
  return (
    (asset.damageCharge ?? 0) + (asset.cleaningCharge ?? 0) + (asset.missingCharge ?? 0) + (asset.overageAmount ?? 0)
  );
}

export function AssignedSerialsPanel({ order }: { order: Order }) {
  const rows = order.lines.flatMap((line) => line.assets.map((asset) => ({ line, asset })));
  const picked = pickedCount(order);
  const needed = neededCount(order);

  return (
    <Panel>
      <PanelHeader title="Assigned serials" subtitle={`${picked} of ${needed} picked by the workshop`} />
      {rows.length === 0 ? (
        <p className="px-7 pb-7 text-[15px] text-zinc-500">No serials picked yet. The workshop picks them before dispatch.</p>
      ) : (
        <TableFrame className="px-7 pb-6">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Serial</TableHead>
                <TableHead>Item</TableHead>
                <TableHead>Where</TableHead>
                <TableHead>Out meter</TableHead>
                <TableHead>In meter</TableHead>
                <TableHead className="text-right">Charges</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ line, asset }) => {
                const stage = assetStage(asset);
                const total = charges(asset);
                return (
                  <TableRow key={asset.id}>
                    <TableCell className="font-mono text-[13.5px] text-brand-ink">{asset.serialNo}</TableCell>
                    <TableCell className="whitespace-normal">{lineLabel(line)}</TableCell>
                    <TableCell>
                      <ToneBadge tone={stage.tone} className="mr-0">
                        {stage.label}
                      </ToneBadge>
                    </TableCell>
                    <TableCell className="tabular-nums">{plain(asset.dispatchMeter)}</TableCell>
                    <TableCell className="tabular-nums">{plain(asset.returnMeter)}</TableCell>
                    <TableCell className="text-right tabular-nums">{total ? money(total) : "—"}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableFrame>
      )}
    </Panel>
  );
}

function crew(order: Order, task: string): string {
  return order.assignees
    .filter((a) => a.task === task)
    .map((a) => a.name)
    .join(", ");
}

export function WorkshopProgressPanel({ order }: { order: Order }) {
  const packs = order.packs.length;
  return (
    <Panel>
      <PanelHeader title="Workshop" subtitle="Pick, pack and dispatch" />
      <div className="px-7 pt-1 pb-7">
        <DetailList
          className="grid-cols-[96px_minmax(0,1fr)]"
          rows={[
            ["Picked", `${pickedCount(order)} of ${neededCount(order)}`],
            ["Pre-pick", crew(order, "pre_pick")],
            ["Packing", crew(order, "pack")],
            [
              "Packs",
              packs
                ? `${packs} pack${packs === 1 ? "" : "s"}${order.totalWeightKg ? ` · ${plain(order.totalWeightKg)} kg` : ""}`
                : "",
            ],
            [
              "Dispatched",
              order.dispatchedAt
                ? [shortDateTime(order.dispatchedAt), order.dispatchedByName].filter(Boolean).join(" · by ")
                : "",
            ],
            ["Driver", [order.driverName, order.vehicleRego].filter(Boolean).join(" · ")],
            ...(order.certificateOverrides.length
              ? ([["Cert override", order.certificateOverrides.map((c) => c.serialNo).join(", ")]] as [string, string][])
              : []),
          ]}
        />
      </div>
    </Panel>
  );
}

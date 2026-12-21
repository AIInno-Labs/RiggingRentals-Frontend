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
  const returned = asset.status ? asset.status === "returned" : !!asset.returnedAt;
  if (returned) {
    if (asset.missingFlag) return { label: "Missing", tone: "bad" };
    if (asset.damageFlag) return { label: "Returned damaged", tone: "bad" };
    if (asset.cleaningFlag) return { label: "Returned dirty", tone: "warn" };
    return { label: "Returned", tone: "ok" };
  }
  const dispatched = asset.status ? asset.status === "dispatched" : !!asset.dispatchedAt;
  if (dispatched) return { label: "On hire", tone: "brand" };
  return { label: "Picked", tone: "neutral" };
}

function returnStatusBadge(status: string): { label: string; tone: Tone } {
  if (status === "returned") return { label: "Returned", tone: "ok" };
  if (status === "partially_returned") return { label: "Partially returned", tone: "warn" };
  return { label: "Not returned", tone: "neutral" };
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
                <TableHead>Kit return</TableHead>
                <TableHead>Hours out</TableHead>
                <TableHead>Hours in</TableHead>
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
                    <TableCell>
                      {line.returnStatus ? (
                        <ToneBadge tone={returnStatusBadge(line.returnStatus).tone} className="mr-0">
                          {returnStatusBadge(line.returnStatus).label}
                        </ToneBadge>
                      ) : (
                        "—"
                      )}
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
      {order.kitReturnStatus && order.kitReturnStatus.length > 0 ? (
        <div className="border-t border-zinc-100 px-7 pt-5 pb-7">
          <p className="mb-3 text-[13px] font-medium text-zinc-500">Kit returns</p>
          <div className="flex flex-col gap-2">
            {order.kitReturnStatus.map((kit) => {
              const badge = returnStatusBadge(kit.status);
              return (
                <div key={kit.customKitId} className="flex items-center justify-between gap-3">
                  <span className="text-[14px] text-brand-ink">{kit.kitName ?? "Kit"}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] text-zinc-500 tabular-nums">
                      {kit.returnedUnits} of {kit.totalUnits} returned
                    </span>
                    <ToneBadge tone={badge.tone} className="mr-0">
                      {badge.label}
                    </ToneBadge>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </Panel>
  );
}

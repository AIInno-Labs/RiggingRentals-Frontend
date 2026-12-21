"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { SelectBox } from "@/components/ui/select-box";
import { Textarea } from "@/components/ui/textarea";
import { Field, FieldRow } from "@/features/super-admin/components/common/form-parts";
import { FormDialog } from "@/features/super-admin/components/common/overlays";
import {
  createWorkOrder,
  updateWorkOrder,
  WORK_ORDER_TYPES,
  type WorkOrder,
  type WorkOrderInput,
} from "@/features/workshop/api/workshop-api";
import { listAssets } from "@/features/ops/api/rental-api";
import { refreshData } from "@/lib/data/refresh";
import { errorMessage, hasAction } from "./parts";
import { typeLabel, workOrderUnit } from "./work-order-parts";

/** A serial the workshop can raise a work order against. */
export type UnitOption = { id: string; label: string; status: string; serialNo: string; sku: string; modelName: string };

/** The unit picked in a form, as the demo store needs it. */
export function unitInfo(units: UnitOption[], id: string) {
  const unit = units.find((u) => u.id === id);
  return unit ? { serialNo: unit.serialNo, sku: unit.sku, modelName: unit.modelName } : undefined;
}

/** Every serial except retired ones, labelled "SN · SKU Name". Empty on error. */
export async function loadUnitOptions(): Promise<UnitOption[]> {
  const assets = await listAssets().catch(() => []);
  return assets
    .filter((a) => a.status !== "retired")
    .map((a) => ({
      id: a.id,
      label: [a.serial_number, [a.modelSku, a.modelName].filter(Boolean).join(" ")].filter(Boolean).join(" · "),
      status: a.status,
      serialNo: a.serial_number,
      sku: a.modelSku,
      modelName: a.modelName,
    }));
}

/**
 * Create / update rights. The backend has no WORK_ORDER_CREATE / _UPDATE
 * privilege yet (no endpoints), so whoever can complete work orders gets them
 * until it does.
 */
export function workOrderEditRights(privileges: string[]) {
  const completer = hasAction(privileges, "WORK_ORDER_COMPLETE");
  return {
    canCreate: hasAction(privileges, "WORK_ORDER_CREATE") || completer,
    canUpdate: hasAction(privileges, "WORK_ORDER_UPDATE") || completer,
  };
}

/** "available" → "available", "in_inspection" → "in inspection". */
export function unitStatusText(status: string) {
  return status.replaceAll("_", " ");
}

/** Shared fields of the "Log a repair" card and the New / Update work order modal. */
export function readWorkOrderForm(data: FormData, fallbackType: string): WorkOrderInput {
  const text = (key: string) => String(data.get(key) ?? "").trim();
  const num = (key: string) => {
    const raw = text(key);
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
  };
  return {
    type: text("type") || fallbackType,
    title: text("title"),
    description: text("description") || null,
    dueDate: text("dueDate") || null,
    estHours: num("estHours"),
    partsCost: num("partsCost"),
    labourCost: num("labourCost"),
  };
}

/** Number input with a "$" in front (uncontrolled, read through FormData). */
export function DollarInput({ id, name, defaultValue }: { id: string; name: string; defaultValue?: number | null }) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[15px] text-zinc-500">$</span>
      <Input
        id={id}
        name={name}
        type="number"
        min={0}
        step="0.01"
        inputMode="decimal"
        defaultValue={defaultValue ?? ""}
        placeholder="0.00"
        className="pl-7! tabular-nums"
      />
    </div>
  );
}

/**
 * New work order (pick a unit and type) or Update work order (hours, costs,
 * due date, notes). Centre modal; mount it fresh each time it opens.
 */
export function WorkOrderFormDialog({
  open,
  onOpenChange,
  workOrder,
  units = [],
  defaultType = "preventive",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Null = new work order. */
  workOrder: WorkOrder | null;
  units?: UnitOption[];
  defaultType?: string;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const editing = !!workOrder;

  function submit(data: FormData) {
    const input = readWorkOrderForm(data, workOrder?.type ?? defaultType);
    const instrumentId = String(data.get("instrumentId") ?? "");
    if (!editing && !instrumentId) return setError("Pick the unit this work order is for.");
    if (!input.title) return setError("Give the work order a short title.");
    setError(null);
    start(async () => {
      try {
        const saved = workOrder
          ? await updateWorkOrder(workOrder.id, input)
          : await createWorkOrder({ ...input, instrumentId }, unitInfo(units, instrumentId));
        toast.success(workOrder ? `${workOrder.woNo} updated` : `${saved.woNo ?? "Work order"} created`);
        refreshData();
        onOpenChange(false);
      } catch (err) {
        setError(errorMessage(err));
      }
    });
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={workOrder ? `Update ${workOrder.woNo}` : "New work order"}
      subtitle={workOrder ? workOrderUnit(workOrder) : "Takes the unit out of the yard until it's completed."}
      error={error}
      pending={pending}
      submitLabel={workOrder ? "Save changes" : "Create work order"}
      onSubmit={submit}
    >
      {!editing ? (
        <FieldRow>
          <Field label="Unit" htmlFor="wo-unit" required>
            <SelectBox id="wo-unit" name="instrumentId" defaultValue="">
              <option value="" disabled>
                {units.length ? "Pick a unit" : "No units found"}
              </option>
              {units.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {unit.label} ({unitStatusText(unit.status)})
                </option>
              ))}
            </SelectBox>
          </Field>
          <Field label="Type" htmlFor="wo-type" required>
            <SelectBox id="wo-type" name="type" defaultValue={defaultType}>
              {WORK_ORDER_TYPES.map((type) => (
                <option key={type} value={type}>
                  {typeLabel(type)}
                </option>
              ))}
            </SelectBox>
          </Field>
        </FieldRow>
      ) : null}
      <Field label="Title" htmlFor="wo-title" required>
        <Input id="wo-title" name="title" defaultValue={workOrder?.title ?? ""} placeholder="e.g. 6-monthly service" maxLength={200} />
      </Field>
      <Field label="Details" htmlFor="wo-details">
        <Textarea
          id="wo-details"
          name="description"
          rows={3}
          defaultValue={workOrder?.description ?? ""}
          placeholder="What's wrong, or what the job involves"
        />
      </Field>
      <FieldRow>
        <Field label="Due date" htmlFor="wo-due">
          <Input id="wo-due" name="dueDate" type="date" defaultValue={workOrder?.dueDate?.slice(0, 10) ?? ""} />
        </Field>
        <Field label="Estimated hours" htmlFor="wo-hours">
          <Input
            id="wo-hours"
            name="estHours"
            type="number"
            min={0}
            step="0.5"
            inputMode="decimal"
            defaultValue={workOrder?.estHours ?? ""}
            placeholder="e.g. 4"
          />
        </Field>
      </FieldRow>
      <FieldRow>
        <Field label="Parts" htmlFor="wo-parts">
          <DollarInput id="wo-parts" name="partsCost" defaultValue={workOrder?.partsCost} />
        </Field>
        <Field label="Labour" htmlFor="wo-labour">
          <DollarInput id="wo-labour" name="labourCost" defaultValue={workOrder?.labourCost} />
        </Field>
      </FieldRow>
    </FormDialog>
  );
}

"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { SelectBox } from "@/components/ui/select-box";
import { Textarea } from "@/components/ui/textarea";
import { BrandCheckbox, Field, FieldRow } from "@/features/super-admin/components/common/form-parts";
import { FormDialog } from "@/features/super-admin/components/common/overlays";
import { saveSchedule, type MaintenanceSchedule, type ScheduleUnit } from "@/features/workshop/api/schedules-api";
import { addDays, addInterval, intervalText, ymd } from "@/features/workshop/demo/workshop-demo";
import { refreshData } from "@/lib/data/refresh";
import { errorMessage, shortDate } from "./parts";
import { typeLabel } from "./work-order-parts";
import { unitStatusText, type UnitOption } from "./work-order-form-dialog";

export const SCHEDULE_TYPES = ["preventive", "inspection", "cleaning", "turnaround", "repair"];
const UNITS: { value: ScheduleUnit; label: string }[] = [
  { value: "days", label: "Days" },
  { value: "weeks", label: "Weeks" },
  { value: "months", label: "Months" },
];

/** New / Edit maintenance schedule (centre modal). Mount it fresh each time it opens. */
export function ScheduleFormDialog({
  open,
  onOpenChange,
  schedule,
  units,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Null = new schedule. */
  schedule: MaintenanceSchedule | null;
  units: UnitOption[];
}) {
  const today = ymd(new Date());
  const [unitId, setUnitId] = useState(schedule?.instrumentId ?? "");
  const [title, setTitle] = useState(schedule?.title ?? "");
  const [type, setType] = useState(schedule?.type ?? "preventive");
  const [every, setEvery] = useState(String(schedule?.every ?? 6));
  const [unit, setUnit] = useState<ScheduleUnit>(schedule?.unit ?? "months");
  const [lastDone, setLastDone] = useState(schedule?.lastDoneOn ?? "");
  // Blank = worked out from "last done" (or today) + the interval.
  const [nextDue, setNextDue] = useState(schedule?.nextDueOn ?? "");
  const [hours, setHours] = useState(schedule?.estHours == null ? "" : String(schedule.estHours));
  const [auto, setAuto] = useState(schedule?.autoCreate ?? true);
  const [lead, setLead] = useState(String(schedule?.leadDays ?? 7));
  const [active, setActive] = useState(schedule?.active ?? true);
  const [notes, setNotes] = useState(schedule?.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const everyNum = Math.max(1, Math.floor(Number(every) || 0));
  const computedNext = addInterval(lastDone || today, everyNum, unit);
  const due = nextDue || computedNext;
  const leadNum = Math.max(0, Math.floor(Number(lead) || 0));
  const unitChoices = schedule && !units.some((u) => u.id === schedule.instrumentId)
    ? [{
        id: schedule.instrumentId,
        label: [schedule.serialNo, `${schedule.sku} ${schedule.modelName}`.trim()].filter(Boolean).join(" · "),
        status: "sample",
        serialNo: schedule.serialNo,
        sku: schedule.sku,
        modelName: schedule.modelName,
      }, ...units]
    : units;

  function submit() {
    const picked = unitChoices.find((u) => u.id === unitId);
    if (!picked) return setError("Pick the unit this service is for.");
    if (!title.trim()) return setError("Name the service, e.g. 6-monthly service.");
    if (!Number(every) || Number(every) < 1) return setError("Repeat at least every 1 " + unit.slice(0, -1) + ".");
    setError(null);
    start(async () => {
      try {
        const hoursNum = hours.trim() === "" ? null : Math.max(0, Number(hours));
        await saveSchedule(
          {
            instrumentId: picked.id,
            serialNo: picked.serialNo,
            sku: picked.sku,
            modelName: picked.modelName,
            type,
            title: title.trim(),
            every: everyNum,
            unit,
            lastDoneOn: lastDone || null,
            nextDueOn: due,
            estHours: Number.isFinite(hoursNum) ? hoursNum : null,
            autoCreate: auto,
            leadDays: leadNum,
            active,
            notes: notes.trim() || null,
          },
          schedule?.id,
        );
        toast.success(schedule ? "Schedule updated" : "Schedule added");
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
      title={schedule ? "Edit schedule" : "New maintenance schedule"}
      subtitle="A service that repeats for one unit. Its work order is raised when it falls due."
      error={error}
      pending={pending}
      submitLabel={schedule ? "Save changes" : "Add schedule"}
      onSubmit={submit}
    >
      <Field label="Unit" htmlFor="sch-unit" required>
        <SelectBox id="sch-unit" value={unitId} onChange={(e) => setUnitId(e.target.value)}>
          <option value="" disabled>{unitChoices.length ? "Pick a unit" : "No units found"}</option>
          {unitChoices.map((u) => (
            <option key={u.id} value={u.id}>{u.label} ({unitStatusText(u.status)})</option>
          ))}
        </SelectBox>
      </Field>
      <FieldRow>
        <Field label="Service" htmlFor="sch-title" required>
          <Input id="sch-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. 6-monthly service" maxLength={200} />
        </Field>
        <Field label="Type" htmlFor="sch-type" required>
          <SelectBox id="sch-type" value={type} onChange={(e) => setType(e.target.value)}>
            {SCHEDULE_TYPES.map((t) => <option key={t} value={t}>{typeLabel(t)}</option>)}
          </SelectBox>
        </Field>
      </FieldRow>
      <FieldRow>
        <Field label="Repeat every" htmlFor="sch-every" required>
          <div className="grid grid-cols-[96px_minmax(0,1fr)] gap-2">
            <Input id="sch-every" type="number" min={1} step={1} inputMode="numeric" value={every} onChange={(e) => setEvery(e.target.value)} />
            <SelectBox aria-label="Repeat unit" value={unit} onChange={(e) => setUnit(e.target.value as ScheduleUnit)}>
              {UNITS.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}
            </SelectBox>
          </div>
        </Field>
        <Field label="Estimated hours" htmlFor="sch-hours">
          <Input id="sch-hours" type="number" min={0} step="0.5" inputMode="decimal" value={hours} onChange={(e) => setHours(e.target.value)} placeholder="e.g. 2" />
        </Field>
      </FieldRow>
      <FieldRow>
        <Field label="Last done" htmlFor="sch-last" hint="Leave blank if it hasn't been done yet">
          <Input id="sch-last" type="date" value={lastDone} max={today} onChange={(e) => setLastDone(e.target.value)} />
        </Field>
        <Field
          label="Next due"
          htmlFor="sch-next"
          hint={nextDue && nextDue !== computedNext ? (
            <button type="button" className="brand-link" onClick={() => setNextDue("")}>
              Use {shortDate(computedNext)} ({intervalText(everyNum, unit)})
            </button>
          ) : `Worked out: ${intervalText(everyNum, unit)} from ${lastDone ? "last done" : "today"}`}
        >
          <Input id="sch-next" type="date" value={due} onChange={(e) => setNextDue(e.target.value)} />
        </Field>
      </FieldRow>
      <div className="mb-4 rounded-xl border border-zinc-200 bg-zinc-50 p-4">
        <BrandCheckbox checked={auto} onChange={setAuto} label="Raise the work order automatically" />
        {auto ? (
          <div className="mt-3 flex flex-wrap items-center gap-2 pl-7 text-sm text-zinc-700">
            <Input
              aria-label="Days before due"
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              value={lead}
              onChange={(e) => setLead(e.target.value)}
              className="w-20 bg-white"
            />
            days before it&apos;s due (on {shortDate(addDays(due, -leadNum))})
          </div>
        ) : (
          <p className="mt-2 pl-7 text-[13px] text-zinc-500">It will show on Upcoming services with a Create work order button.</p>
        )}
      </div>
      <Field label="Notes" htmlFor="sch-notes">
        <Textarea id="sch-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Checklist, parts to have ready, who does it" />
      </Field>
      <BrandCheckbox checked={active} onChange={setActive} label="Active (untick to pause this schedule)" />
    </FormDialog>
  );
}

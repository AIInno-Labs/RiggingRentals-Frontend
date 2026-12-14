/**
 * DEMO DATA for the workshop screens until the backend is built.
 *
 * The backend has no maintenance schedules, no In progress / Waiting parts
 * statuses, no create / edit for work orders and doesn't send hours, costs or
 * due dates yet. So the Maintenance, Repair bay and dashboard screens fill
 * those gaps from this store, which lives in the browser (localStorage) only:
 *   - sample work orders and schedules (seeded once, ids start with "demo-")
 *   - work orders created here (when the server can't save them yet)
 *   - changes to real work orders the server can't save yet (overrides)
 *
 * Turn it off with WORKSHOP_DEMO = false once the backend endpoints exist.
 */
import type { WorkOrder, WorkOrderInput } from "@/features/workshop/api/workshop-api";

export const WORKSHOP_DEMO = true;

export type ScheduleUnit = "days" | "weeks" | "months";

export type MaintenanceSchedule = {
  id: string;
  instrumentId: string;
  serialNo: string;
  sku: string;
  modelName: string;
  /** preventive, inspection, cleaning, turnaround, repair. */
  type: string;
  title: string;
  every: number;
  unit: ScheduleUnit;
  /** yyyy-MM-dd */
  lastDoneOn: string | null;
  /** yyyy-MM-dd */
  nextDueOn: string;
  estHours: number | null;
  /** Raise the work order by itself when the service falls due. */
  autoCreate: boolean;
  /** How many days before the due date the automatic work order is raised. */
  leadDays: number;
  active: boolean;
  notes: string | null;
  /** The work order currently raised for this service (cleared when it closes). */
  openWorkOrderId: string | null;
};

export type ScheduleInput = Omit<MaintenanceSchedule, "id" | "openWorkOrderId">;

/** What the demo needs to show a unit on a work order. */
export type UnitInfo = { serialNo: string; sku: string; modelName: string };

type DemoState = {
  v: 1;
  seq: number;
  created: WorkOrder[];
  overrides: Record<string, Partial<WorkOrder>>;
  schedules: MaintenanceSchedule[];
};

const KEY = "rr.workshop-demo.v1";
const ACTIVE = ["pending_confirmation", "open", "in_progress", "waiting_parts"];
let memory: DemoState | null = null;

export const isDemoId = (id: string) => id.startsWith("demo-");

/* ---------- dates ---------- */

const pad = (n: number) => String(n).padStart(2, "0");

export function ymd(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function today(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function parseDay(value: string): Date {
  return new Date(`${value.slice(0, 10)}T00:00:00`);
}

export function addDays(value: string | Date, days: number): string {
  const d = typeof value === "string" ? parseDay(value) : new Date(value);
  d.setDate(d.getDate() + days);
  return ymd(d);
}

/** Next due date after `from` for "every N days / weeks / months". */
export function addInterval(from: string, every: number, unit: ScheduleUnit): string {
  const n = Math.max(1, Math.floor(every));
  if (unit === "days") return addDays(from, n);
  if (unit === "weeks") return addDays(from, n * 7);
  const d = parseDay(from);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return ymd(d);
}

/** Whole days from today to `value` (negative = past). */
export function daysUntil(value: string): number {
  return Math.round((parseDay(value).getTime() - today().getTime()) / 86_400_000);
}

/** "every 6 months", "every week". */
export function intervalText(every: number, unit: ScheduleUnit): string {
  const single = unit.slice(0, -1);
  return every === 1 ? `every ${single}` : `every ${every} ${unit}`;
}

function isoDaysAgo(days: number, hour = 9): string {
  const d = today();
  d.setDate(d.getDate() - days);
  d.setHours(hour, 15, 0, 0);
  return d.toISOString();
}

/* ---------- store ---------- */

function read(): DemoState {
  if (memory) return memory;
  let saved: DemoState | null = null;
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(KEY);
      if (raw) saved = JSON.parse(raw) as DemoState;
    } catch {
      saved = null;
    }
  }
  memory = saved?.v === 1 ? saved : seed();
  write(memory);
  return memory;
}

function write(state: DemoState) {
  memory = state;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Storage full or blocked: keep the in-memory copy for this visit.
  }
}

/** Throw away every demo change and start from the sample data again. */
export function resetDemo() {
  write(seed());
}

/* ---------- sample data ---------- */

const UNITS: Record<string, UnitInfo> = {
  sb187: { serialNo: "RRP-0187", sku: "SB-10T", modelName: "Spreader beam 10t" },
  lh152: { serialNo: "RRP-0152", sku: "LH-3T", modelName: "Lever hoist 3t" },
  sb211: { serialNo: "RRP-0211", sku: "SB-10T", modelName: "Spreader beam 10t" },
  sl233: { serialNo: "RRP-0233", sku: "SL-5T", modelName: "Round sling 5t" },
  lc240: { serialNo: "RRP-0240", sku: "LC-25T", modelName: "Load cell 25t" },
  cb104: { serialNo: "RRP-0104", sku: "CB-2T", modelName: "Chain block 2t" },
  gc118: { serialNo: "RRP-0118", sku: "GC-2T", modelName: "Girder clamp 2t" },
  ah301: { serialNo: "RRP-0301", sku: "AH-1T", modelName: "Air hoist 1t" },
  bs162: { serialNo: "RRP-0162", sku: "BS-8.5T", modelName: "Bow shackle set 8.5t" },
  sk275: { serialNo: "RRP-0275", sku: "SK-LOAD", modelName: "Load skates" },
};

function unitId(info: UnitInfo) {
  return `demo-unit-${info.serialNo}`;
}

function seedWorkOrder(
  n: number,
  unit: UnitInfo,
  fields: Pick<WorkOrder, "type" | "status" | "title"> & Partial<WorkOrder> & { ageDays: number },
): WorkOrder {
  const { ageDays, ...rest } = fields;
  const closed = rest.status === "done" || rest.status === "cancelled";
  return {
    id: `demo-wo-${n}`,
    woNo: `WO-D${pad(n)}`,
    description: null,
    instrumentId: unitId(unit),
    serialNo: unit.serialNo,
    sku: unit.sku,
    modelName: unit.modelName,
    instrumentStatus: closed ? "available" : "maintenance",
    orderId: null,
    orderNo: null,
    assignmentId: null,
    createdAt: isoDaysAgo(ageDays),
    createdByName: "Sample data",
    startedAt: rest.status === "pending_confirmation" ? null : isoDaysAgo(Math.max(0, ageDays - 1), 11),
    completedAt: null,
    dueDate: null,
    estHours: null,
    partsCost: null,
    labourCost: null,
    scheduleId: null,
    ...rest,
  };
}

function seedSchedule(
  id: string,
  unit: UnitInfo,
  fields: Pick<MaintenanceSchedule, "type" | "title" | "every" | "unit" | "nextDueOn"> & Partial<MaintenanceSchedule>,
): MaintenanceSchedule {
  return {
    id: `demo-sch-${id}`,
    instrumentId: unitId(unit),
    ...unit,
    lastDoneOn: null,
    estHours: null,
    autoCreate: false,
    leadDays: 7,
    active: true,
    notes: null,
    openWorkOrderId: null,
    ...fields,
  };
}

function seed(): DemoState {
  const t = ymd(today());
  const created: WorkOrder[] = [
    seedWorkOrder(1, UNITS.sb187, {
      type: "preventive", status: "open", title: "6-monthly service", ageDays: 3,
      dueDate: addDays(t, 2), estHours: 2, partsCost: 0, labourCost: 180, scheduleId: "demo-sch-1",
      createdByName: "Auto · schedule",
    }),
    seedWorkOrder(2, UNITS.lh152, {
      type: "repair", status: "waiting_parts", title: "Replace hook latch", ageDays: 9,
      description: "Latch spring failed on return.", dueDate: addDays(t, -1), estHours: 2, partsCost: 46, labourCost: 180,
    }),
    seedWorkOrder(3, UNITS.sb211, {
      type: "inspection", status: "in_progress", title: "LOLER inspection", ageDays: 2,
      dueDate: addDays(t, 3), estHours: 1, partsCost: 0, labourCost: 90, scheduleId: "demo-sch-2",
    }),
    seedWorkOrder(4, UNITS.sl233, {
      type: "turnaround", status: "in_progress", title: "Clean & tag after return", ageDays: 1,
      dueDate: t, estHours: 0.5, partsCost: 0, labourCost: 45,
    }),
    seedWorkOrder(5, UNITS.lc240, {
      type: "inspection", status: "open", title: "Calibration check", ageDays: 12,
      dueDate: addDays(t, -4), estHours: 1.5, partsCost: 120, labourCost: 135, scheduleId: "demo-sch-5",
    }),
    seedWorkOrder(6, UNITS.cb104, {
      type: "repair", status: "pending_confirmation", title: "Load test after repair", ageDays: 0,
      description: "Needs proof load before cert renewal.", dueDate: addDays(t, 5), estHours: 3, labourCost: 270,
    }),
    seedWorkOrder(7, UNITS.sl233, {
      type: "repair", status: "done", title: "Re-sleeve sling eye", ageDays: 6,
      description: "Cut sleeve found at return inspection.", estHours: 1.5, partsCost: 22, labourCost: 135,
      completedAt: isoDaysAgo(Math.min(3, today().getDate() - 1), 15), instrumentStatus: "available",
    }),
  ];
  const schedules: MaintenanceSchedule[] = [
    seedSchedule("1", UNITS.sb187, {
      type: "preventive", title: "6-monthly service", every: 6, unit: "months",
      nextDueOn: addDays(t, 2), estHours: 2, autoCreate: true, leadDays: 7, openWorkOrderId: "demo-wo-1",
    }),
    seedSchedule("2", UNITS.sb211, {
      type: "inspection", title: "LOLER inspection", every: 6, unit: "months",
      nextDueOn: addDays(t, 3), estHours: 1, autoCreate: true, leadDays: 7, openWorkOrderId: "demo-wo-3",
    }),
    seedSchedule("3", UNITS.cb104, {
      type: "inspection", title: "Annual proof load test", every: 12, unit: "months",
      nextDueOn: addDays(t, 12), estHours: 3,
    }),
    seedSchedule("4", UNITS.lh152, {
      type: "preventive", title: "Lubricate and check", every: 3, unit: "months",
      nextDueOn: addDays(t, 5), estHours: 0.5, autoCreate: true, leadDays: 3,
    }),
    seedSchedule("5", UNITS.lc240, {
      type: "inspection", title: "Calibration check", every: 12, unit: "months",
      nextDueOn: addDays(t, -4), estHours: 1.5, openWorkOrderId: "demo-wo-5",
    }),
    seedSchedule("6", UNITS.ah301, {
      type: "cleaning", title: "Clean and inspect", every: 1, unit: "months",
      nextDueOn: addDays(t, 20), estHours: 1, autoCreate: true, leadDays: 2,
    }),
    seedSchedule("7", UNITS.gc118, {
      type: "preventive", title: "6-monthly service", every: 6, unit: "months",
      nextDueOn: addDays(t, -2), estHours: 1,
    }),
    seedSchedule("8", UNITS.bs162, {
      type: "inspection", title: "Monthly visual inspection", every: 1, unit: "months",
      nextDueOn: addDays(t, 4), estHours: 0.5, autoCreate: true, leadDays: 7,
    }),
    seedSchedule("9", UNITS.sk275, {
      type: "preventive", title: "Wheel bearing service", every: 12, unit: "weeks",
      nextDueOn: addDays(t, 40), estHours: 2,
    }),
  ];
  // Last done = one interval before the next due date.
  for (const s of schedules) s.lastDoneOn = backOneInterval(s.nextDueOn, s.every, s.unit);
  return { v: 1, seq: created.length, created, overrides: {}, schedules };
}

function backOneInterval(next: string, every: number, unit: ScheduleUnit): string {
  if (unit === "days") return addDays(next, -every);
  if (unit === "weeks") return addDays(next, -every * 7);
  const d = parseDay(next);
  d.setMonth(d.getMonth() - every);
  return ymd(d);
}

/* ---------- automatic work orders ---------- */

/** Raise a work order for every auto schedule that has come within its lead time. */
function autoRaise(state: DemoState): boolean {
  let changed = false;
  for (const s of state.schedules) {
    if (!s.active || !s.autoCreate || s.openWorkOrderId) continue;
    if (daysUntil(s.nextDueOn) > s.leadDays) continue;
    const wo = newWorkOrder(state, {
      type: s.type,
      title: s.title,
      description: s.notes,
      dueDate: s.nextDueOn,
      estHours: s.estHours,
      partsCost: null,
      labourCost: null,
    }, { instrumentId: s.instrumentId, serialNo: s.serialNo, sku: s.sku, modelName: s.modelName }, "Auto · schedule", s.id);
    s.openWorkOrderId = wo.id;
    changed = true;
  }
  return changed;
}

function load(): DemoState {
  const state = read();
  if (autoRaise(state)) write(state);
  return state;
}

/* ---------- work orders ---------- */

function newWorkOrder(
  state: DemoState,
  input: WorkOrderInput,
  unit: UnitInfo & { instrumentId: string },
  by: string,
  scheduleId: string | null = null,
): WorkOrder {
  state.seq += 1;
  const wo: WorkOrder = {
    id: `demo-wo-${state.seq}-${Date.now().toString(36)}`,
    woNo: `WO-D${pad(state.seq)}`,
    type: input.type,
    status: "open",
    title: input.title,
    description: input.description,
    instrumentId: unit.instrumentId,
    serialNo: unit.serialNo,
    sku: unit.sku,
    modelName: unit.modelName,
    instrumentStatus: "maintenance",
    orderId: null,
    orderNo: null,
    assignmentId: null,
    createdAt: new Date().toISOString(),
    createdByName: by,
    startedAt: null,
    completedAt: null,
    dueDate: input.dueDate,
    estHours: input.estHours,
    partsCost: input.partsCost,
    labourCost: input.labourCost,
    scheduleId,
  };
  state.created.unshift(wo);
  return wo;
}

/** The real list plus the demo work orders and the demo changes to real ones. */
export function mergeWithDemo(real: WorkOrder[]): WorkOrder[] {
  if (!WORKSHOP_DEMO) return real;
  const state = load();
  const patched = real.map((wo) => (state.overrides[wo.id] ? { ...wo, ...state.overrides[wo.id] } : wo));
  return [...patched, ...state.created];
}

/** A demo work order, or a real one with its demo changes applied. */
export function demoGet(id: string): WorkOrder | null {
  return load().created.find((wo) => wo.id === id) ?? null;
}

export function applyOverride(wo: WorkOrder): WorkOrder {
  if (!WORKSHOP_DEMO) return wo;
  const patch = load().overrides[wo.id];
  return patch ? { ...wo, ...patch } : wo;
}

export function demoCreate(
  input: WorkOrderInput & { instrumentId: string },
  unit: UnitInfo | undefined,
  scheduleId: string | null = null,
): WorkOrder {
  const state = load();
  const info = unit ?? { serialNo: "Unit", sku: "", modelName: "" };
  const wo = newWorkOrder(state, input, { ...info, instrumentId: input.instrumentId }, "You (demo)", scheduleId);
  write(state);
  return wo;
}

/** Edit fields of a demo work order, or keep the change for a real one. */
export function demoPatch(id: string, patch: Partial<WorkOrder>): WorkOrder {
  const state = load();
  const own = state.created.find((wo) => wo.id === id);
  if (own) Object.assign(own, patch);
  else state.overrides[id] = { ...state.overrides[id], ...patch };
  write(state);
  return (own ?? { id, ...state.overrides[id] }) as WorkOrder;
}

/** Move a work order to a new status (with the dates and unit status that go with it). */
export function demoSetStatus(id: string, status: string): WorkOrder {
  const now = new Date().toISOString();
  const patch: Partial<WorkOrder> = { status };
  if (status === "open" || status === "in_progress" || status === "waiting_parts") {
    patch.instrumentStatus = "maintenance";
    const current = demoGet(id) ?? load().overrides[id];
    if (!current?.startedAt) patch.startedAt = now;
  }
  if (status === "done" || status === "cancelled") {
    patch.completedAt = now;
    patch.instrumentStatus = "available";
  }
  const wo = demoPatch(id, patch);
  if (status === "done" || status === "cancelled") closeSchedule(id, status === "done");
  return wo;
}

/** A real work order closed on the server: drop its demo changes and roll its schedule on. */
export function afterServerClose(id: string, done: boolean) {
  if (!WORKSHOP_DEMO) return;
  const state = load();
  if (state.overrides[id]) {
    delete state.overrides[id];
    write(state);
  }
  closeSchedule(id, done);
}

/** Completed: the service is done today, so the next one is one interval later. */
function closeSchedule(workOrderId: string, done: boolean) {
  const state = load();
  const s = state.schedules.find((row) => row.openWorkOrderId === workOrderId);
  if (!s) return;
  s.openWorkOrderId = null;
  if (done) {
    const t = ymd(today());
    s.lastDoneOn = t;
    s.nextDueOn = addInterval(t, s.every, s.unit);
  }
  write(state);
}

/* ---------- schedules ---------- */

export function demoSchedules(): MaintenanceSchedule[] {
  return load().schedules.map((s) => ({ ...s }));
}

export function demoSaveSchedule(input: ScheduleInput, id?: string): MaintenanceSchedule {
  const state = load();
  const existing = id ? state.schedules.find((s) => s.id === id) : undefined;
  if (existing) {
    Object.assign(existing, input);
  } else {
    state.seq += 1;
    state.schedules.push({ ...input, id: `demo-sch-${state.seq}-${Date.now().toString(36)}`, openWorkOrderId: null });
  }
  write(state);
  // Saving can bring an auto schedule inside its lead time.
  load();
  return { ...(existing ?? state.schedules[state.schedules.length - 1]) };
}

export function demoDeleteSchedule(id: string) {
  const state = load();
  state.schedules = state.schedules.filter((s) => s.id !== id);
  write(state);
}

/** Link a work order (demo or real) to the schedule it was raised from. */
export function linkSchedule(scheduleId: string, workOrderId: string) {
  const state = load();
  const s = state.schedules.find((row) => row.id === scheduleId);
  if (!s) return;
  s.openWorkOrderId = workOrderId;
  const own = state.created.find((wo) => wo.id === workOrderId);
  if (own) own.scheduleId = scheduleId;
  write(state);
}

/** Is this work order still holding the unit (so its schedule shows "raised")? */
export function stillActive(wo: WorkOrder | undefined): boolean {
  return !!wo && ACTIVE.includes(wo.status);
}

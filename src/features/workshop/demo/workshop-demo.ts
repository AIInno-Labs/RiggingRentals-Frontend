/**
 * LOCAL FALLBACK STORE for the workshop screens, until the backend is built.
 *
 * The backend has no maintenance schedules, no In progress / Waiting parts
 * statuses, no create / edit for work orders and doesn't send hours, costs or
 * due dates yet. So the Maintenance, Repair bay and dashboard screens fill
 * those gaps from this store, which lives in the browser (localStorage) only:
 *   - work orders created here (when the server can't save them yet)
 *   - changes to real work orders the server can't save yet (overrides)
 *   - maintenance schedules (entirely local - there is no backend table yet)
 *
 * Starts empty - no sample/placeholder rows. Everything here is either a
 * real action a user took that the backend couldn't persist, or a schedule
 * someone actually set up. Turn it off with WORKSHOP_DEMO = false once the
 * backend endpoints exist.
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

// v2: the v1 key held seeded sample rows (fake units like RRP-0187); bumping
// the key makes anyone with that old state start fresh from an empty store.
const KEY = "rr.workshop-demo.v2";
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

/* ---------- empty starting state ---------- */

function seed(): DemoState {
  return { v: 1, seq: 0, created: [], overrides: {}, schedules: [] };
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

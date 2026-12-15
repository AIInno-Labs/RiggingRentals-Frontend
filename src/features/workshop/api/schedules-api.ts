/**
 * Maintenance schedules (planned backend: /maintenance-schedules).
 * Until it exists the schedules live in the demo store (this browser only).
 */
import { createWorkOrder, type WorkOrder } from "@/features/workshop/api/workshop-api";
import {
  demoDeleteSchedule,
  demoSaveSchedule,
  demoSchedules,
  linkSchedule,
  type MaintenanceSchedule,
  type ScheduleInput,
} from "@/features/workshop/demo/workshop-demo";

export type { MaintenanceSchedule, ScheduleInput, ScheduleUnit } from "@/features/workshop/demo/workshop-demo";

export async function listSchedules(): Promise<MaintenanceSchedule[]> {
  return demoSchedules();
}

export async function saveSchedule(input: ScheduleInput, id?: string): Promise<MaintenanceSchedule> {
  return demoSaveSchedule(input, id);
}

export async function deleteSchedule(id: string): Promise<void> {
  demoDeleteSchedule(id);
}

/** One click on "Upcoming services": raise the work order for this service. */
export async function raiseWorkOrder(schedule: MaintenanceSchedule): Promise<WorkOrder> {
  const wo = await createWorkOrder(
    {
      instrumentId: schedule.instrumentId,
      type: schedule.type,
      title: schedule.title,
      description: schedule.notes,
      dueDate: schedule.nextDueOn,
      estHours: schedule.estHours,
      partsCost: null,
      labourCost: null,
    },
    { serialNo: schedule.serialNo, sku: schedule.sku, modelName: schedule.modelName },
    schedule.id,
  );
  linkSchedule(schedule.id, wo.id);
  return wo;
}

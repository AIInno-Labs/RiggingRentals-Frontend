import { z } from "zod";
import { ORDER_STATUSES } from "@/features/domain/types";

export const orderItemInputSchema = z
  .object({
    id: z.string().guid().optional(),
    /** Blank on a kit line. */
    category: z.string().default(""),
    /** Empty string allowed on draft quotes (category-only). */
    catalog_id: z.union([z.literal(""), z.string().guid("Invalid equipment")]),
    /** A kit line: quantity = how many kits. */
    kit_id: z.string().guid("Invalid kit").optional(),
    quantity: z
      .number({ error: "Quantity must be a number" })
      .int("Quantity must be a whole number")
      .positive("Quantity must be at least 1"),
    line_notes: z.string().default(""),
    daily_rate: z.number().nonnegative().optional(),
    weekly_rate: z.number().nonnegative().optional(),
    monthly_rate: z.number().nonnegative().optional(),
    rate_override: z.boolean().default(false),
  })
  .refine((row) => !!row.kit_id || !!row.category.trim(), {
    message: "Select a category",
    path: ["category"],
  });

export const customOrderItemInputSchema = z.object({
  id: z.string().guid().optional(),
  name: z.string().min(1, "Name is required"),
  qty: z
    .number({ error: "Quantity must be a number" })
    .int("Quantity must be a whole number")
    .positive("Quantity must be at least 1"),
  unit_price: z.number().nonnegative("Price cannot be negative"),
  line_notes: z.string().default(""),
});

const orderInputBaseSchema = z.object({
  client_id: z.string().guid("Select a customer"),
  /** The person at the customer; null = their primary contact. */
  contact_id: z.string().guid().nullable().optional(),
  start_at: z.string().min(1, "Start date is required"),
  end_at: z.string().min(1, "End date is required"),
  damage_waiver: z.boolean().default(false),
  fuel_surcharge: z.number().nonnegative("Fuel surcharge cannot be negative").default(0),
  security_deposit: z
    .number()
    .nonnegative("Bond cannot be negative")
    .default(0),
  notes: z.string().default(""),
  jobsite_name: z.string().default(""),
  delivery_address: z.string().default(""),
  purchase_order: z.string().default(""),
  delivery_required: z.boolean().default(true),
  pickup_required: z.boolean().default(true),
  items: z.array(orderItemInputSchema).default([]),
  discount_amount: z.number().nonnegative("Discount cannot be negative").default(0),
  custom_items: z.array(customOrderItemInputSchema).default([]),
});

const hasAnyLine = (row: { items: unknown[]; custom_items: unknown[] }) =>
  row.items.length > 0 || row.custom_items.length > 0;
const hasAnyLineIssue = {
  message: "Add at least one equipment line or custom charge",
  path: ["items"] as PropertyKey[],
};

export const createOrderSchema = orderInputBaseSchema.refine(hasAnyLine, hasAnyLineIssue);

export const updateOrderStatusSchema = z.object({
  order_id: z.string().guid(),
  status: z.enum(ORDER_STATUSES),
});

export const updateOrderNotesSchema = z.object({
  order_id: z.string().guid(),
  quote_notes: z.string().default(""),
  notes: z.string().default(""),
});

export const updateDraftOrderSchema = orderInputBaseSchema
  .extend({ order_id: z.string().guid() })
  .refine(hasAnyLine, hasAnyLineIssue);

export const updateLineNotesSchema = z.object({
  order_item_id: z.string().guid(),
  /** The quote/order the line belongs to; lets the save read just that one. */
  order_id: z.string().guid().optional(),
  line_notes: z.string().default(""),
});

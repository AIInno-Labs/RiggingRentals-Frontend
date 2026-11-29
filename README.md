# Rigging Rental ERP

Equipment rental ERP — Next.js App Router, Tailwind, Shadcn UI. All data and sign-in come from the Rigg Rental Spring Boot API (`Rigg-Rental-Backend`).

## What leading RMS have vs this MVP

Researched against **Point of Rental**, **United Rentals Total Control**, and **Sunbelt Connected Solutions**.

### Now included (this iteration)

| Capability | Why leaders use it |
|------------|-------------------|
| Fleet utilization KPI dashboard | Daily ops visibility |
| Jobsite / delivery address / customer PO | Contract & ERP/PO workflow |
| Delivery & pickup logistics board | Multi-stop dispatch |
| Maintenance work orders (PM/repair/inspection/turnaround) | Reduce downtime |
| 14-day availability grid | Prevent overbooking |
| Client CRM rental history | Account management |
| Rich demo seed data | Realistic UX walkthrough |

### Still not in this MVP (enterprise backlog)

- Multi-branch / multi-location inventory transfer
- Customer self-serve portal & e-commerce booking
- Native payments (Stripe/ACH) & recurring long-term billing cycles automation
- Telematics / GPS / geofencing integrations
- E-sign contracts (DocuSign) & formal contract PDFs
- Parts inventory for shop repairs
- AI catalog copy / blur detection on inspections
- Accounting sync (QuickBooks/Sage)
- SMS/email alert automation
- Barcode/RFID hardware scanning beyond manual serial select

## Local setup

```bash
npm install
npm run dev
```

**Required:** the Rigg Rental backend running (default `http://localhost:8080/api/v1`), with
`RIGG_RENTAL_API_URL` and `NEXT_PUBLIC_RIGG_RENTAL_API_URL` set in `.env.local` (see `.env.local.example`).

Sign in on `/login`:
- the platform Super Admin lands on `/super-admin`;
- an organization user (created by the Super Admin) lands on the rental desk.

Parts of the rental desk whose backend endpoints don't exist yet show empty lists, and their
save buttons show a "not possible right now" message. Search the code for `TODO(backend)` to
see each missing endpoint (`src/features/ops/api/` holds the data functions to wire).

## Demo seed (already loaded)

- 8 clients, 10 catalog models, 24 assets
- 10 orders across draft → invoiced
- Delivery/pickup tasks, maintenance WOs, sample invoices

## Routes

| Path | Purpose |
|------|---------|
| `/admin` | Utilization dashboard |
| `/admin/pipeline` | Kanban |
| `/admin/availability` | 14-day grid |
| `/admin/logistics` | Delivery/pickup board |
| `/admin/maintenance` | Work orders |
| `/admin/clients/[id]` | CRM history |
| `/workshop` | Mobile QC |
| `/billing` | Invoice approval |

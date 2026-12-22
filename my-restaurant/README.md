# My Restaurant — starter website

This is a deployable Next.js starter for a QR-based restaurant ordering workflow.

## Important production warning
This package is a starter, not a fully audited production POS. Before opening it to the public:
- Add Supabase Auth login and enforce role checks for every staff/admin API.
- Replace public table-number URLs with random table tokens and validate tokens server-side.
- Add rate limiting, abuse protection, order cancellation rules and audit logs.
- Add customer order tracking, waiter order entry, GST invoices, printer support and payment gateway integration.
- Review and tighten RLS policies. The service-role key must remain server-only.
- Configure backups, monitoring, privacy notice and terms.

## Requirements
Node.js 20+ and a Supabase project.

## Setup
1. Create a Supabase project.
2. In Supabase SQL Editor, run the entire `supabase/schema.sql`.
3. Copy `.env.example` to `.env.local`.
4. Fill in Supabase Project URL, anon key and service role key. Never expose the service role key in browser code.
5. Run `npm install`, then `npm run dev`.
6. Open http://localhost:3000.

## Main routes
- `/` home
- `/menu?table=1` customer menu
- `/staff` kitchen/waiter order queue
- `/admin` generate a table link and QR image

## Deployment
Push to a private GitHub repository, import into Vercel, set the same environment variables in Vercel Project Settings, then deploy. Connect your own domain in Vercel.

## Initial tables
Use the Admin panel/API to create tables. For initial setup, create table numbers 1 through 10. The API route is `/api/tables` (POST JSON: `{"table_number":1,"label":"Table 01"}`).

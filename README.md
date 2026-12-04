# Sunrise School System — Public Website

Public informative website for Sunrise School System, I-14, Islamabad.
Part of the Sunrise School ERP (SSS admin hub + teachers site share one
Supabase backend: project `sunrise-school-system`).

## What it does
- Home / About / Classes (Nursery–Class 10, live from Supabase) / Fees / Notices (live) / Contact
- **Enroll Your Child Now** — form inserts a `Pending` row into the `admissions`
  table (parent WhatsApp + email required; application number shown on success)
- **Result / Certificate lookup** — parent verifies by roll number + name + class
  (via the `verify_student` RPC — the students table is never readable by anon),
  then creates a `certificate_requests` row; status can be checked by roll number
  (via `check_request_status` RPC). No marks or student data are ever exposed.

## Fees shown (partial by design)
Admission Rs 2,000 one-time; monthly Nursery–KG Rs 3,000, Class 1–5 Rs 3,500,
Class 6–8 Rs 4,000, Class 9–10 Rs 5,000. Books / transport / lunch charges are
deliberately NOT listed — parents are asked to contact the school office.

## Tech
Static site, no build step: `index.html` + `styles.css` + `app.js`.
Vanilla JS talks directly to Supabase PostgREST with the **public anon key**
(RLS: anon reads school_settings/classes/notices, inserts admissions +
certificate_requests, calls the two verify RPCs).

## Deploy
GitHub → Vercel (git-linked). Push to `main` auto-deploys the Vercel project
`sunrise-school-public`.

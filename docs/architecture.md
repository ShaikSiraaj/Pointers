# Pointers Architecture

```mermaid
flowchart LR
  Customer[Customer / Store Staff] -->|Web form, voice, CSV| UI[React + TanStack Start]
  UI --> Auth[Supabase Auth + Role Middleware]
  UI --> Public[Public Feedback API]
  Auth --> Server[Server Functions]
  Public --> Server
  Server --> DB[(Supabase PostgreSQL)]
  Server --> AI[Classification / LLM]
  Server --> Tickets[Action Ticket Board]
  Server --> Detector[14-Day Spike Detector]
  Detector --> Alerts[In-app Alerts / Email-ready Notifications]
  Tickets --> Audit[(Audit Log)]
  Server --> Tracking[Reference Tracking]
```

## Data flow

1. Feedback arrives through the public form, authenticated form or CSV/Excel import.
2. The server validates input, applies rate limits and stores the feedback.
3. Classification extracts language, category, severity, sentiment and extracted issues.
4. Eligible issues become action tickets with owners and deadlines.
5. The spike detector compares today's category/store count with the average of the previous 14 calendar days.
6. Alerts are written to notifications and the audit log for critical actions.

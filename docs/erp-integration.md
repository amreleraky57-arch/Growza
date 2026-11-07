# ERP integration boundary

The landing page stores inquiries as **leads**. An administrator explicitly converts a qualified lead to a **client**. Keeping these entities separate avoids creating a customer record for every submitted form.

No ERP vendor has been selected. No records leave this application automatically.

## Contract

- Stable UUIDs identify leads, clients and events. Keep these IDs in the future ERP as source identifiers.
- API version is `/api/v1`. Payloads and errors are JSON.
- Client email is normalized for matching. Conversion reuses an existing client with the same email; it does not overwrite that client's information.
- Mutations persist ERP events in a transactional outbox alongside the corresponding entity change.
- `schema_version: 1` identifies the event payload schema.
- All administrative reads and writes, including outbox access, require a Bearer administration key.

## Future connector sequence

1. Read pending events from `GET /api/v1/integrations/erp/events` using server-side credentials.
2. Validate `schema_version` and map the client fields into the chosen ERP's customer schema. Define lead handling separately; it may map to the ERP's CRM rather than its customer table.
3. Upsert using this application's stable entity ID. Treat event IDs as idempotency keys because an event may be delivered again after a timeout.
4. Acknowledge the event only after the ERP confirms its durable save: `POST /api/v1/integrations/erp/events/{id}/ack`.
5. Store the ERP customer ID through the supported client `external_id` field. Preserve both systems' IDs; do not replace internal UUIDs.

This is a pull-based integration boundary. There is no webhook sender, scheduler, automatic retry worker, provider login, invoice synchronization or payment synchronization in the current version. Future connectors need scoped credentials, retry/dead-letter policy, monitoring and retention rules before enabling automatic exchange.

## Privacy and operation

Outbox payloads can contain contact information and must remain private. Restrict connector access to server-side use. Public lead creation returns an acknowledgement only; it does not expose the submitted email, message or administrative record.

The included SQLite store suits this local single-instance review. A production deployment needs a deliberate persistent storage/backup plan and deployment-specific access controls. Stateless static hosting alone cannot run this API or preserve the database.

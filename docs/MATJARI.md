# GROWZA → Matjari company inbox

The public form can save directly in the GROWZA organization in Matjari. The website acknowledges success only after Matjari confirms a committed lead. The lead appears in the organization's Leads page and the owner receives an in-app notification.

## Server configuration

Matjari must first run on a publicly reachable HTTPS origin with its permanent PostgreSQL database and authentication configured. A URL on localhost cannot receive requests from Vercel. Do not deploy Matjari using its local SQLite database or a temporary filesystem.

Create a website integration while signed in as the owner of the GROWZA organization in Matjari. Its private integration key fixes the destination organization; the public form cannot choose another tenant.

Set these variables on the **GROWZA Vercel project** for Production:

```dotenv
GROWZA_LEAD_STORAGE=matjari
GROWZA_ALLOWED_HOSTS=www.growza.digital,growza.digital,growza-sigma.vercel.app
MATJARI_ENABLED=true
MATJARI_URL=
MATJARI_INTEGRATION_KEY=
```

`MATJARI_URL` is the real HTTPS origin of the hosted Matjari service, without a path. `MATJARI_INTEGRATION_KEY` is the GROWZA integration key shown once when the owner creates the integration. Store it as a secret server variable. Never use a `NEXT_PUBLIC_` prefix or put it in browser code, Git, or chat.

This intake mode does not require a separate GROWZA database. Matjari still requires its own permanent database. The website's legacy administration and Paylink routes are separate and still require their existing PostgreSQL configuration; this mode does not enable payment processing.

After configuring the production environment, redeploy GROWZA and verify:

1. `GET /api/v1/health` returns `status: ok` and `storage: matjari` after checking the ERP connection.
2. Submit one clearly marked test request from the actual form; verify the success receipt and its corresponding row in GROWZA → Leads.
3. Retry the same request identifier; it must return the original lead without creating a duplicate.
4. Verify a different company's account cannot view the lead.

If the ERP cannot confirm the save, the form keeps the customer's inputs for retry. The stable request identifier is also used by Matjari, so a committed request whose response was lost can be retried safely.

## Local verification

The website test suite covers cloud rewrite handling, validation, consent, host/origin checks, outages, invalid receipts, public catalog reads and duplicate receipts. The cross-project test at `work/qa/growza-erp-flow.test.mjs` starts isolated website and ERP HTTP servers, saves a synthetic request, deliberately loses its receipt after commit, retries it, checks the owner's inbox and another tenant's access, and confirms persistence after restarting the ERP. These tests do not certify a live production deployment.

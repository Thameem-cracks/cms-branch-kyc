# CMS Branch KYC

[Deploy to Render](https://render.com/deploy?repo=https://github.com/Thameem-cracks/cms-branch-kyc)

The deployment form prompts for your private MongoDB and Cloudinary settings and generates a private dashboard access key. No admin email/password is required. Review that the service plan is Free before deploying.

A React + Tailwind CSS application with a Node.js / Express API, MongoDB records and authenticated Cloudinary image storage. Built for CMS Info Systems Ltd, Ambattur Branch, to prepare employee and vehicle KYC packs for State Bank of India (SCAB).

## Run the demo

Requires Node.js 22.12+ (Node 24 recommended).

On Windows, double-click **START-APP.cmd**, or open a terminal in this folder:

```powershell
npm ci
npm run dev
```

Open http://127.0.0.1:5173 to go straight to the dashboard. Demo mode needs no cloud accounts. It includes fictional records, saves changes in `data/demo.json` and keeps uploads in `data/uploads`. No identity scans or signatures are fabricated. Demo reports carry a visible sample label. The demo API binds only to the local computer.

The Windows launcher verifies installed dependencies and repairs a missing or incomplete installation using `npm ci`. It retries even if a failed installation has already created a `node_modules` directory. Keep `package.json` and `package-lock.json` together; direct dependency versions are pinned for repeatable installs. If you downloaded an earlier copy that failed with `Invalid Version:`, extract the corrected ZIP into a new folder and run its launcher. Keep any existing `.env` and `data` from your working copy if you have entered records.

## Connect MongoDB and Cloudinary

1. Copy `.env.example` to `.env`.
2. Set `DEMO_MODE=false`.
3. Set `MONGODB_URI` to your MongoDB Atlas or local MongoDB connection string.
4. Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` from your own Cloudinary account.
5. Generate a strong signing secret with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` and set it as `JWT_SECRET`.
6. Set `ACCESS_MODE=private-link` and a privately generated `DASHBOARD_ACCESS_KEY` of at least 32 characters. `ADMIN_NAME` is an optional display name. No admin email or password is needed.
7. Run `npm run dev` and open `http://127.0.0.1:5173/#access=YOUR_PRIVATE_KEY`, replacing the placeholder with the key from your private environment. Keep the original full link in a private bookmark. Later visits on the same browser open the dashboard directly for 30 days. A key change revokes old private links and sessions.

Live mode starts with an empty MongoDB database. Demo records and local uploads are not migrated automatically. No public signup is exposed. Never place secrets in frontend variables beginning with `VITE_`.

## What is included

| Master | Details and document checklist |
| --- | --- |
| Custodian | Permanent / temporary; employee ID, name, mobile, Aadhaar, PAN, address; photo, company ID, Aadhaar, PAN, PVC and signature |
| Armed guard | Employee details and gun licence number; photo, company ID, Aadhaar, PAN, PVC, gun licence and signature |
| Driver | Employee details and driving licence number; photo, company ID, Aadhaar, PAN, PVC, driving licence and signature |
| Vehicle | Registration, make/model, owner and chassis; RC book, fitness, pollution and insurance |

- Create, edit, search, filter, activate, deactivate and permanently delete masters.
- Upload JPG, PNG and WebP images, up to 10 MB per file and 10 files per document type. Upload front, back and additional pages separately in the desired order. Convert PDF scans to page images before uploading.
- Uploads remain available only after administrator login. Cloudinary assets use authenticated delivery, with short-lived download URLs fetched by the backend. Public file URLs and API secrets are not returned to the browser.
- Readiness requires the role's documents and current validity dates for PVC, gun / driving licences, fitness, pollution and insurance. Renewals due within 30 days appear on the dashboard.
- The dashboard reflects actual master and document counts. Inactive records do not count as submission-ready active records.
- Reports combine selected employee and vehicle masters, with an index, particulars, document checklist, ordered image pages, employee acknowledgement and manager attestation fields. Inactive records require explicit inclusion.
- Custodian and armed guard seelists remain separate, with employee photo, ID, name, Aadhaar, signature and branch manager attestation. Custodians can also be filtered by permanent / temporary category.
- Reports mask Aadhaar in textual summaries by default; choose **Show full Aadhaar numbers** when the receiving bank requires them. Uploaded scans print exactly as supplied and are not automatically redacted.
- Branch settings control company, branch, bank, manager identity and stored manager signature. Applying a stored manager signature requires an explicit choice for each report. Employee signatures are labelled as signatures on record; missing signatures leave space for physical acknowledgement.
- Recent activity records master changes, uploads, deletions and branch settings changes.

## Prepare an SBI KYC report

1. Create records in the appropriate masters and upload their supporting images.
2. Enter certificate expiry dates and review incomplete or expired documents.
3. Fill **Branch settings**, including manager name and optionally a genuine signature image.
4. Open **KYC submissions**, select the required employees and vehicles, and enter an optional submission reference.
5. Choose Aadhaar visibility and whether to apply the manager's stored signature.
6. Select **Preview KYC pack**, review every page, then **Print / Save PDF**.
7. In the browser print dialog, choose A4 portrait, scale 100%, margins None, and disable browser headers / footers. Save as PDF or print. Complete physical signatures and the branch seal where needed.

Use **Employee seelists** for the separate custodian and armed guard photo registers. Previewing or printing does not send anything to SBI and does not record a completed bank submission.

## Build, test and serve

For free hosted deployment, follow [DEPLOY_RENDER.md](DEPLOY_RENDER.md). The included `render.yaml` creates one Free web service with private-link dashboard access and no email/password form.

```powershell
npm test
npm run build
npm start
```

After building, `npm start` serves the frontend and API together on http://127.0.0.1:4000. The development frontend uses port 5173 and proxies `/api` to port 4000.

For an HTTPS deployment, set `NODE_ENV=production`, `DEMO_MODE=false`, `HOST=0.0.0.0` and `APP_ORIGIN=https://your-domain`. Use a Node hosting service or a reverse proxy that terminates HTTPS and routes the frontend and API on the same origin. The production session cookie requires HTTPS. MongoDB Atlas must permit the backend host, and the host must permit Cloudinary API access. Configure your provider's environment variables rather than committing `.env`.

This version runs as **one backend process**; writes are serialized to prevent document updates from overwriting each other. Do not run multiple API replicas without replacing this with database-level concurrency control. Back up the MongoDB database and Cloudinary assets using your organization's standard procedures. Private-link sessions expire after 30 days and are revoked when their access key changes; legacy password sessions expire after eight hours. Access-attempt rate limits are held in process memory and reset on restart.

## Verification

`npm test` exercises authentication, origin checks, CRUD, duplicate IDs, validation, file signature checks, uploads and authenticated retrieval, document expiry changes, status changes, disk persistence, concurrent uploads, signature settings and logout. It runs the Express request pipeline in process with temporary test directories, without requiring network access. Cloudinary request signing and authenticated delivery parameters are checked using a mocked transport; the tests do not contact real MongoDB or Cloudinary services.

Real MongoDB and Cloudinary integrations require your credentials for an end-to-end connection test. No real service credentials are included.

## Source map

```text
src/                 React screens, report preview and Tailwind styles
shared/domain.js     Role document lists and readiness rules
server/app.js        Authenticated API, uploads and file proxy
server/cloudinary.js Signed Cloudinary REST client
server/store.js      MongoDB models and persistent demo adapter
server/validation.js Input validation
server/tests/        HTTP integration and domain tests
.env.example         Configuration template
```

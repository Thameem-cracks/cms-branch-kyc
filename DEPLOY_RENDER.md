# Free hosting: Render + MongoDB Atlas + Cloudinary

The React frontend and Node.js API run together as one Render web service. MongoDB Atlas stores records and Cloudinary stores authenticated document images. You do not need a separate frontend host or a paid domain.

Render's Free instance is intended for a pilot / test deployment. It sleeps after 15 minutes without traffic and usually needs about a minute to wake up. Local files disappear on restart, redeploy or sleep, so this deployment must use `DEMO_MODE=false`. Your local demo data is not copied automatically. Free hosting is subject to provider usage limits; it is not an uptime commitment for daily branch operations.

Official references: [Render Free](https://render.com/docs/free), [Atlas Free limits](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/), [Cloudinary pricing](https://cloudinary.com/pricing).

## 1. Prepare the GitHub repository

Create an empty **private** repository, for example `cms-branch-kyc`.

Put the **contents** of the local `cms-kyc` folder at the repository root. `package.json`, `render.yaml`, and `.node-version` should be at the root, alongside `src` and `server`.

Do not upload `.env`, `data`, `node_modules`, `.offline-cache`, or employee scans. `.gitignore` already excludes them. `dist` is rebuilt on Render and does not need to be uploaded. `.env.example` is a configuration template and can be included.

## 2. Prepare MongoDB Atlas

1. Create a Free cluster in your Atlas account, or use your existing Free cluster.
2. Create a database user with read/write access to the `cms_kyc` database. This is a database account, separate from your Atlas website login.
3. Copy the Node.js driver connection string. Use `cms_kyc` as the database name. The URI has this shape:

```text
mongodb+srv://<database-user>:<URL-encoded-password>@<cluster-host>/cms_kyc?retryWrites=true&w=majority
```

4. Keep the connection string private. Enter it only in Render's environment settings.
5. After creating the Render service, open its **Connect > Outbound** tab. Add those exact outbound CIDR ranges to the Atlas project's **Network Access** list. If the first deployment attempts to start before this is done, retry it after the network entries become active.

For the exact Render UI location, see [Outbound IP addresses](https://render.com/docs/outbound-ip-addresses). Add your own computer's IP separately only if you also need local access to this Atlas database.

## 3. Prepare Cloudinary

From your Cloudinary console, obtain the cloud name, API key, and API secret. Enter them in Render's private environment settings. Do not put them in GitHub, frontend code, screenshots, or chat.

The backend uploads originals as authenticated raw assets and retrieves them using server-signed, short-lived download requests. The browser receives file bytes through the signed-in API rather than a public Cloudinary asset URL.

## 4. Create the Render Free web service

Preferred method:

1. In [Render Dashboard](https://dashboard.render.com), select **New > Blueprint**.
2. Connect the private GitHub repository and allow Render access to that repository.
3. Confirm the Blueprint uses `render.yaml` and the service plan is **Free**.
4. Enter the prompted values below privately in Render.
5. Create the service, allowlist its outbound IP ranges in Atlas, and let the deployment finish. If necessary, use **Manual Deploy > Deploy latest commit** after updating Atlas Network Access.

| Variable | Value |
| --- | --- |
| `MONGODB_URI` | Your Atlas connection string, with database name and encoded password |
| `CLOUDINARY_CLOUD_NAME` | Your Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | Your Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Your Cloudinary API secret |
| `ADMIN_NAME` | Your branch manager name |
| `ADMIN_EMAIL` | The email you want to use to sign in |
| `ADMIN_PASSWORD` | A unique password, at least 12 characters and at most 72 UTF-8 bytes |

The Blueprint sets `NODE_ENV=production`, `DEMO_MODE=false`, `HOST=0.0.0.0` and `BOOTSTRAP_ADMIN=true`. It generates `JWT_SECRET` once and keeps it across restarts. Node 24 is selected using `.node-version`.

Leave `APP_ORIGIN` unset for the default `onrender.com` address. The app reads Render's `RENDER_EXTERNAL_URL` automatically. If you later add a custom domain, set `APP_ORIGIN` to its full HTTPS origin, for example `https://kyc.example.com`, without a path.

### Alternative: New > Web Service

If you use the manual Web Service form rather than a Blueprint:

| Render setting | Value |
| --- | --- |
| Runtime | Node |
| Root directory | Leave blank when `package.json` is at the repository root |
| Build command | `npm ci --include=dev && npm test && npm run build` |
| Start command | `npm start` |
| Health check path | `/api/health` |
| Instance type | Free |

Add all environment variables from the Blueprint yourself. Generate a unique signing key for `JWT_SECRET`, for example by running this locally and entering the result privately in Render:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Do not use `npm run dev` as the hosted start command.

## 5. First login

Open the HTTPS address Render provides. On the first successful boot, the server creates the first administrator from the private `ADMIN_*` environment values. Existing administrator accounts are never reset or replaced during redeployments or sleep / wake cycles. There is no public account-creation endpoint.

1. Sign in with the email and password you entered in Render.
2. In Render environment settings, set `BOOTSTRAP_ADMIN=false` and remove `ADMIN_PASSWORD`, then save / restart. The account remains in MongoDB.
3. Complete **Branch settings** in the app.
4. Verify creating and editing a test record, uploading and viewing a test image, and printing a report. Delete that test record before adding actual branch records.
5. Restart the service once and confirm that the saved record / image metadata persists. Records live in Atlas; images live in Cloudinary.

The local demo workspace remains separate. This release does not automatically migrate local demo records or local uploaded files.

## Troubleshooting

### Login says "Email or password is incorrect"

Login checks the administrator saved in MongoDB. `ADMIN_EMAIL` and `ADMIN_PASSWORD` normally create the first account only; changing these environment variables does not overwrite an existing account.

If you own the Render service and need to apply new login credentials:

1. Make sure the latest source containing `server/recover-admin.js` is deployed.
2. In **Render > cms-branch-kyc > Environment**, enter your intended `ADMIN_NAME`, `ADMIN_EMAIL` and `ADMIN_PASSWORD`. Enter the values without wrapping them in quote characters in the dashboard. Keep the password private and use at least 12 characters (at most 72 UTF-8 bytes).
3. Add `ADMIN_RECOVERY_ID` with a fresh identifier, for example `login-recovery-20261203-01`. This is an opt-in recovery request. Do not reuse an identifier that has already been applied.
4. Use **Save, rebuild, and deploy**. If environment changes were saved with **Save only**, use **Manual Deploy > Deploy latest commit** so the new code and environment are both active.
5. Wait for the deploy to be Live. The application logs should say **Administrator recovery applied**. Sign in with the exact credentials from step 2.
6. After successful login, remove `ADMIN_RECOVERY_ID` and `ADMIN_PASSWORD`, set `BOOTSTRAP_ADMIN=false`, and save/deploy again. Your login remains in MongoDB.

Recovery creates an administrator if none exists. If the database has exactly one administrator, recovery updates that account's login to the configured email/password. If there are multiple accounts, `ADMIN_EMAIL` must match an existing one, and only that account is updated. Employee records, vehicle records and document images are not touched. Every applied recovery ID is recorded so leaving it set does not keep resetting the password on restarts, and old IDs cannot be replayed. Existing signed-in sessions expire normally; rotating `JWT_SECRET` separately signs all sessions out if required.

There is no public password-reset endpoint. Credentials belong only in private hosting settings, never in GitHub, chat or report screenshots.

| Symptom | Check |
| --- | --- |
| MongoDB connection / server-selection error | Atlas connection string, database user's password, and Render outbound ranges in Atlas Network Access |
| First administrator setup error | Set all `ADMIN_*` values; password must meet the stated length requirements |
| Login says request origin is not allowed | Remove a localhost `APP_ORIGIN` from Render; use the service's HTTPS origin or let `RENDER_EXTERNAL_URL` supply it |
| Service cannot be reached / port detection fails | `HOST=0.0.0.0`, `DEMO_MODE=false`, `npm start`; the app uses Render's supplied `PORT` |
| Frontend build tool is missing | Build with `npm ci --include=dev` before `npm run build` |
| Upload or document delivery fails | Cloudinary credentials, account limits and authenticated asset access; inspect the Render logs without copying secrets |
| Page opens slowly after inactivity | This is expected for Render Free while the service wakes up |

No deployment has been completed merely by adding these files. A successful live deployment still needs a GitHub repository, a Render service, Atlas network access and your private service credentials.

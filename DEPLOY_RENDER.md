# Deploy a password-free private dashboard on Render

The dashboard opens directly from a private access link. There is no email/password form. After the first visit, the browser remembers the private workspace for 30 days. Employee records and file endpoints remain protected from visitors to the ordinary public URL.

React and the Node.js API run together as one Render Free web service. MongoDB Atlas stores master records, and Cloudinary stores authenticated document images. Render Free sleeps when idle and has an ephemeral filesystem, so use `DEMO_MODE=false` for the hosted app. The local demo opens automatically and remains separate from your hosted records.

## Update the existing cms-branch-kyc service

1. Open **Render > cms-branch-kyc > Environment > Environment Variables**.
2. Set the following two variables privately:

| Variable | Value |
| --- | --- |
| `ACCESS_MODE` | `private-link` |
| `DASHBOARD_ACCESS_KEY` | A long random secret of 32–256 ASCII characters, without spaces or quote characters |

You can generate a suitable key locally:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

3. Keep `DEMO_MODE=false`, your MongoDB / Cloudinary settings, and `JWT_SECRET` as configured. Admin email/password, bootstrap and recovery settings are not used in private-link mode.
4. Choose **Save only**, then **Manual Deploy > Deploy latest commit**. Wait for the service to become Live.
5. Open your private link, replacing `YOUR_PRIVATE_KEY` with your actual `DASHBOARD_ACCESS_KEY` value:

```text
https://cms-branch-kyc.onrender.com/#access=YOUR_PRIVATE_KEY
```

The dashboard opens without asking for an email or password. Keep that full private link in a private bookmark or password manager. The app immediately removes the fragment from the visible address bar; if you bookmark the address after opening, it will contain only the public URL. Save the original complete link manually instead.

On the same browser, the ordinary site address opens the dashboard while its private session remains valid. A new browser, an expired session, or **Close workspace** requires opening your private bookmark again. Changing the access key and redeploying revokes both earlier private links and existing private sessions.

Never send your actual private link or key in chat, GitHub, reports, screenshots or messages to other people. Anyone holding that private link can access the workspace. The key is never bundled into frontend code or printed in application logs. It is exchanged through a same-origin POST request for a Secure, HttpOnly, SameSite cookie. Protected images use that cookie too.

## Deploy a new service

1. Put the application's source at the root of your GitHub repository. Never upload `.env`, `data`, `node_modules`, `.offline-cache`, or employee scans. `.gitignore` already excludes them.
2. Create or use a MongoDB Atlas Free cluster and a database user with read/write access to `cms_kyc`. Use the Node.js driver connection string with the database name and a URL-encoded password.
3. Obtain the Cloudinary cloud name, API key and API secret from your Cloudinary console.
4. Open the [Deploy to Render link](https://render.com/deploy?repo=https://github.com/Thameem-cracks/cms-branch-kyc). Confirm the service plan is **Free**.
5. Enter the prompted MongoDB / Cloudinary values privately and provide `ADMIN_NAME` as the branch manager's display name. No admin email or password is required.
6. The Blueprint generates both `JWT_SECRET` and `DASHBOARD_ACCESS_KEY`. After the service is created, reveal and copy `DASHBOARD_ACCESS_KEY` privately from the service's Environment settings. Use it to make the private bookmark described above.
7. In the service's **Connect > Outbound** tab, copy the outbound CIDR ranges and add them to Atlas **Network Access**. Retry the deployment if its first connection attempt happened before allowlisting was ready.

For a manual **New > Web Service** deployment:

| Setting | Value |
| --- | --- |
| Runtime | Node |
| Root directory | Leave blank when `package.json` is at the repository root |
| Build command | `npm ci --include=dev && npm test && npm run build` |
| Start command | `npm start` |
| Health check path | `/api/health` |
| Instance type | Free |
| `NODE_ENV` | `production` |
| `DEMO_MODE` | `false` |
| `HOST` | `0.0.0.0` |
| `ACCESS_MODE` | `private-link` |
| `DASHBOARD_ACCESS_KEY` | Your privately generated random key |
| `JWT_SECRET` | A separate, privately generated random signing key, at least 32 characters |
| `MONGODB_URI` | Your Atlas connection string |
| `CLOUDINARY_CLOUD_NAME` | Your Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | Your Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Your Cloudinary API secret |
| `ADMIN_NAME` | Optional branch owner display name |

Node 24 is selected by `.node-version`. Leave `APP_ORIGIN` unset to use Render's `RENDER_EXTERNAL_URL`. If you add a custom domain, set `APP_ORIGIN` to that full HTTPS origin without a path.

## Verification

Open the private link, create a test record, upload/view a test image, and prepare a report. Confirm that a private/incognito browser opened at the public URL cannot read your records. Restart the service once and confirm the saved record persists. Then remove the disposable test record before entering real branch records.

Free tiers have usage limits and Render Free is intended for a pilot/testing deployment. It can sleep after inactivity; it does not provide an uptime commitment for daily branch operations. See [Render Free](https://render.com/docs/free), [Atlas Free limits](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/), and [Cloudinary pricing](https://cloudinary.com/pricing).

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Private dashboard page appears instead of records | Open the original complete private bookmark, including `#access=...` |
| Link is invalid or replaced | Use the current `DASHBOARD_ACCESS_KEY`; earlier keys stop working after rotation |
| Service reports a missing dashboard access key | Add `DASHBOARD_ACCESS_KEY` in Environment and deploy again |
| Old email/password form still appears | Deploy the latest source commit, then refresh the page |
| MongoDB connection error | Atlas database credentials and Render's outbound IP ranges in Atlas Network Access |
| Request origin is not allowed | Remove a localhost `APP_ORIGIN` from Render or set the correct HTTPS site origin |
| Uploaded document cannot be viewed | Cloudinary credentials, authenticated asset access and account quota |
| Page wakes slowly after inactivity | Expected behavior for Render Free |

Private-link mode does not modify or delete existing administrators, employee records, vehicles, signatures or document images. The administrator bootstrap/recovery functions are skipped entirely in this mode. No deployment secrets are committed to GitHub.

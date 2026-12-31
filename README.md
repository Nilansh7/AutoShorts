# AutoShorts

Google Drive → Groq metadata → Google Sheets → YouTube Shorts, run by GitHub Actions.
Based on the original project by [Nilansh Singh](https://github.com/Nilansh7).

## Safety defaults
- Uploads are **private** unless you choose otherwise.
- The daily schedule is **off** until the variable `ENABLE_SCHEDULE` is `true`.
- One video per run. A Drive file is never uploaded twice to the same channel tab.
- Only videos up to 3 minutes that are vertical or square are uploaded.

## Setup

### 1. Google Cloud
1. Enable YouTube Data API v3, Google Drive API, Google Sheets API.
2. OAuth consent screen (Google Auth Platform): user type External, then **Publish app** (In production). In "Testing" the refresh token expires after 7 days.
3. Credentials → Create OAuth client ID → **Desktop app** → download JSON.

The client must be the same one stored in the `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` secrets. A refresh token only works with the client that created it.

### 2. Refresh token (on your computer, Node 22)
```bash
git clone https://github.com/S-kadam-9696/AutoShorts.git
cd AutoShorts
npm ci
# put the downloaded JSON here, named oauth_credentials.json
npm run token
```
Open the printed URL in a browser on the same computer, pick the account/channel, and allow all permissions. On the "unverified app" screen use Advanced → Continue.

If your channel is a brand account that cannot open your Drive, run the command twice: log in with your Google account for `GOOGLE_REFRESH_TOKEN`, and pick the channel for `YOUTUBE_REFRESH_TOKEN`.

### 3. Drive, Sheet, Groq
- Folder ID: the last part of `drive.google.com/drive/folders/<ID>`. Several folders: comma separated.
- Sheet ID: from `docs.google.com/spreadsheets/d/<ID>/edit`. An empty sheet is fine.
- Groq key: https://console.groq.com/keys
- Name videos meaningfully (`surya-namaskar-for-beginners.mp4`). The AI reads the file name, folder name and Drive description, **not the video itself**.

### 4. GitHub secrets
Repository → **Settings** → **Secrets and variables** → **Actions** → **Secrets** tab → **New repository secret**. Add one at a time:

| Name | Value |
|---|---|
| `GOOGLE_REFRESH_TOKEN` | token from step 2 |
| `SHEET_ID` | ID from step 3 |
| `DRIVE_FOLDER_ID` | ID from step 3 |

`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `GROQ_API_KEY` are also required. Optional secrets: `YOUTUBE_REFRESH_TOKEN`, `CHANNELS_JSON`.

Optional variables (**Variables** tab): `ENABLE_SCHEDULE`, `PRIVACY_STATUS` (scheduled runs), `UPLOADS_PER_RUN`, `CONTENT_NICHE`, `CONTENT_LANGUAGE`, `TOPIC_MODE` (`random` = old health-topic mode), `GROQ_MODEL`, `SHEET_TAB`.

### 5. Test
1. Actions tab → enable workflows if asked.
2. Daily Shorts Upload → Run workflow → keep **dry_run** ticked. Nothing is uploaded or written to the sheet.
3. The run summary should show your new video count and one proposed title.
4. Run again without dry_run, privacy `private`, count `1`.
5. Check YouTube Studio, the sheet and the `Dashboard` tab.
6. When happy, set the variable `ENABLE_SCHEDULE` to `true`. GitHub may start scheduled runs late, and disables schedules in public repositories after 60 days without repository activity.

## Sheet statuses
| Status | Meaning |
|---|---|
| pending | waiting, or a temporary error: retried next run |
| uploading | outcome unknown: check YouTube Studio; set `pending` only if the video is not there |
| uploaded | done |
| failed | read `error`, fix, set `pending` |
| skipped | longer than 3 minutes, or landscape |
| duplicate | same content as another file |

Some phone videos are stored sideways and Drive may report them as landscape. To allow them, add this line under `DRY_RUN` in `.github/workflows/upload.yml`, create the variable `ALLOW_LANDSCAPE` = `true`, and set the row back to `pending`:
```yaml
          ALLOW_LANDSCAPE: ${{ vars.ALLOW_LANDSCAPE }}
```

## Multiple channels
Secret `CHANNELS_JSON`; each channel needs its own token and `sheetTab`:
```json
[
  {"name":"yoga","folderId":"ID1","sheetTab":"yoga","refreshToken":"TOKEN1","niche":"yoga"},
  {"name":"tech","folderId":"ID2","sheetTab":"tech","refreshToken":"TOKEN2","language":"Marathi"}
]
```

## Public repository note
Actions logs of a public repository can be read by others, including video titles, file names and links.

## Local run
`cp .env.example .env`, fill it, `npm start` (`DRY_RUN=true` uploads nothing). `npm run sync` only fills the sheet. `npm test` runs the tests.

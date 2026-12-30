# AutoShorts

Google Drive → Groq metadata → Google Sheets → YouTube Shorts, run by GitHub Actions.
Based on the original project by [Nilansh Singh](https://github.com/Nilansh7).

## Safety defaults
- Uploads are **private** unless you choose otherwise.
- The daily schedule is **off** until the variable `ENABLE_SCHEDULE` is `true`.
- One video per run. A Drive file is never uploaded twice to the same channel tab.

## Setup

### 1. Google Cloud
1. Enable YouTube Data API v3, Google Drive API, Google Sheets API.
2. OAuth consent screen (Google Auth Platform): user type External, then **Publish app** (In production). In "Testing" the refresh token expires after 7 days.
3. Credentials → Create OAuth client ID → **Desktop app** → download JSON.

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

### 4. GitHub (Settings → Secrets and variables → Actions)
Secrets: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`, `GROQ_API_KEY`, `SHEET_ID`, `DRIVE_FOLDER_ID`.
Optional secrets: `YOUTUBE_REFRESH_TOKEN`, `CHANNELS_JSON`.

Optional variables: `ENABLE_SCHEDULE`, `PRIVACY_STATUS` (scheduled runs), `UPLOADS_PER_RUN`, `CONTENT_NICHE`, `CONTENT_LANGUAGE`, `TOPIC_MODE` (`random` = old health-topic mode), `GROQ_MODEL`, `SHEET_TAB`.

### 5. Test
1. Actions tab → enable workflows.
2. Daily Shorts Upload → Run workflow → tick **dry_run**.
3. Run again without dry_run, privacy `private`, count `1`.
4. Check YouTube Studio, the sheet and the `Dashboard` tab.
5. When happy, set `ENABLE_SCHEDULE=true`.

## Sheet statuses
| Status | Meaning |
|---|---|
| pending | waiting |
| uploading | outcome unknown: check YouTube Studio; set `pending` only if the video is not there |
| uploaded | done |
| failed | read `error`, fix, set `pending` |
| skipped | longer than 3 minutes |
| duplicate | same content as another file |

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

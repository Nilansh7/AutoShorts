# 🎬 YouTube Shorts Automation Bot

<div align="center">

![YouTube Shorts Bot Banner](https://img.shields.io/badge/YouTube-Shorts%20Bot-FF0000?style=for-the-badge&logo=youtube&logoColor=white)
![Fully Automated](https://img.shields.io/badge/Fully-Automated-00C851?style=for-the-badge&logo=github-actions&logoColor=white)
![Free Forever](https://img.shields.io/badge/Cost-100%25%20Free-blue?style=for-the-badge&logo=google&logoColor=white)

**An end-to-end, fully automated pipeline that picks videos from Google Drive, writes AI-generated titles & descriptions, uploads them to YouTube as public Shorts, tracks everything in a Google Sheet, and runs itself daily on GitHub Actions — completely free.**

[Features](#-features) • [How It Works](#-how-it-works) • [Tech Stack](#-tech-stack) • [Setup Guide](#-setup-guide) • [Project Structure](#-project-structure) • [Dashboard](#-daily-report--dashboard)

</div>

---

## 🚀 What This Does

Manually uploading YouTube Shorts every day is repetitive and time-consuming. This bot eliminates that entirely.

Every morning at **8:30 AM IST**, GitHub Actions wakes up and:

1. 📂 **Scans Google Drive** for copyright-free video files not yet uploaded
2. 🤖 **Asks an AI (Groq / Llama 3.3 70B)** to write a punchy English title, engaging description, and relevant tags for each video
3. 📤 **Uploads 5 Shorts to YouTube** automatically as public videos
4. 📊 **Updates a Google Sheet** with the upload status, YouTube link, and date for every video
5. 💾 **Saves a daily report** (`last_report.json`) with what succeeded and what failed

All of this runs on GitHub's servers. Your laptop doesn't need to be on.

---

## ✨ Features

- ✅ **Zero manual effort** — set it up once, runs every day automatically
- ✅ **AI-generated metadata** — varied, punchy titles; no repetitive copy-paste titles
- ✅ **Duplicate prevention** — never uploads the same video twice (tracked via Google Sheets)
- ✅ **Multi-folder support** — add as many Drive genre folders as you want
- ✅ **Detailed daily report** — know exactly what uploaded, what failed, and why
- ✅ **100% free** — Google Drive API, YouTube Data API v3, Groq API, GitHub Actions — all free tiers
- ✅ **Secure** — all credentials stored as GitHub Secrets, never hardcoded

---

## 🔄 How It Works

```
┌─────────────────────────────────────────────────────────────────┐
│                    DAILY AUTOMATION PIPELINE                     │
└─────────────────────────────────────────────────────────────────┘

  ┌──────────────┐     picks 5 pending      ┌──────────────────┐
  │ Google Drive │ ───────────────────────► │  Google Sheets   │
  │  (videos)    │                          │ (tracking sheet) │
  └──────┬───────┘                          └────────┬─────────┘
         │ downloads video stream                    │ marks uploaded/failed
         ▼                                           │
  ┌──────────────┐     generates metadata            │
  │  Groq API    │ ◄── title + description + tags    │
  │ Llama 3.3 70B│                                   │
  └──────┬───────┘                                   │
         │ AI-written metadata                        │
         ▼                                           │
  ┌──────────────┐     uploads video        ┌────────▼─────────┐
  │ YouTube Data │ ───────────────────────► │   Your YouTube   │
  │   API v3     │     public short         │    Channel       │
  └──────────────┘                          └──────────────────┘
         │
         ▼
  ┌──────────────────────────────────────┐
  │        GitHub Actions                │
  │  Runs daily at 3:00 AM UTC           │
  │  (8:30 AM IST) via cron schedule     │
  │  Saves last_report.json as artifact  │
  └──────────────────────────────────────┘
```

---

## 🛠 Tech Stack

<div align="center">

| Layer | Tool | Purpose |
|---|---|---|
| ☁️ Storage | Google Drive API | Source of copyright-free video files |
| 🤖 AI | Groq API (Llama 3.3 70B) | Title, description & tag generation |
| 📺 Upload | YouTube Data API v3 | Publish videos as public Shorts |
| 📊 Tracking | Google Sheets API | Upload history & daily dashboard |
| ⏰ Scheduler | GitHub Actions (cron) | Daily automated runs |
| 🔐 Auth | OAuth 2.0 + Service Account | Secure access without hardcoding credentials |
| 🟢 Runtime | Node.js | Core automation script |

</div>

### Badges

![Node.js](https://img.shields.io/badge/Node.js-339933?style=flat-square&logo=nodedotjs&logoColor=white)
![Google Drive](https://img.shields.io/badge/Google%20Drive-4285F4?style=flat-square&logo=googledrive&logoColor=white)
![YouTube](https://img.shields.io/badge/YouTube-FF0000?style=flat-square&logo=youtube&logoColor=white)
![Google Sheets](https://img.shields.io/badge/Google%20Sheets-34A853?style=flat-square&logo=googlesheets&logoColor=white)
![GitHub Actions](https://img.shields.io/badge/GitHub%20Actions-2088FF?style=flat-square&logo=githubactions&logoColor=white)
![Groq](https://img.shields.io/badge/Groq-F55036?style=flat-square&logo=groq&logoColor=white)

---

## 📁 Project Structure

```
shorts-bot/
│
├── .github/
│   └── workflows/
│       └── upload.yml          # GitHub Actions workflow (daily cron)
│
├── upload.js                   # 🔑 Main script: Drive → Groq → YouTube → Sheets
├── populate_sheet.js           # One-time script to import Drive folder into Sheet
├── get_token.js                # One-time OAuth setup to get YouTube refresh token
│
├── package.json
├── package-lock.json
├── .gitignore                  # Protects .env, service_account.json, tokens, etc.
└── README.md
```

> **Note:** `.env`, `service_account.json`, `oauth_credentials.json`, and `tokens.txt` are gitignored — never committed. All secrets live in GitHub Actions Secrets.

---

## ⚙️ Setup Guide

### Prerequisites

- Node.js v18+ installed
- A Google account with a YouTube channel
- Google Drive folder with copyright-free video files
- GitHub account

### Step 1 — Google Cloud Setup

1. Go to [console.cloud.google.com](https://console.cloud.google.com) → create a new project
2. Enable these three APIs:
   - YouTube Data API v3
   - Google Drive API
   - Google Sheets API
3. Create an **OAuth 2.0 Client ID** (Desktop app type) → download JSON
4. Create a **Service Account** → download JSON key
5. Share your Drive folder with the service account's `client_email`

### Step 2 — YouTube OAuth Token

```bash
npm install
node get_token.js
```

Paste the printed URL into your browser → login with your YouTube channel account → copy the **Refresh Token** from the terminal.

### Step 3 — Groq API Key (Free, No Card)

1. Go to [console.groq.com](https://console.groq.com)
2. Sign in → API Keys → Create API Key (free, no billing)

### Step 4 — Google Sheet

Create a Google Sheet with these headers in row 1:

| A | B | C | D | E | F | G |
|---|---|---|---|---|---|---|
| filename | genre | status | youtube_link | date_uploaded | error | drive_file_id |

Share the sheet with your service account email (Editor access).

### Step 5 — Populate the Sheet

Edit `populate_sheet.js` with your folder ID and Sheet ID, then run:

```bash
node populate_sheet.js
```

This scans your Drive folder and fills the sheet with all video filenames, ready to be uploaded.

### Step 6 — Environment Variables

Create a `.env` file (never commit this):

```env
GOOGLE_CLIENT_ID=your_oauth_client_id
GOOGLE_CLIENT_SECRET=your_oauth_client_secret
YOUTUBE_REFRESH_TOKEN=your_refresh_token
GROQ_API_KEY=your_groq_api_key
SHEET_ID=your_google_sheet_id
SERVICE_ACCOUNT_KEY_FILE=./service_account.json
UPLOADS_PER_RUN=5
```

### Step 7 — Test Locally

```bash
node upload.js
```

You should see output like:
```
Reading sheet for pending uploads...
Found 79 pending shorts. Will process up to 5.

--- Processing: (45).mp4 ---
Generating title/description/tags with Groq...
Title: Stop Waiting for the Right Moment — Start Now
Downloading from Drive...
Uploading to YouTube...
Uploaded successfully: https://youtube.com/shorts/xxxxxxxxxxxx

========== DAILY REPORT ==========
Uploaded: 5
  ✅ (45).mp4 -> https://youtube.com/shorts/xxxxxxxxxxxx
  ...
Failed: 0
===================================
```

### Step 8 — GitHub Actions (Automated Daily Runs)

1. Push this repo to GitHub (private recommended)
2. Go to **Settings → Secrets and variables → Actions**
3. Add these repository secrets:

| Secret | Value |
|---|---|
| `GOOGLE_CLIENT_ID` | from `.env` |
| `GOOGLE_CLIENT_SECRET` | from `.env` |
| `YOUTUBE_REFRESH_TOKEN` | from `.env` |
| `GROQ_API_KEY` | from `.env` |
| `SHEET_ID` | from `.env` |
| `SERVICE_ACCOUNT_JSON` | entire contents of `service_account.json` |

4. Go to **Actions tab → Daily Shorts Upload → Run workflow** to test manually
5. From now on it runs automatically every day at **3:00 AM UTC (8:30 AM IST)**

---

## 📊 Daily Report & Dashboard

Every run produces a `last_report.json` artifact downloadable from the Actions tab:

```json
{
  "uploaded": [
    { "filename": "(45).mp4", "link": "https://youtube.com/shorts/xxxx" },
    { "filename": "(46).mp4", "link": "https://youtube.com/shorts/yyyy" }
  ],
  "failed": []
}
```

Your **Google Sheet** doubles as a live dashboard — every row shows the filename, genre, upload status, YouTube link, date, and any error message. You can check it any time to see the full history of what's been uploaded.

---

## 🔐 Security

- All API keys and tokens are stored as **GitHub Actions Secrets** — never in code
- The service account has **read-only** access to Google Drive
- OAuth tokens are **never committed** to the repository
- `.gitignore` protects all local credential files

---

## 📈 API Quota Usage

| API | Daily Limit | This Bot Uses | Remaining |
|---|---|---|---|
| YouTube Data API v3 | 10,000 units/day | 8,000 (5 uploads × 1,600) | 2,000 buffer |
| Google Drive API | 1 billion requests/day | ~10 requests | Effectively unlimited |
| Google Sheets API | 300 requests/minute | ~15 requests/run | Effectively unlimited |
| Groq API (free) | 1,000 requests/day | 5 requests/run | 995 remaining |

---

## 🗺 Roadmap

- [ ] Telegram bot notification after each daily run
- [ ] Support for multiple Drive folders in one run
- [ ] Automatic thumbnail generation
- [ ] YouTube analytics tracking in the Sheet
- [ ] Smart scheduling based on YouTube analytics (best upload times)

---

## 🧑‍💻 Author

**Nilansh Singh**

[![GitHub](https://img.shields.io/badge/GitHub-Nilansh7-181717?style=flat-square&logo=github)](https://github.com/Nilansh7)
[![LinkedIn](https://img.shields.io/badge/LinkedIn-Connect-0A66C2?style=flat-square&logo=linkedin)](https://linkedin.com/in/nilansh-singh)

---

## 📄 License

This project is open source and available under the [MIT License](LICENSE).

---

<div align="center">

**Built with ❤️ using Google APIs, Groq AI, and GitHub Actions**

*If this helped you, consider giving it a ⭐*

</div>

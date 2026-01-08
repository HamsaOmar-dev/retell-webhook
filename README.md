# Retell AI Webhook → Google Sheets

A simple webhook server that receives call data from Retell AI and writes it to Google Sheets.

## What This Does

```
Retell AI call ends → Retell sends webhook → This server → Google Sheets
```

For each call, it captures:
- Call ID
- Timestamp
- Caller phone number
- Caller name (if extracted)
- Address (if extracted)
- Problem summary
- Urgency level (auto-detected)
- Call duration
- Call status
- Sentiment
- Full transcript
- Recording URL

---

## Setup Instructions

### Step 1: Create a Google Cloud Project & Service Account

This lets your server write to Google Sheets without manual login.

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project (or select existing)
   - Click the project dropdown at top
   - Click "New Project"
   - Name it something like "Retell Webhook"
   - Click "Create"

3. Enable the Google Sheets API:
   - Go to "APIs & Services" → "Library"
   - Search for "Google Sheets API"
   - Click on it and click "Enable"

4. Create a Service Account:
   - Go to "APIs & Services" → "Credentials"
   - Click "Create Credentials" → "Service Account"
   - Name: "retell-webhook" (or anything)
   - Click "Create and Continue"
   - Skip the optional steps, click "Done"

5. Create a Key for the Service Account:
   - Click on the service account you just created
   - Go to "Keys" tab
   - Click "Add Key" → "Create new key"
   - Choose "JSON"
   - Click "Create"
   - **A JSON file will download - keep this safe!**

6. Get the credentials from the JSON file:
   - Open the downloaded JSON file
   - You need two values:
     - `client_email` (looks like `something@project-id.iam.gserviceaccount.com`)
     - `private_key` (the long key starting with `-----BEGIN PRIVATE KEY-----`)

---

### Step 2: Create Your Google Sheet

1. Go to [Google Sheets](https://sheets.google.com)
2. Create a new spreadsheet
3. Name it "Retell Calls" (or anything you want)
4. **Add headers in Row 1:**

   | A | B | C | D | E | F | G | H | I | J | K | L |
   |---|---|---|---|---|---|---|---|---|---|---|---|
   | Call ID | Timestamp | Caller Phone | Caller Name | Address | Problem Summary | Urgency | Duration (sec) | Status | Sentiment | Transcript | Recording URL |

5. **Get the Sheet ID from the URL:**
   - Your URL looks like: `https://docs.google.com/spreadsheets/d/ABC123XYZ/edit`
   - The Sheet ID is: `ABC123XYZ` (the part between `/d/` and `/edit`)

6. **Share the sheet with your service account:**
   - Click "Share" button (top right)
   - Paste your service account email (the `client_email` from Step 1)
   - Give it "Editor" access
   - Uncheck "Notify people"
   - Click "Share"

---

### Step 3: Deploy to Railway

Railway is the easiest way to deploy this for free.

1. **Create a GitHub repository:**
   - Go to [GitHub](https://github.com) and create a new repository
   - Name it `retell-webhook` (or anything)
   - Make it private (recommended)
   - Upload all the files from this project:
     - `index.js`
     - `package.json`
     - `.gitignore`
   - **DO NOT upload `.env` or any credentials!**

2. **Sign up for Railway:**
   - Go to [railway.app](https://railway.app)
   - Sign up with your GitHub account

3. **Create a new project:**
   - Click "New Project"
   - Select "Deploy from GitHub repo"
   - Choose your `retell-webhook` repository
   - Railway will auto-detect it's a Node.js app

4. **Add Environment Variables:**
   - In your Railway project, go to "Variables" tab
   - Add these variables:

   | Variable | Value |
   |----------|-------|
   | `GOOGLE_SHEET_ID` | Your Sheet ID from Step 2 |
   | `GOOGLE_SERVICE_ACCOUNT_EMAIL` | The `client_email` from your JSON key |
   | `GOOGLE_PRIVATE_KEY` | The `private_key` from your JSON key (include the full thing with BEGIN/END) |

   **Important for GOOGLE_PRIVATE_KEY:** 
   - Copy the entire private key including `-----BEGIN PRIVATE KEY-----` and `-----END PRIVATE KEY-----`
   - Railway handles the newlines automatically

5. **Get your public URL:**
   - Go to "Settings" tab
   - Under "Domains", click "Generate Domain"
   - You'll get a URL like: `https://retell-webhook-production-xxxx.up.railway.app`
   - Your webhook URL is: `https://retell-webhook-production-xxxx.up.railway.app/webhook`

---

### Step 4: Connect Retell to Your Webhook

1. Go to your [Retell Dashboard](https://dashboard.retellai.com)
2. Click on your Agent
3. Find "Webhook Settings" (might be in Advanced or Settings section)
4. In "Agent Level Webhook URL", paste:
   ```
   https://your-railway-url.up.railway.app/webhook
   ```
5. Save

---

### Step 5: Test It!

1. **Test the server is running:**
   - Visit your Railway URL in a browser (just the base URL, no `/webhook`)
   - You should see: `{"status":"ok","message":"Retell Webhook Server is running",...}`

2. **Test writing to Google Sheets:**
   - Visit: `https://your-railway-url.up.railway.app/test-write`
   - Check your Google Sheet - you should see a test row!

3. **Test with a real call:**
   - Call your Retell phone number
   - Have a short conversation
   - Hang up
   - Wait 30-60 seconds
   - Check your Google Sheet - you should see the call data!

---

## Troubleshooting

### "Failed to connect to Google Sheets"
- Double-check your `GOOGLE_SERVICE_ACCOUNT_EMAIL` is correct
- Make sure `GOOGLE_PRIVATE_KEY` includes the full key with BEGIN/END markers
- Verify you shared the Google Sheet with the service account email

### "Failed to write to Google Sheets"
- Make sure the service account has "Editor" access to the sheet
- Check that `GOOGLE_SHEET_ID` is correct
- Make sure your sheet has a tab named "Sheet1" (or change the code)

### No data appearing after calls
- Check Railway logs for errors (Deployments → View Logs)
- Verify the webhook URL is correct in Retell
- Make sure you're using the full URL with `/webhook` at the end
- Retell sends 3 events per call - we only process `call_analyzed`

### Data shows but some fields are empty
- Caller name/address require Retell's Post-Call Analysis feature
- Set up custom extraction in Retell's dashboard to populate these fields

---

## Customization

### Change the sheet name
In `index.js`, find this line:
```javascript
range: 'Sheet1!A:L',
```
Change `Sheet1` to your sheet's tab name.

### Add more fields
1. Add a new column header to your Google Sheet
2. In `index.js`, add the field to the `rowData` array
3. Update the range if needed (e.g., `A:M` instead of `A:L`)

### Change timezone
In `index.js`, find `timeZone: 'America/Los_Angeles'` and change to your timezone.

---

## Local Development

If you want to test locally:

1. Clone the repo
2. Run `npm install`
3. Create a `.env` file with your credentials (copy from `.env.example`)
4. Run `npm start`
5. Use [ngrok](https://ngrok.com) to expose your local server:
   ```bash
   ngrok http 3000
   ```
6. Use the ngrok URL as your webhook in Retell

---

## Cost

- **Railway:** Free tier gives you $5/month credit, more than enough for this
- **Google Sheets API:** Free for reasonable usage (up to 300 requests/minute)
- **Total:** $0 for normal usage

---

## Next Steps

Once this is working, you can:
1. Set up Retell's Post-Call Analysis to extract caller name, address, etc.
2. Add phone/address validation before writing
3. Send alerts for emergency calls
4. Build a dashboard to view the data
5. Scale to multiple businesses with different sheets

---

## Files

```
retell-webhook/
├── index.js          # Main server code
├── package.json      # Dependencies
├── .env.example      # Template for environment variables
├── .gitignore        # Files to not commit
└── README.md         # This file
```

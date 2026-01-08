/**
 * Retell AI Webhook Server
 * Receives call data from Retell and writes to Google Sheets
 */

require("dotenv").config();
const express = require("express");
const { google } = require("googleapis");

const app = express();
app.use(express.json());

// ===========================================
// CONFIGURATION - Set these in environment variables
// ===========================================
const PORT = process.env.PORT || 3000;
const GOOGLE_SHEET_ID = process.env.GOOGLE_SHEET_ID;
const GOOGLE_SERVICE_ACCOUNT_EMAIL = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
const GOOGLE_PRIVATE_KEY = process.env.GOOGLE_PRIVATE_KEY?.replace(
  /\\n/g,
  "\n"
); // Handle escaped newlines

// ===========================================
// GOOGLE SHEETS SETUP
// ===========================================
let sheets;
let authClient;

async function initGoogleSheets() {
  try {
    const auth = new google.auth.GoogleAuth({
      credentials: {
        client_email: GOOGLE_SERVICE_ACCOUNT_EMAIL,
        private_key: GOOGLE_PRIVATE_KEY,
      },
      scopes: ["https://www.googleapis.com/auth/spreadsheets"],
    });

    authClient = await auth.getClient();
    sheets = google.sheets({ version: "v4", auth: authClient });
    console.log("✅ Google Sheets connected successfully");
  } catch (error) {
    console.error("❌ Failed to connect to Google Sheets:", error.message);
  }
}

// ===========================================
// HELPER FUNCTIONS
// ===========================================

/**
 * Convert Unix timestamp (milliseconds) to readable date string
 */
function formatTimestamp(timestamp) {
  if (!timestamp) return "";
  const date = new Date(timestamp);
  return date.toLocaleString("en-US", {
    timeZone: "America/Los_Angeles", // Adjust to your timezone
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

/**
 * Calculate call duration in seconds
 */
function calculateDuration(startTimestamp, endTimestamp) {
  if (!startTimestamp || !endTimestamp) return 0;
  return Math.round((endTimestamp - startTimestamp) / 1000);
}

/**
 * Extract urgency from transcript or summary (basic keyword matching)
 */
function detectUrgency(transcript, summary) {
  const text = `${transcript} ${summary}`.toLowerCase();

  const emergencyKeywords = [
    "flood",
    "flooding",
    "burst",
    "gas smell",
    "gas leak",
    "sewage",
    "no water",
    "emergency",
    "urgent",
    "water everywhere",
  ];
  const urgentKeywords = [
    "leak",
    "leaking",
    "overflow",
    "clog",
    "clogged",
    "broken",
  ];

  for (const keyword of emergencyKeywords) {
    if (text.includes(keyword)) return "Emergency";
  }

  for (const keyword of urgentKeywords) {
    if (text.includes(keyword)) return "Urgent";
  }

  return "Routine";
}

/**
 * Write a row to Google Sheets
 */
async function writeToSheet(rowData) {
  if (!sheets) {
    console.error("❌ Google Sheets not initialized");
    return false;
  }

  try {
    await sheets.spreadsheets.values.append({
      spreadsheetId: GOOGLE_SHEET_ID,
      range: "Sheet1!A:L", // Adjust if your sheet has a different name
      valueInputOption: "USER_ENTERED",
      insertDataOption: "INSERT_ROWS",
      requestBody: {
        values: [rowData],
      },
    });
    console.log("✅ Row written to Google Sheets");
    return true;
  } catch (error) {
    console.error("❌ Failed to write to Google Sheets:", error.message);
    return false;
  }
}

// ===========================================
// WEBHOOK ENDPOINTS
// ===========================================

/**
 * Health check endpoint
 */
app.get("/", (req, res) => {
  res.json({
    status: "ok",
    message: "Retell Webhook Server is running",
    timestamp: new Date().toISOString(),
  });
});

/**
 * Main webhook endpoint for Retell
 */
app.post("/webhook", async (req, res) => {
  const { event, call } = req.body;

  console.log(`\n📞 Received event: ${event}`);

  // Acknowledge receipt immediately (Retell expects fast response)
  res.status(200).json({ received: true });

  // Only process call_analyzed events (has the most complete data)
  // You can also use 'call_ended' if you don't need analysis data
  if (event !== "call_analyzed" && event !== "call_ended") {
    console.log(`   Skipping event type: ${event}`);
    return;
  }

  // Log call details
  console.log(`   Call ID: ${call.call_id}`);
  console.log(`   From: ${call.from_number}`);
  console.log(
    `   Duration: ${calculateDuration(
      call.start_timestamp,
      call.end_timestamp
    )}s`
  );

  // Extract data from the call object
  const callId = call.call_id || "";
  const callerPhone = call.from_number || "";
  const agentPhone = call.to_number || "";
  const direction = call.direction || "inbound";
  const startTime = formatTimestamp(call.start_timestamp);
  const endTime = formatTimestamp(call.end_timestamp);
  const duration = calculateDuration(call.start_timestamp, call.end_timestamp);
  const disconnectionReason = call.disconnection_reason || "";
  const transcript = call.transcript || "";
  const recordingUrl = call.recording_url || "";

  // Extract analysis data (available in call_analyzed event)
  const callAnalysis = call.call_analysis || {};
  const summary = callAnalysis.call_summary || "";
  const sentiment = callAnalysis.user_sentiment || "";
  const callSuccessful = callAnalysis.call_successful ? "Yes" : "No";

  // Custom analysis data (if you set up Post-Call Analysis in Retell)
  const customData = callAnalysis.custom_analysis_data || {};
  const callerName = customData.caller_name || "";
  const callerAddress = customData.caller_address || "";
  const problemCategory = customData.problem_category || "";

  // Detect urgency from content
  const urgency = detectUrgency(transcript, summary);

  // Prepare row data for Google Sheets
  // Column order: A=CallID, B=Timestamp, C=CallerPhone, D=CallerName, E=Address,
  //               F=ProblemSummary, G=Urgency, H=Duration, I=Status, J=Sentiment, K=Transcript, L=RecordingURL
  const rowData = [
    callId,
    startTime,
    callerPhone,
    callerName,
    callerAddress,
    summary || "No summary available",
    urgency,
    duration,
    disconnectionReason,
    sentiment,
    transcript.substring(0, 50000), // Truncate very long transcripts
    recordingUrl,
  ];

  // Write to Google Sheets
  await writeToSheet(rowData);
});

/**
 * Test endpoint - manually trigger a sheet write
 */
app.get("/test-write", async (req, res) => {
  const testRow = [
    "TEST-" + Date.now(),
    new Date().toLocaleString(),
    "+1234567890",
    "Test Caller",
    "123 Test Street, Los Angeles",
    "This is a test call summary",
    "Routine",
    60,
    "test",
    "neutral",
    "Agent: Hello. Caller: This is a test.",
    "",
  ];

  const success = await writeToSheet(testRow);

  if (success) {
    res.json({
      status: "success",
      message: "Test row written to Google Sheets",
    });
  } else {
    res
      .status(500)
      .json({ status: "error", message: "Failed to write to Google Sheets" });
  }
});

// ===========================================
// START SERVER
// ===========================================

async function startServer() {
  // Initialize Google Sheets connection
  await initGoogleSheets();

  // Start Express server
  app.listen(PORT, () => {
    console.log(`\n🚀 Webhook server running on port ${PORT}`);
    console.log(`   Health check: http://localhost:${PORT}/`);
    console.log(`   Webhook URL: http://localhost:${PORT}/webhook`);
    console.log(`   Test write: http://localhost:${PORT}/test-write`);
    console.log("\n📋 Waiting for Retell webhook calls...\n");
  });
}

startServer();

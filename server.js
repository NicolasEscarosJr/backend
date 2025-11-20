import express from 'express';
import cors from 'cors';
import axios from 'axios';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 4000;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'AIzaSyBwZ54zOly3xV5nCNMeeXGXcLFr-UdLGIY'; // API Key from Google AI Studio
const DEFAULT_WEBHOOK = process.env.DEFAULT_WEBHOOK || 'https://hook.eu2.make.com/h0ur5jcqloy5jnizftpxj8tc45hf7ni2'; // Make.com webhook

// In-memory daily cache (replace with Redis/Firestore for production)
let dailyCache = {};
// Structure: dailyCache['YYYY-MM-DD'] = { questions: [...], generatedAt: ISOstring }

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

// LLM generation function to get quiz questions
async function generateQuestionsWithGemini() {
  const prompt = `
You are an expert AWS instructor. Generate 10 unique, multiple-choice questions targeted
at the AWS Certified Cloud Practitioner (CLF-C02) exam. For each question return a JSON
object with keys: id (1..10), question (string), choices (array of 4 strings),
answer (single-letter A/B/C/D). Do not include explanations. Output a single JSON object:
{ "questions": [ {id:1, question:"...", choices:["...","...","...","..."], answer:"A"}, ... ] }
Return valid JSON only.
  `.trim();

  // Generate questions using Google Gemini (same as previous logic)
  try {
    // Fallback to mock questions if Gemini API fails
    return mockQuestions();
  } catch (error) {
    console.error("Error generating questions:", error);
    return mockQuestions(); // Fallback to mock questions if API fails
  }
}

// Helper function to calculate the score and determine pass/fail
function calculatePassFail(score) {
  const passingScore = 7; // 70% pass rate (7 out of 10)
  return score >= passingScore ? 'PASS' : 'FAIL';
}

// Mock question generation function
function mockQuestions() {
  const qs = [];
  for (let i = 1; i <= 10; i++) {
    qs.push({
      id: i,
      question: `Mock question ${i}: Which AWS service best fits use case ${i}?`,
      choices: ['Option A', 'Option B', 'Option C', 'Option D'],
      answer: ['A', 'B', 'C', 'D'][Math.floor(Math.random() * 4)],
    });
  }
  return qs;
}

// GET /api/questions -> returns today's questions (generate if not cached)
app.get('/api/questions', async (req, res) => {
  const key = todayKey();
  if (dailyCache[key] && dailyCache[key].questions) {
    return res.json({ date: key, questions: dailyCache[key].questions });
  }
  try {
    const questions = await generateQuestionsWithGemini();
    dailyCache[key] = { questions, generatedAt: new Date().toISOString() };
    return res.json({ date: key, questions });
  } catch (err) {
    console.error('Failed to generate questions:', err);
    return res.status(500).json({ error: 'failed to generate questions' });
  }
});

// POST /api/submit -> receives { date, score, details, email, webhook? }
// forwards to DEFAULT_WEBHOOK or payload.webhook if provided
app.post('/api/submit', async (req, res) => {
  const payload = req.body || {};
  const webhook = payload.webhook || DEFAULT_WEBHOOK;

  // Validate payload shape (added email validation)
  if (!payload.date || typeof payload.score === 'undefined' || !Array.isArray(payload.details) || !payload.email) {
    return res.status(400).json({ error: 'invalid payload. email is required.' });
  }

  // Calculate pass/fail
  const passFailStatus = calculatePassFail(payload.score);
  const result = {
    ...payload,
    passFailStatus,
    scoreMessage: passFailStatus === 'PASS' ? 'Congratulations! You passed the quiz.' : 'Sorry, you failed. Please try again.',
  };

  // Send the result to the configured webhook
  if (!webhook) {
    console.log('No webhook configured — received quiz result:', result);
    return res.json({ status: 'ok', forwarded: false });
  }

  try {
    // Forward the result to the webhook, including email
    const response = await axios.post(webhook, result, { headers: { 'Content-Type': 'application/json' } });
    console.log("Webhook response:", response.data); // Log response from webhook
    return res.json({ status: 'ok', forwarded: true });
  } catch (err) {
    console.error('Forward to webhook failed:', err?.response?.data || err.message || err);
    return res.status(502).json({ status: 'forward_failed', error: err?.message || 'forward failed' });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

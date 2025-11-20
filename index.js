import express from "express";
import cors from "cors";
import dotenv from "dotenv";

dotenv.config();
const app = express();
app.use(cors());
app.use(express.json());

let cachedQuestions = null;
let lastGeneratedDay = null;

// Mock LLM question generator – replace with actual AI call later
function generateQuestions() {
  return [
    {
      question: "What is the main responsibility of AWS CloudFront?",
      choices: ["Content delivery", "Database service", "Compute resources", "Monitoring"],
      answer: 0
    },
    {
      question: "Which service is used to run serverless functions?",
      choices: ["EC2", "Lambda", "S3", "Inspector"],
      answer: 1
    }
  ];
}

app.get("/api/questions", (req, res) => {
  const today = new Date().toISOString().split("T")[0];

  if (today !== lastGeneratedDay) {
    cachedQuestions = generateQuestions();
    lastGeneratedDay = today;
  }

  res.json(cachedQuestions);
});

app.post("/api/submit", (req, res) => {
  const { answers } = req.body;
  let score = 0;

  cachedQuestions.forEach((q, i) => {
    if (answers[i] === q.answer) score++;
  });

  res.json({ score });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`Backend running on port ${PORT}`));

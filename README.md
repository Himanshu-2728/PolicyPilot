# PolicyPilot ⚖️

**PolicyPilot** is an AI-powered tool designed to instantly extract and analyze dense legal documents like Terms of Service and Privacy Policies. It translates complex legalese into plain English and highlights critical data security and privacy risks.

---

## ✨ Features

- **Multi-Source Import**: Fetch policies directly from a URL, upload a PDF, or simply paste the raw text.
- **AI-Powered Extraction**: Uses LLMs to accurately identify clauses related to data sharing, retention, cross-border processing, user rights, and more.
- **Risk Posture Map**: Automatically categorizes findings by risk level (Low, Medium, High) with clear, actionable explanations.
- **Smart Caching**: The backend caches analysis results using SHA-256 hashes of the text, preventing duplicate API calls, saving LLM tokens, and dropping response times to milliseconds for previously analyzed documents.
- **Modern UI**: A sleek, responsive, glassmorphic frontend built with TailwindCSS, featuring micro-animations and a seamless dark mode experience.
- **Multi-LLM Support**: Supports Gemini, OpenAI, Groq, Mistral, Cerebras, and OpenRouter, seamlessly falling back if a provider hits a rate limit.

---

## 🏗️ Architecture

- **Frontend**: React JS, styled with TailwindCSS, and bundled via Vite.
- **Backend**: Python-based REST API built with FastAPI, handling text extraction (from URLs and PDFs) and prompt orchestration.

---

## 🚀 Getting Started

### 1. Backend Setup

1. Navigate to the backend directory:
   ```bash
   cd backend
   ```
2. Install the required Python dependencies:
   ```bash
   pip install -r requirements.txt
   ```
   *(Ensure you have `fastapi`, `uvicorn`, `requests`, `beautifulsoup4`, and `pypdf` installed).*
3. Create a `.env` file in the `backend/` directory and add your API keys. You only need one, but can add multiple for automatic fallbacks:
   ```env
   GEMINI_API_KEY=your_key_here
   GROQ_API_KEY=your_key_here
   OPENAI_API_KEY=your_key_here
   # ... add others as needed
   ```
4. Start the backend server:
   ```bash
   uvicorn main:app --reload --port 5050
   ```

### 2. Frontend Setup

1. Open a new terminal and navigate to the frontend directory:
   ```bash
   cd frontend
   ```
2. Install the Node dependencies:
   ```bash
   npm install
   ```
3. Start the Vite development server:
   ```bash
   npm run dev
   ```

---

## 📂 Project Structure

```
├── backend/
│   ├── main.py          # FastAPI application & caching logic
│   ├── llm_calls.py     # Multi-provider LLM orchestration
│   └── cache/           # Automatically generated directory for cached JSON results
└── frontend/
    ├── index.html       # Entry point
    ├── package.json     # Node dependencies & Vite scripts
    └── src/
        ├── main.js      # Core frontend logic & routing
        └── styles.css   # Custom Tailwind directives & animations
```

---

## 🛡️ Privacy First
All local caching is performed using cryptographic hashing (SHA-256) of the document text, ensuring exact matches without retaining unnecessary metadata.

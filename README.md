# AI Debate Club

A command-line tool that facilitates structured debates between two AI models.

## What’s New

- **Context-aware debate turns:** Each response receives recent debate history, reducing repetitive answers.
- **Natural debate flow:** Turns are generated as normal conversational paragraphs (not bullet lists), while still enforcing direct rebuttal + new point + challenge question.
- **Round-by-round anti-repetition rules:** Models are told to avoid generic restatements and repeated openings.
- **Optional Codex/OpenAI connection:** You can connect an OpenAI API key at runtime (or via `.env`) and use a Codex/OpenAI model in debates.
- **Provider-specific key validation:** The app now checks only the API keys needed for the models you selected.

## Supported Providers & Models

### Built-in models
- **Google Gemini**
  - `gemini-2.5-flash`
  - `gemini-2.5-pro`
- **Groq**
  - `llama-3.1-8b-instant`
- **Kimi (via Hugging Face router)**
  - `Kimi-K2-Thinking:novita`

### Optional runtime model
- **Codex/OpenAI**
  - If `OPENAI_API_KEY` exists, `OPENAI_CODEX_MODEL` (default: `gpt-5-codex`) is automatically added.
  - If not, the app can ask you at startup to connect a key and enter a model name.

---

## Installation

```bash
git clone https://github.com/your-username/ai-debate.git
cd ai-debate
npm install
```

## Usage

```bash
node index.js
```

Then follow prompts to:
1. Optionally connect Codex/OpenAI.
2. Choose two models.
3. Set personality **and stance** for each AI.
4. Set topic, rounds, and optional word limit.
5. Run the debate and optionally save transcript.

## Configuration (`.env`)

Create a `.env` file in project root:

```env
GEMINI_API_KEY=YOUR_GEMINI_API_KEY
GROQ_API_KEY=YOUR_GROQ_API_KEY
KIMI_API_KEY=YOUR_KIMI_API_KEY
OPENAI_API_KEY=YOUR_OPENAI_API_KEY
OPENAI_CODEX_MODEL=gpt-5-codex
```

> You do **not** need all keys. Only keys required by selected models are validated.

## Notes on “Codex subscription”

The integration here uses an **OpenAI API key** (`OPENAI_API_KEY`). If your “subscription” is not an API-enabled key, model calls will fail. In that case, obtain an API key from your OpenAI developer account.

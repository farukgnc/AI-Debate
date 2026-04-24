require('dotenv').config();

const { GoogleGenAI } = require('@google/genai');
const Groq = require('groq-sdk');
const OpenAI = require('openai');
const fs = require('fs');

const MODEL_CATALOG = [
  { key: 'gemini-2.5-flash', label: 'gemini-2.5-flash', provider: 'gemini' },
  { key: 'gemini-2.5-pro', label: 'gemini-2.5-pro', provider: 'gemini' },
  { key: 'llama-3.1-8b-instant', label: 'llama-3.1-8b-instant', provider: 'groq' },
  { key: 'Kimi-K2-Thinking:novita', label: 'Kimi-K2-Thinking:novita', provider: 'kimi' },
];

function createClients({ geminiKey, groqKey, kimiKey, openaiKey }) {
  return {
    googleAi: geminiKey ? new GoogleGenAI({ apiKey: geminiKey }) : null,
    groq: groqKey ? new Groq({ apiKey: groqKey }) : null,
    kimi: kimiKey
      ? new OpenAI({
          baseURL: 'https://router.huggingface.co/v1',
          apiKey: kimiKey,
        })
      : null,
    openai: openaiKey ? new OpenAI({ apiKey: openaiKey }) : null,
  };
}

function modelNeedsProvider(modelKey, codexModelKey) {
  if (modelKey === codexModelKey) return 'openai';
  if (modelKey.includes('llama')) return 'groq';
  if (modelKey.includes('Kimi')) return 'kimi';
  return 'gemini';
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getStatusCode(error) {
  return error?.status || error?.statusCode || error?.response?.status || null;
}

function isRateLimitError(error) {
  const status = getStatusCode(error);
  const code = String(error?.code || '').toLowerCase();
  const message = String(error?.message || '').toLowerCase();
  return (
    status === 429 ||
    code.includes('rate') ||
    message.includes('rate limit') ||
    message.includes('too many requests')
  );
}

function formatProviderError(provider, modelKey, error) {
  const status = getStatusCode(error);
  const rawMessage = String(error?.message || 'Unknown API error');

  if (isRateLimitError(error)) {
    return `Rate limit hit on ${provider}/${modelKey}. Please wait a moment and try again.`;
  }

  if (status) {
    return `${provider}/${modelKey} request failed (HTTP ${status}): ${rawMessage}`;
  }

  return `${provider}/${modelKey} request failed: ${rawMessage}`;
}

async function withRetry(task, { retries = 3, baseDelayMs = 1200 } = {}) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await task();
    } catch (error) {
      lastError = error;
      const retryable = isRateLimitError(error) || [500, 502, 503, 504].includes(getStatusCode(error));
      if (!retryable || attempt === retries) break;

      const jitter = Math.floor(Math.random() * 400);
      const delay = baseDelayMs * Math.pow(2, attempt) + jitter;
      await sleep(delay);
    }
  }
  throw lastError;
}

function splitWords(text) {
  const normalized = String(text || '').replace(/\s+/g, ' ').trim();
  if (!normalized) return [];
  return normalized.split(' ');
}

function countWords(text) {
  return splitWords(text).length;
}

function trimToWordLimit(text, maxWords) {
  if (!maxWords) return String(text || '').trim();
  const words = splitWords(text);
  if (words.length <= maxWords) return words.join(' ');
  return `${words.slice(0, maxWords).join(' ')}...`;
}

function truncateWords(text, maxWords = 18) {
  return trimToWordLimit(text, maxWords);
}

function buildContext(turns, maxTurns = 12) {
  if (!turns.length) return 'No previous debate messages yet.';
  return turns
    .slice(-maxTurns)
    .map((turn, idx) => {
      return `${idx + 1}. ${turn.speaker} (${turn.model} / ${turn.personality}):\n${turn.text}`;
    })
    .join('\n\n');
}

function buildSelfRecentPoints(turns, speaker, maxTurns = 3) {
  const ownTurns = turns.filter((t) => t.speaker === speaker).slice(-maxTurns);
  if (!ownTurns.length) return '- No previous points from you yet.';
  return ownTurns.map((t) => `- ${truncateWords(t.text, 16)}`).join('\n');
}

function buildDebatePrompt({
  speaker,
  personality,
  stance,
  topic,
  opponentLastMessage,
  turns,
  wordLimit,
  isFirstTurn,
  roundNumber,
  totalRounds,
}) {
  const contextText = buildContext(turns);
  const ownRecent = buildSelfRecentPoints(turns, speaker);

  let prompt = `You are ${speaker} in a competitive AI debate.\n`;
  prompt += `Topic: ${topic}\n`;
  prompt += `Your personality: ${personality}\n`;
  prompt += `Your side/stance: ${stance}\n`;
  prompt += `Current round: ${roundNumber}/${totalRounds}\n\n`;

  prompt += 'Rules (must follow):\n';
  prompt += '- Respond directly to one specific claim from your opponent\'s latest message.\n';
  prompt += '- Add one new argument, example, or consequence that has not been used yet.\n';
  prompt += '- Keep it natural and conversational, like real debate speech.\n';
  prompt += '- Do NOT use bullet points, numbering, section labels, or headings.\n';
  prompt += '- Do NOT write labels like "Rebuttal", "Evidence", "Challenge Question".\n';
  prompt += '- Keep your tone aligned with your personality.\n';
  prompt += '- End with a challenging question to push the debate forward.\n';
  if (wordLimit) {
    prompt += `- HARD LIMIT: your full response must be ${wordLimit} words or fewer. Never exceed this.\n`;
  }

  prompt += '\nShort style example (target quality):\n';
  prompt += 'Opponent: "AI speeds coding, so it always improves skill."\n';
  prompt += 'Good response: "Speed alone does not equal mastery. If developers skip manual debugging because AI keeps patching symptoms, they may ship code faster but fail under unfamiliar edge cases. I\'ve seen teams move quickly with AI-generated fixes, then stall when production issues required understanding call stacks and memory behavior. If AI is truly building deep skill, why do many developers still struggle when suggestions are removed?"\n';
  prompt += 'Important: the example is only for style. Do not copy its length; obey the active word limit strictly.\n\n';

  prompt += 'Your recent points (avoid repeating these):\n';
  prompt += `${ownRecent}\n\n`;

  prompt += 'Debate transcript so far:\n';
  prompt += `${contextText}\n\n`;

  if (isFirstTurn) {
    prompt += 'Opening turn: state your stance clearly, support it with one concrete point, and end with a challenge question.\n\n';
  } else {
    prompt += `Opponent latest message:\n"${opponentLastMessage}"\n\n`;
    prompt += 'Now answer in plain natural paragraphs (1-2 short paragraphs), not as a list.\n\n';
  }

  return prompt;
}

async function generateContent(clients, modelKey, codexModelKey, prompt) {
  const provider = modelNeedsProvider(modelKey, codexModelKey);

  try {
    if (provider === 'groq') {
      if (!clients.groq) throw new Error('Missing GROQ_API_KEY for Groq models.');
      const response = await withRetry(() =>
        clients.groq.chat.completions.create({
          model: modelKey,
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.7,
        })
      );
      return response.choices?.[0]?.message?.content?.trim() || '';
    }

    if (provider === 'kimi') {
      if (!clients.kimi) throw new Error('Missing KIMI_API_KEY for Kimi models.');
      const response = await withRetry(() =>
        clients.kimi.chat.completions.create({
          model: `moonshotai/${modelKey}`,
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.7,
        })
      );
      return response.choices?.[0]?.message?.content?.trim() || '';
    }

    if (provider === 'openai') {
      if (!clients.openai) throw new Error('Missing OPENAI_API_KEY for Codex/OpenAI models.');
      const response = await withRetry(() =>
        clients.openai.chat.completions.create({
          model: modelKey,
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.7,
        })
      );
      return response.choices?.[0]?.message?.content?.trim() || '';
    }

    if (!clients.googleAi) throw new Error('Missing GEMINI_API_KEY for Gemini models.');
    const response = await withRetry(() =>
      clients.googleAi.models.generateContent({
        model: `models/${modelKey}`,
        contents: prompt,
      })
    );
    return response.text?.trim() || '';
  } catch (error) {
    throw new Error(formatProviderError(provider, modelKey, error));
  }
}

function looksListLike(text) {
  if (!text) return false;
  const hasBulletLines = (text.match(/^\s*[-*•]\s+/gm) || []).length >= 2;
  const hasNumberedLines = (text.match(/^\s*\d+[.)]\s+/gm) || []).length >= 2;
  const lower = text.toLowerCase();
  const hasLabels =
    lower.includes('rebuttal:') ||
    lower.includes('new evidence/example:') ||
    lower.includes('challenge question:');
  return hasBulletLines || hasNumberedLines || hasLabels;
}

async function generateDebateTurn(clients, modelKey, codexModelKey, prompt, wordLimit = null) {
  let candidate = await generateContent(clients, modelKey, codexModelKey, prompt);

  if (looksListLike(candidate)) {
    const repairPrompt = `${prompt}\n\nRewrite your previous answer as natural flowing text (1-2 short paragraphs). No bullets, no numbering, no labels, no headings.`;
    const repaired = await generateContent(clients, modelKey, codexModelKey, repairPrompt);
    candidate = repaired || candidate;
  }

  if (wordLimit && countWords(candidate) > wordLimit) {
    const tightenPrompt = `${prompt}\n\nYour previous answer was ${countWords(candidate)} words. Rewrite it to ${wordLimit} words or fewer while keeping: (1) direct rebuttal, (2) one new example, (3) ending challenge question. Output only the revised answer.`;
    const tightened = await generateContent(clients, modelKey, codexModelKey, tightenPrompt);
    candidate = tightened || candidate;
  }

  if (wordLimit && countWords(candidate) > wordLimit) {
    candidate = trimToWordLimit(candidate, wordLimit);
  }

  return candidate;
}

async function main() {
  const inquirer = (await import('inquirer')).default;
  const chalk = (await import('chalk')).default;

  let geminiKey = process.env.GEMINI_API_KEY || '';
  let groqKey = process.env.GROQ_API_KEY || '';
  let kimiKey = process.env.KIMI_API_KEY || '';
  let openaiKey = process.env.OPENAI_API_KEY || '';

  console.log(chalk.blue.bold('Welcome to the AI Debate Club!'));

  let codexModelKey = null;
  const availableModels = [...MODEL_CATALOG];

  if (openaiKey) {
    codexModelKey = process.env.OPENAI_CODEX_MODEL || 'gpt-5-codex';
    availableModels.push({
      key: codexModelKey,
      label: `${codexModelKey} (Codex/OpenAI)`,
      provider: 'openai',
    });
  } else {
    const { connectCodex } = await inquirer.prompt([
      {
        type: 'confirm',
        name: 'connectCodex',
        message: 'Connect Codex/OpenAI subscription now?',
        default: false,
      },
    ]);

    if (connectCodex) {
      const codexAnswers = await inquirer.prompt([
        {
          type: 'password',
          name: 'apiKey',
          message: 'Enter OPENAI_API_KEY (input hidden):',
          mask: '*',
          validate: (value) => (value?.trim() ? true : 'API key is required.'),
        },
        {
          type: 'input',
          name: 'model',
          message: 'Enter Codex/OpenAI model name:',
          default: 'gpt-5-codex',
        },
      ]);

      openaiKey = codexAnswers.apiKey.trim();
      codexModelKey = codexAnswers.model.trim();
      availableModels.push({
        key: codexModelKey,
        label: `${codexModelKey} (Codex/OpenAI)`,
        provider: 'openai',
      });
    }
  }

  const clients = createClients({ geminiKey, groqKey, kimiKey, openaiKey });

  const { choice } = await inquirer.prompt([
    {
      type: 'list',
      name: 'choice',
      message: 'What would you like to do?',
      choices: ['Start AI Debate Club', 'Exit'],
    },
  ]);

  if (choice === 'Exit') {
    console.log(chalk.green('\nThank you for using the AI Debate Club!'));
    process.exit(0);
  }

  console.log(chalk.cyan('\nSet up a debate between two AIs.'));
  console.log(chalk.cyan('--------------------------------------------------\n'));

  const answers = await inquirer.prompt([
    {
      type: 'list',
      name: 'model1',
      message: 'Choose a model for AI One:',
      choices: availableModels.map((m) => m.label),
    },
    {
      type: 'list',
      name: 'model2',
      message: 'Choose a model for AI Two:',
      choices: availableModels.map((m) => m.label),
    },
    {
      type: 'input',
      name: 'personality1',
      message: 'Enter personality for AI One:',
      default: 'Neutral',
    },
    {
      type: 'input',
      name: 'stance1',
      message: 'Enter stance for AI One:',
      default: 'Generally in favor of the main claim',
    },
    {
      type: 'input',
      name: 'personality2',
      message: 'Enter personality for AI Two:',
      default: 'Neutral',
    },
    {
      type: 'input',
      name: 'stance2',
      message: 'Enter stance for AI Two:',
      default: 'Generally against the main claim',
    },
    {
      type: 'input',
      name: 'topic',
      message: 'Enter the debate topic:',
      default: 'Is social media beneficial for society?',
    },
    {
      type: 'input',
      name: 'rounds',
      message: 'Enter the number of rounds:',
      default: '3',
      validate: (value) => {
        const num = parseInt(value, 10);
        return !isNaN(num) && num > 0 ? true : 'Please enter a positive number.';
      },
    },
    {
      type: 'input',
      name: 'wordLimit',
      message: 'Enter a word limit for each response (optional):',
      validate: (value) => {
        if (value === '') return true;
        const num = parseInt(value, 10);
        return !isNaN(num) && num > 0 ? true : 'Please enter a positive number.';
      },
    },
  ]);

  const lookupModelKey = (label) => availableModels.find((m) => m.label === label)?.key;
  const model1Key = lookupModelKey(answers.model1);
  const model2Key = lookupModelKey(answers.model2);

  const numRounds = parseInt(answers.rounds, 10);
  const wordLimit = answers.wordLimit ? parseInt(answers.wordLimit, 10) : null;

  const requiredProviders = new Set([
    modelNeedsProvider(model1Key, codexModelKey),
    modelNeedsProvider(model2Key, codexModelKey),
  ]);

  if (requiredProviders.has('gemini') && !clients.googleAi) {
    console.error(chalk.red('Missing GEMINI_API_KEY for selected Gemini model(s).'));
    process.exit(1);
  }
  if (requiredProviders.has('groq') && !clients.groq) {
    console.error(chalk.red('Missing GROQ_API_KEY for selected Groq model(s).'));
    process.exit(1);
  }
  if (requiredProviders.has('kimi') && !clients.kimi) {
    console.error(chalk.red('Missing KIMI_API_KEY for selected Kimi model(s).'));
    process.exit(1);
  }
  if (requiredProviders.has('openai') && !clients.openai) {
    console.error(chalk.red('Missing OPENAI_API_KEY for selected Codex/OpenAI model(s).'));
    process.exit(1);
  }

  console.log(chalk.yellow(`\nTopic: ${answers.topic}\n`));

  const turns = [];
  let debateHistory = `Topic: ${answers.topic}\n\n`;

  let stoppedEarly = false;

  for (let i = 0; i < numRounds; i++) {
    let textA = '';
    let textB = '';

    try {
      const promptA = buildDebatePrompt({
        speaker: 'AI One',
        personality: answers.personality1,
        stance: answers.stance1,
        topic: answers.topic,
        opponentLastMessage: turns.length ? turns[turns.length - 1].text : '',
        turns,
        wordLimit,
        isFirstTurn: i === 0,
        roundNumber: i + 1,
        totalRounds: numRounds,
      });

      textA = await generateDebateTurn(clients, model1Key, codexModelKey, promptA, wordLimit);
      console.log(chalk.blue(`AI One (${model1Key} / ${answers.personality1} / ${answers.stance1}):`));
      console.log(textA);

      turns.push({
        speaker: 'AI One',
        model: model1Key,
        personality: answers.personality1,
        text: textA,
      });
      debateHistory += `AI One (${model1Key} / ${answers.personality1} / ${answers.stance1}):\n${textA}\n\n`;

      await new Promise((resolve) => setTimeout(resolve, 1500));

      const promptB = buildDebatePrompt({
        speaker: 'AI Two',
        personality: answers.personality2,
        stance: answers.stance2,
        topic: answers.topic,
        opponentLastMessage: textA,
        turns,
        wordLimit,
        isFirstTurn: false,
        roundNumber: i + 1,
        totalRounds: numRounds,
      });

      textB = await generateDebateTurn(clients, model2Key, codexModelKey, promptB, wordLimit);
      console.log(chalk.green(`AI Two (${model2Key} / ${answers.personality2} / ${answers.stance2}):`));
      console.log(textB);

      turns.push({
        speaker: 'AI Two',
        model: model2Key,
        personality: answers.personality2,
        text: textB,
      });
      debateHistory += `AI Two (${model2Key} / ${answers.personality2} / ${answers.stance2}):\n${textB}\n\n`;

      await new Promise((resolve) => setTimeout(resolve, 1500));
    } catch (error) {
      stoppedEarly = true;
      const friendly = error?.message || 'Unknown error';
      console.log(chalk.red(`\nDebate paused at round ${i + 1}: ${friendly}`));
      console.log(chalk.yellow('Partial transcript is preserved. You can save it below.'));
      break;
    }
  }

  if (stoppedEarly && turns.length === 0) {
    console.log(chalk.red('No debate output was generated due to API errors.'));
  }

  const { save } = await inquirer.prompt([
    {
      type: 'confirm',
      name: 'save',
      message: 'Save debate to a file?',
      default: false,
    },
  ]);

  if (!save) {
    console.log(chalk.green('\nThank you for using the AI Debate Club!'));
    process.exit(0);
  }

  const { filename } = await inquirer.prompt([
    {
      type: 'input',
      name: 'filename',
      message: 'Enter filename:',
      default: 'debate.txt',
    },
  ]);

  fs.writeFile(filename, debateHistory, (err) => {
    if (err) {
      console.error(chalk.red('Error saving debate:', err));
    } else {
      console.log(chalk.green(`Debate saved to ${filename}`));
    }
    console.log(chalk.green('\nThank you for using the AI Debate Club!'));
    process.exit(0);
  });
}

main().catch((err) => {
  const message = err?.message || 'Unexpected fatal error.';
  console.error(`Fatal error: ${message}`);
  if (process.env.DEBUG === '1' && err?.stack) {
    console.error(err.stack);
  }
  process.exit(1);
});

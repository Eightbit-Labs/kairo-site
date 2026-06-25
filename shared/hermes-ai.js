const DEFAULT_MODEL = process.env.AI_MODEL || 'gemini-2.0-flash';
const DEFAULT_MAX_RETRIES = 4;
const DEFAULT_RETRY_DELAY_MS = 1500;
const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function getFetch() {
  if (typeof globalThis.fetch === 'function') {
    return globalThis.fetch.bind(globalThis);
  }
  const nodeFetch = require('node-fetch');
  return nodeFetch.default || nodeFetch;
}

function isRetryableApiError(status, data, error) {
  if (status === 429 || status === 503) return true;
  const code = data?.error?.code || data?.code || error?.code;
  const type = data?.error?.type || data?.type || error?.type;
  return code === 'queue_exceeded' || type === 'too_many_requests_error';
}

// Native Gemini API — key passed as query param, no Bearer token needed
async function callGeminiNative(fetch, { apiKey, model, systemPrompt, prompt }) {
  const url = `${GEMINI_BASE_URL}/${model}:generateContent?key=${apiKey}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }]
    })
  });
  const raw = await res.text();
  let data;
  try { data = JSON.parse(raw); } catch {
    throw new Error(`Failed to parse Gemini response. Raw: ${raw.slice(0, 500)}`);
  }
  return { res, data };
}

// OpenAI-compatible API — used for Groq, OpenRouter, etc.
async function callOpenAICompat(fetch, { apiKey, apiUrl, model, systemPrompt, prompt }) {
  const res = await fetch(apiUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: prompt }
      ],
      stream: false
    })
  });
  const raw = await res.text();
  let data;
  try { data = JSON.parse(raw); } catch {
    throw new Error(`Failed to parse AI response. Raw: ${raw.slice(0, 500)}`);
  }
  return { res, data };
}

const _startupApiUrl = process.env.AI_API_URL || '';
const _startupUseGemini = !_startupApiUrl || _startupApiUrl.includes('googleapis.com');
const _startupKey = process.env.AI_API_KEY || '';
console.log(`[HermesAI] Provider: ${_startupUseGemini ? 'Gemini native' : _startupApiUrl}`);
console.log(`[HermesAI] Model: ${DEFAULT_MODEL}`);
console.log(`[HermesAI] Key set: ${_startupKey ? 'yes (' + _startupKey.slice(0, 6) + '...)' : 'NO'}`);

async function callChatCompletion({
  apiKey,
  prompt,
  systemPrompt,
  model = DEFAULT_MODEL,
  maxRetries = DEFAULT_MAX_RETRIES,
  retryDelayMs = DEFAULT_RETRY_DELAY_MS
}) {
  if (!apiKey) return '[AI API key not set]';

  const fetch = getFetch();

  let lastError = null;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      let res, data;
      if (_startupUseGemini) {
        ({ res, data } = await callGeminiNative(fetch, { apiKey, model, systemPrompt, prompt }));
      } else {
        ({ res, data } = await callOpenAICompat(fetch, { apiKey, apiUrl: _startupApiUrl, model, systemPrompt, prompt }));
      }

      const retryable = isRetryableApiError(res.status, data);
      if (!res.ok) {
        const errorMsg = data?.error?.message || data?.error || res.statusText;
        console.error(`[HermesAI] HTTP ${res.status} from AI API: ${errorMsg}`);
        const error = new Error(errorMsg);
        error.status = res.status;
        error.code = data?.error?.code || data?.code;
        error.retryable = retryable;
        error.retryAfterMs = data?.error?.metadata?.retry_after_seconds
          ? Math.ceil(data.error.metadata.retry_after_seconds) * 1000 + 1000
          : null;
        throw error;
      }

      // Parse response — native Gemini vs OpenAI-compatible format
      const content = _startupUseGemini
        ? data?.candidates?.[0]?.content?.parts?.[0]?.text || null
        : data?.choices?.[0]?.message?.content || null;

      if (!content) throw new Error(`No content in AI response: ${JSON.stringify(data).slice(0, 300)}`);
      return content;
    } catch (error) {
      lastError = error;
      const retryable = error?.retryable || isRetryableApiError(error?.status, null, error);
      if (!retryable || attempt === maxRetries) break;
      const waitMs = error.retryAfterMs ?? (error.status === 429 ? 20000 : retryDelayMs * attempt);
      console.warn(`AI attempt ${attempt}/${maxRetries} failed; retrying in ${waitMs}ms: ${error.message}`);
      await sleep(waitMs);
    }
  }

  const retryable = lastError?.retryable || isRetryableApiError(lastError?.status, null, lastError);
  const finalError = new Error(retryable ? 'The AI service is busy right now. Please try again in a moment.' : (lastError?.message || 'AI request failed'));
  finalError.cause = lastError;
  finalError.retryable = retryable;
  throw finalError;
}

module.exports = { callChatCompletion };

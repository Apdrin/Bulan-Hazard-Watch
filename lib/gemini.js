export class GeminiApiError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.name = 'GeminiApiError';
    this.status = status;
  }
}

export async function generateGeminiText({ systemInstruction, prompt, maxOutputTokens = 180 }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new GeminiApiError('GEMINI_API_KEY is not configured on the server.', 503);

  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  let response;
  try {
    response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens },
        }),
        signal: AbortSignal.timeout(25000),
        cache: 'no-store',
      }
    );
  } catch (error) {
    if (error.name === 'TimeoutError') {
      throw new GeminiApiError('Gemini took too long to respond.', 504);
    }
    throw new GeminiApiError('Could not connect to the Gemini API.', 502);
  }

  let result;
  try {
    result = await response.json();
  } catch {
    throw new GeminiApiError('Gemini returned an invalid response.');
  }
  if (!response.ok) {
    const message = result.error?.message || `Gemini API request failed (${response.status}).`;
    throw new GeminiApiError(message, response.status === 429 ? 429 : 502);
  }

  const text = result.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('').trim();
  if (!text) throw new GeminiApiError('Gemini could not produce a text response.');
  return text;
}

import { gatedInvoke } from '@/lib/appPass';

// Checks run through the app's own domain (same-origin), not a third-party
// API host, so a network that blocks or throttles that host can never break a
// scan. Every call carries the short-lived pass the scanner now requires.
// A dropped connection is retried once before it surfaces as an error.
export async function analyzeContent(payload) {
  let lastError = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return await gatedInvoke('analyzeContent', payload);
    } catch (err) {
      lastError = err;
      // A real answer from the server (400/500 with a body) is not retried.
      if (err?.response) break;
      if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 800));
    }
  }
  if (!lastError?.response) {
    throw new Error("Couldn't reach the server. Check your connection and try again.");
  }
  // The server's own sentence is what the visitor can act on ("try again in a
  // minute", "sign in to check HTML"), so it is what gets shown.
  const serverMessage = lastError.response?.data?.error;
  if (serverMessage) throw new Error(serverMessage);
  throw lastError;
}
// src/utils/plainError.js
// When the server refuses something for a reason the person can act on
// ("A lead with this phone number already exists"), show that reason.
// Otherwise show our own plain sentence. Technical text is never shown.
const TECHNICAL = /[{}<>_$]|Error:|Cast to|ObjectId|validation failed|E11000|duplicate key|\bat \w+\.|undefined|null\b|Internal Server/i;

export const serverReason = (error, fallback) => {
  const status = error?.response?.status;
  const message = error?.response?.data?.message;
  if (status >= 400 && status < 500 && status !== 401 && typeof message === 'string') {
    const text = message.trim();
    if (text.length >= 8 && text.length <= 160 && /\s/.test(text) && !TECHNICAL.test(text)) return text;
  }
  return fallback;
};

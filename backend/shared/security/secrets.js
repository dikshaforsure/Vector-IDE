// Finds API keys and passwords, so they are never sent to the AI or published by accident.
const PATTERNS = [
    /\bsk-[A-Za-z0-9_-]{20,}/g,
    /\b[sr]k_(?:live|test)_[A-Za-z0-9]{16,}/g,
    /\bwhsec_[A-Za-z0-9]{16,}/g,
    /\bAKIA[0-9A-Z]{16}\b/g,
    /\bAIza[0-9A-Za-z_-]{35}/g,
    /\bgh[pousr]_[A-Za-z0-9]{30,}/g,
    /\bgithub_pat_[A-Za-z0-9_]{30,}/g,
    /\bxox[abprs]-[A-Za-z0-9-]{10,}/g,
    /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
    /\b(?:mongodb(?:\+srv)?|postgres(?:ql)?|mysql|redis):\/\/[^\s:/@"'`]+:[^\s@"'`]+@/g,
]
const FIREBASE_KEY = /^AIza/

export const HIDDEN = "[HIDDEN_SECRET]"

export const hideSecrets = (text) => PATTERNS.reduce((result, pattern) => result.replace(pattern, HIDDEN), String(text ?? ""))

// Firebase web keys are meant to be public, so a Firebase config may be published.
export const hasSecret = (text) => PATTERNS.some((pattern) =>
    (String(text ?? "").match(pattern) || []).some((match) => !(FIREBASE_KEY.test(match) && text.includes("firebaseapp.com"))))

export const isSecretFile = (name) => /^\.env($|\.)/i.test(name) || /\.(pem|key|p12|pfx)$/i.test(name)

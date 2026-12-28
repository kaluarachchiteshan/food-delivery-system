// localStorage can be blocked or full (private windows, strict settings).
// The site keeps working without it; it just forgets between visits.
export const readStored = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};

export const store = (key, value) => {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ }
};

export const readText = (key) => {
  try { return localStorage.getItem(key); } catch { return null; }
};

export const storeText = (key, value) => {
  try { localStorage.setItem(key, value); } catch { /* storage unavailable */ }
};

export const forget = (...keys) => {
  try { keys.forEach((key) => localStorage.removeItem(key)); } catch { /* storage unavailable */ }
};

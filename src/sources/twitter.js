// src/sources/twitter.js
// X/Twitter source — architecturally present but NOT implemented. Reading a user's
// timeline requires a paid X API tier (~$200/mo) or fragile scraping; enable only
// after wiring a real client here. Controlled by the ENABLE_TWITTER env flag.
async function fetchPosts({ enabled = process.env.ENABLE_TWITTER === 'true' } = {}) {
  if (!enabled) return [];
  console.warn('ENABLE_TWITTER=true but the X/Twitter adapter is not wired — returning no posts.');
  return [];
}

module.exports = { fetchPosts };

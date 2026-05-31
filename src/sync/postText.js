// src/sync/postText.js
// Decide whether a post has displayable human text. Empty/whitespace, link-only
// text (a bare URL, e.g. a ReTruth rendered as a link), or a "RT: <link>" reblog
// with no inline text is treated as "no text": stored as the NO_TEXT sentinel so
// it is hidden from the feed and never analyzed by the LLM. A ReTruth that DOES
// carry inline text (e.g. "RT @user <reblogged text>") is kept.
const NO_TEXT = '[média sans texte]';

function isLinkOnly(text) {
  const cleaned = (text || '')
    .replace(/(https?:\/\/)\s+/gi, '$1') // repair Mastodon "https:// domain" span split
    .replace(/https?:\/\/\S+/gi, ' ')    // drop URLs (keep word boundaries)
    .replace(/\bRT\b:?/gi, ' ')          // drop a leading/standalone "RT" / "RT:" reblog marker
    .replace(/[🔁↪]/g, ' ');             // drop reblog/quote emoji markers
  // Mastodon splits long URLs across spans, leaving path fragments like
  // "users/Spiritua" or "lStreetfighter/statuses/123"; drop any token with a slash.
  const remaining = cleaned.split(/\s+/).filter((tok) => tok && !tok.includes('/')).join('');
  return remaining.length === 0;
}

function displayableText(text) {
  return isLinkOnly(text) ? NO_TEXT : text;
}

module.exports = { NO_TEXT, isLinkOnly, displayableText };

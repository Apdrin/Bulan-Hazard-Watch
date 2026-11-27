// Small dependency-free parser for RSS 2.0 and Atom feeds.
// Returns [{ title, link, summary, published }] where published is a Date or null.

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

export function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity) => {
    if (entity[0] === '#') {
      const code =
        entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
      try {
        return String.fromCodePoint(code);
      } catch {
        return match;
      }
    }
    const value = ENTITIES[entity.toLowerCase()];
    return value === undefined ? match : value;
  });
}

// Text inside a tag, or null when the tag is missing.
function tagContent(block, name) {
  const re = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i');
  const match = block.match(re);
  return match ? match[1] : null;
}

// Removes CDATA wrapping or decodes entities so we are left with the real text.
function unwrap(raw) {
  if (raw == null) return '';
  const cdata = raw.match(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/);
  return cdata ? cdata[1] : decodeEntities(raw);
}

function toPlainText(raw) {
  return decodeEntities(unwrap(raw).replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,;:!?])/g, '$1')
    .trim();
}

function getLink(block) {
  // RSS: <link>https://example.com/story</link>
  const rss = block.match(/<link(?:\s[^>]*)?>\s*(?:<!\[CDATA\[\s*)?(https?:\/\/[^<\]\s]+)/i);
  if (rss) return decodeEntities(rss[1]);

  // Atom: <link rel="alternate" href="https://example.com/story"/>
  let fallback = null;
  for (const m of block.matchAll(/<link\b([^>]*?)\/?>/gi)) {
    const href = /href\s*=\s*["']([^"']+)["']/i.exec(m[1])?.[1];
    if (!href) continue;
    const rel = /rel\s*=\s*["']([^"']+)["']/i.exec(m[1])?.[1];
    if (!rel || rel === 'alternate') return decodeEntities(href);
    if (!fallback) fallback = decodeEntities(href);
  }
  if (fallback) return fallback;

  // Last resort: a guid that is a URL.
  const guid = toPlainText(tagContent(block, 'guid'));
  return /^https?:\/\//i.test(guid) ? guid : null;
}

function getDate(block) {
  for (const name of ['pubDate', 'published', 'updated', 'dc:date']) {
    const raw = tagContent(block, name);
    if (raw) {
      const date = new Date(toPlainText(raw));
      if (!Number.isNaN(date.getTime())) return date;
    }
  }
  return null;
}

export function parseFeed(xml) {
  const blocks = String(xml).match(/<(item|entry)\b[\s\S]*?<\/\1>/gi) || [];
  return blocks.map((block) => {
    const summaryRaw =
      tagContent(block, 'description') ??
      tagContent(block, 'summary') ??
      tagContent(block, 'content:encoded') ??
      tagContent(block, 'content');
    return {
      title: toPlainText(tagContent(block, 'title')),
      link: getLink(block),
      summary: toPlainText(summaryRaw).slice(0, 300),
      published: getDate(block),
    };
  });
}

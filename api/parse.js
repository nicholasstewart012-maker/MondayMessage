const cheerio = require('cheerio');

export default async function handler(req, res) {
  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-api-key');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  // API key auth
  const apiKey = req.headers['x-api-key'];
  if (apiKey !== process.env.PARSER_API_KEY) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const { htmlBody } = req.body;
    if (!htmlBody) return res.status(400).json({ error: 'htmlBody is required' });

    const result = parseEmail(htmlBody);
    return res.status(200).json(result);

  } catch (err) {
    console.error('Parse error:', err);
    return res.status(500).json({ error: 'Parse failed', details: err.message });
  }
}

function parseEmail(html) {
  const $ = cheerio.load(html);
  const result = {
    quoteText: '',
    quoteAuthor: '',
    reflectionHeader: '',
    ceoMessage: '',
    coreBehaviorText: '',
    coreBehaviorLink: '',
    parsedAt: new Date().toISOString()
  };

  // Collect all paragraph text nodes in order for sequential parsing
  const paragraphs = [];
  $('p, td').each((i, el) => {
    const text = $(el).text().trim();
    if (text && text.length > 1) {
      paragraphs.push({
        text,
        html: $(el).html(),
        el
      });
    }
  });

  for (let i = 0; i < paragraphs.length; i++) {
    const { text, el } = paragraphs[i];

    // Quote: starts with " or " and ends with " or "
    if (!result.quoteText && (text.startsWith('"') || text.startsWith('\u201c') || text.startsWith('"'))) {
      // Strip leading/trailing quote characters
      result.quoteText = text.replace(/^["\u201c"]+/, '').replace(/["\u201d"]+\s*$/, '').trim();
      // Remove trailing author if on same line e.g. "Quote." -Author
      const dashIdx = result.quoteText.lastIndexOf(' -');
      if (dashIdx > result.quoteText.length * 0.7) {
        result.quoteAuthor = result.quoteText.substring(dashIdx + 2).trim();
        result.quoteText = result.quoteText.substring(0, dashIdx).trim();
      }
      continue;
    }

    // Quote author: starts with - and comes right after quote
    if (result.quoteText && !result.quoteAuthor && text.startsWith('-')) {
      result.quoteAuthor = text.substring(1).trim();
      continue;
    }

    // Reflection header: wrapped in [ ]
    if (!result.reflectionHeader && text.startsWith('[') && text.endsWith(']')) {
      result.reflectionHeader = text;
      continue;
    }

    // CEO Message: long paragraph after reflection header, before Core Behavior
    if (result.reflectionHeader && !result.ceoMessage && text.length > 80 && !text.startsWith('Core Behavior')) {
      result.ceoMessage = text;
      continue;
    }

    // Core Behavior: starts with "Core Behavior"
    if (!result.coreBehaviorText && text.startsWith('Core Behavior')) {
      result.coreBehaviorText = text;
      // Extract href from the anchor tag within this element
      const $el = $(el);
      const anchor = $el.find('a[href]').first();
      if (anchor.length) {
        result.coreBehaviorLink = anchor.attr('href');
      } else {
        // Check parent for anchor
        const parentAnchor = $el.closest('a[href]');
        if (parentAnchor.length) {
          result.coreBehaviorLink = parentAnchor.attr('href');
        }
      }
      continue;
    }
  }

  return result;
}

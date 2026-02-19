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

  // Parse only <p> tags (not <td> which wraps everything)
  const paragraphs = [];
  $('p').each((i, el) => {
    const text = $(el).text().trim();
    if (text && text.length > 1 && text !== '\u00a0') {
      paragraphs.push({ text, el });
    }
  });

  for (let i = 0; i < paragraphs.length; i++) {
    const { text, el } = paragraphs[i];

    // Quote: starts with " (straight or curly)
    if (!result.quoteText && (
      text.startsWith('"') ||
      text.startsWith('\u201c') ||
      text.startsWith('\u2018') ||
      text.startsWith("'")
    )) {
      result.quoteText = text
        .replace(/^["\u201c\u2018']+/, '')
        .replace(/["\u201d\u2019']+\s*$/, '')
        .trim();
      continue;
    }

    // Quote author: starts with - right after quote
    if (result.quoteText && !result.quoteAuthor && text.startsWith('-')) {
      result.quoteAuthor = text.substring(1).trim();
      continue;
    }

    // Reflection header: wrapped in [ ]
    if (!result.reflectionHeader && text.startsWith('[') && text.endsWith(']')) {
      result.reflectionHeader = text;
      continue;
    }

    // CEO Message: first long paragraph after reflection header
    if (result.reflectionHeader && !result.ceoMessage &&
        text.length > 80 &&
        !text.startsWith('Core Behavior') &&
        !text.startsWith('Click Link')) {
      result.ceoMessage = text;
      continue;
    }

    // Core Behavior: starts with "Core Behavior"
    if (!result.coreBehaviorText && text.startsWith('Core Behavior')) {
      result.coreBehaviorText = text;
      const $el = $(el);
      const anchor = $el.find('a[href]').first();
      if (anchor.length) {
        result.coreBehaviorLink = anchor.attr('href');
      } else {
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

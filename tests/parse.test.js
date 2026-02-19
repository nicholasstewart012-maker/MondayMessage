// Quick test to validate parsing against real email HTML
const cheerio = require('cheerio');

const testHtml = `<html><head></head><body><div class="WordSection1">
<table><tbody><tr><td>
<p class="MsoNormal" align="center"><b><span style="font-size:14.0pt; color:#14467B">"If you love our country, we should also love our countrymen." </span></b></p>
<p class="MsoNormal" align="center"><b><span style="font-size:14.0pt; color:#14467B">-Ronald Reagan</span></b></p>
<p class="MsoNormal" align="center"><span style="font-size:20.0pt; color:#2AA8E0">[REFLECTION]</span></p>
<p class="MsoNormal" align="center"><b><span style="font-size:14.0pt; color:#14467B">We hope you enjoyed a restful President's Day. As we strive to be the dominant financial institution in the Southeast, let's embrace Ronald Reagan's wisdom and treat each other with the upmost respect. Being intentional means taking decisive action to invest in people and achieve high performance, embodying the belief that loving our country and company requires supporting and uplifting each other as part of One Team.</span></b></p>
<p class="MsoNormal" align="center"><b><span style="font-size:16.0pt; color:#2AA8E0"><a href="https://renasant.sharepoint.com/sites/OrganizationalDevelopment/_layouts/15/stream.aspx?id=test"><span>Core Behavior&#8211; Be Intentional</span></a></span></b></p>
</td></tr></tbody></table>
</div></body></html>`;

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

  const paragraphs = [];
  $('p, td').each((i, el) => {
    const text = $(el).text().trim();
    if (text && text.length > 1) {
      paragraphs.push({ text, el });
    }
  });

  for (let i = 0; i < paragraphs.length; i++) {
    const { text, el } = paragraphs[i];

    if (!result.quoteText && (text.startsWith('"') || text.startsWith('\u201c') || text.startsWith('"'))) {
      result.quoteText = text.replace(/^["\u201c"]+/, '').replace(/["\u201d"]+\s*$/, '').trim();
      const dashIdx = result.quoteText.lastIndexOf(' -');
      if (dashIdx > result.quoteText.length * 0.7) {
        result.quoteAuthor = result.quoteText.substring(dashIdx + 2).trim();
        result.quoteText = result.quoteText.substring(0, dashIdx).trim();
      }
      continue;
    }

    if (result.quoteText && !result.quoteAuthor && text.startsWith('-')) {
      result.quoteAuthor = text.substring(1).trim();
      continue;
    }

    if (!result.reflectionHeader && text.startsWith('[') && text.endsWith(']')) {
      result.reflectionHeader = text;
      continue;
    }

    if (result.reflectionHeader && !result.ceoMessage && text.length > 80 && !text.startsWith('Core Behavior')) {
      result.ceoMessage = text;
      continue;
    }

    if (!result.coreBehaviorText && text.startsWith('Core Behavior')) {
      result.coreBehaviorText = text;
      const $el = $(el);
      const anchor = $el.find('a[href]').first();
      if (anchor.length) {
        result.coreBehaviorLink = anchor.attr('href');
      }
      continue;
    }
  }

  return result;
}

const result = parseEmail(testHtml);
console.log('\n=== PARSE RESULTS ===');
console.log('Quote:', result.quoteText);
console.log('Author:', result.quoteAuthor);
console.log('Reflection:', result.reflectionHeader);
console.log('CEO Message:', result.ceoMessage.substring(0, 80) + '...');
console.log('Core Behavior Text:', result.coreBehaviorText);
console.log('Core Behavior Link:', result.coreBehaviorLink ? result.coreBehaviorLink.substring(0, 60) + '...' : 'MISSING');

const allPassed = result.quoteText && result.quoteAuthor && result.reflectionHeader && result.ceoMessage && result.coreBehaviorText && result.coreBehaviorLink;
console.log('\n' + (allPassed ? '✅ ALL FIELDS PARSED' : '❌ SOME FIELDS MISSING'));

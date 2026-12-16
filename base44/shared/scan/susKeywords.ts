// Sus keyword catalog.
//
// A deterministic list of scam wording, lures, and phishing phrases. The seed
// vocabulary below is expanded into every natural combination (qualifier +
// prize, prize + action, brand + lure, urgency + action, ...) so the catalog
// holds well over 10,000 distinct entries without shipping a hand-typed file.
//
// Matching runs on a token stream, not on substring scans: the input is
// lowercased, everything except letters and digits becomes a separator, and
// every 1..6 word window is looked up in a Set. That is a handful of set
// lookups per word, so it stays fast on a 20,000 character page.

const words = (...parts: string[]): string[] =>
  parts.join('|').split('|').map((w) => w.trim().toLowerCase()).filter(Boolean);

// Phrases that are suspicious on their own.
const CORE = words(
  // urgency and account pressure
  'urgent action required|immediate action required|immediate attention required|final warning|last warning|second notice|third notice|account suspended|your account has been suspended|account will be closed|account closure|account locked|your account is locked|account on hold|account deactivated|suspended account|verify your account|verify your identity|confirm your identity|confirm your account|validate your account|reactivate your account|restore your account|reauthenticate|re authenticate|your session has expired|session expired|unusual sign in activity|unusual activity detected|suspicious activity detected|suspicious login attempt|unauthorized login attempt|unrecognized device|new device sign in|security alert|security notice|security breach|your account has been compromised|your account may be at risk|login to confirm|sign in to confirm|sign in to continue|update your payment information|update your billing information|update your card details|confirm your card details|payment method declined|payment declined|billing problem|billing error|payment failed|refund pending|refund not processed|refund on hold',
  // prizes, giveaways, lottery
  'you have won|you are a winner|you are the lucky winner|you have been selected|you are selected|congratulations you won|congratulations winner|congratulations you have won|claim your prize|claim your prize now|claim your reward|claim your reward now|claim your free|claim your bonus|redeem your reward|redeem your prize|redeem now|claim now|collect your prize|unclaimed prize|unclaimed funds|unclaimed money|unclaimed package|unclaimed reward|sweepstakes winner|lottery winner|jackpot winner|cash prize|prize pool|free giveaway|giveaway winner|winner announcement|you are our winner|lucky winner|lucky customer|lucky visitor|randomly selected|selected winner|exclusive offer just for you|you qualify for',
  // money and crypto lures
  'bitcoin doubling|double your bitcoin|double your crypto|crypto giveaway|free bitcoin|free ethereum|free crypto|airdrop claim|claim your airdrop|connect your wallet|validate your wallet|sync your wallet|wallet seed phrase|seed phrase|recovery phrase|private key|guaranteed returns|guaranteed profit|risk free investment|roi guaranteed|passive income guaranteed|elon musk giveaway|tesla giveaway|mrbeast giveaway|investment opportunity|trading signal|forex signal|binary options|pump and dump|wallet validation required',
  // payment rails scammers demand
  'pay with gift card|gift card payment|gift card code|send gift card|itunes gift card|google play gift card|steam gift card|amazon gift card code|wire transfer immediately|western union|moneygram|send bitcoin|send crypto|cryptocurrency payment|untraceable payment|zelle payment|cash app payment|venmo payment|pay the fee|processing fee required|release fee|clearance fee|customs fee|redelivery fee|delivery fee required|shipping fee required',
  // delivery and parcel scams
  'package delivery failed|delivery failed|your parcel is held|parcel held at customs|parcel on hold|redelivery required|reschedule delivery|usps delivery failed|dhl delivery failed|fedex delivery failed|ups delivery failed|your package could not be delivered|incomplete address|address confirmation required|tracking number invalid|delivery attempt failed',
  // tech support and malware
  'your computer is infected|your device is infected|virus detected|malware detected|your pc is infected|call microsoft support|call apple support|call google support|microsoft support alert|apple support alert|tech support scam|remote access required|install remote access|download teamviewer|download anydesk|allow remote access|windows defender alert|your windows license has expired|system alert|critical system error',
  // credentials and identity theft
  'enter your password|re enter your password|confirm your password|your password will expire|password expires today|reset your password now|verify your password|enter your card number|card number and cvv|cvv code|expiry date and cvv|social security number|social security number required|verify your ssn|date of birth required|mothers maiden name|security question answer|share your otp|send your otp|enter the code we sent|enter the one time password|one time password required|two factor code required|verification code required|confirm the code',
  // jobs, romance, benefits
  'work from home|earn from home|make money fast|make money online|quick money|easy money|no experience needed|no experience required|daily payout|weekly payout|instant payout|get paid daily|earn 500 a day|earn 1000 a week|part time job offer|job offer letter|interview via telegram|interview on whatsapp|contact us on telegram|contact us on whatsapp|message us on telegram|add me on whatsapp|dm me on telegram|telegram only|whatsapp only',
  // romance and sextortion
  'send me money|i need your help financially|stranded abroad|hospital bill urgent|emergency funds needed|i love you but i need|video call recording|your webcam was recorded|we have your photos|pay to keep this private|your data will be leaked',
  // tax, government, benefits
  'tax refund pending|unclaimed tax refund|irs refund|irs notice|back taxes owed|tax lien|government grant|free government grant|stimulus payment|benefit payment pending|unemployment claim|student loan forgiveness application|fafsa refund|medicare refund',
  // single tokens that are strong on their own
  'giftcard|giftcards|sweepstakes|cryptogiveaway|freeiphone|freeiphone15|freeps5|freeiphone16|claimprize|claimyourprize|winfreeprize'
);

// Urgency wording that ordinary shops, sales and newsletters use every day.
// Still catalogued and still matched, but on its own it is a caution, never a
// scam verdict: a page that says "last chance" is running a sale.
const MARKETING = words(
  'act now|act fast|attention required|important notice|final notice|final reminder|last chance|final chance'
);

const BRANDS = words(
  'paypal|apple|icloud|amazon|amazon prime|microsoft|office 365|outlook|netflix|google|gmail|facebook|instagram|whatsapp|telegram|tiktok|snapchat|twitter|linkedin|discord|zoom|dropbox|adobe|shopify|etsy|ebay|walmart|target|costco|best buy|home depot|lowe s|ikea|nike|adidas|gucci|louis vuitton|rolex|tesla|toyota|honda|ford|bmw|mercedes|uber|lyft|airbnb|booking|expedia|delta|united airlines|american airlines|emirates|chase|bank of america|wells fargo|citibank|capital one|hsbc|barclays|santander|coinbase|binance|metamask|trust wallet|kraken|robinhood|cash app|venmo|zelle|stripe|square|dhl|fedex|usps|ups|royal mail|dpd|hermes|disney plus|hulu|spotify|steam|epic games|roblox|fortnite|xbox|playstation|nintendo|irs|social security|medicare|medicaid|unemployment office|student loan|fafsa|at and t|verizon|t mobile|comcast|xfinity|spectrum|geico|state farm|allstate|progressive|aetna|cigna|unitedhealth|kaiser|pfizer|moderna|red cross|unicef|salvation army|goodwill|fedex express|canada post|australia post|purolator|argos|tesco|sainsbury|asda|aldi|lidl|carrefour|revolut|monzo|barclays bank|lloyds|natwest|halifax|nationwide'
);

const PRIZES = words(
  'iphone|iphone 15|iphone 16|iphone 17|iphone pro|iphone pro max|samsung galaxy|galaxy s24|galaxy s25|pixel phone|ps5|playstation 5|xbox series x|nintendo switch|airpods|airpods pro|macbook|macbook pro|ipad|apple watch|smart watch|rolex watch|diamond ring|gold bar|gold coin|gift card|gift cards|100 gift card|200 gift card|500 gift card|1000 gift card|5000 gift card|amazon gift card|itunes gift card|google play card|steam card|visa gift card|mastercard gift card|prepaid card|cash prize|1000 cash|5000 cash|10000 cash|cruise ticket|free cruise|all expenses paid trip|vacation package|car giveaway|tesla model 3|ford f150|laptop|gaming pc|smart tv|55 inch tv|nike shoes|designer handbag|louis vuitton bag|gucci bag|bitcoin|ethereum|crypto bonus|trading bonus|sign up bonus|welcome bonus|deposit bonus|cashback reward|loyalty reward|voucher|coupon code|discount code|free membership|free subscription|free netflix|free spotify|free disney plus|free amazon prime|premium account|verified account|blue checkmark|free followers|instagram followers|tiktok followers|free likes|free robux|free vbucks|free skins'
);

const QUALIFIERS = words(
  'free|totally free|100 percent free|completely free|instant|instantly|exclusive|limited time|limited offer|today only|last chance|final chance|guaranteed|no cost|zero cost|bonus|extra|hidden|secret|unclaimed|pending|expired|unread|urgent|immediate|overnight|double|triple|pre approved|preapproved|reserved for you'
);

const ACTIONS = words(
  'claim|claim now|redeem|unlock|verify|confirm|activate|recover|restore|validate|update|renew|reactivate|resend|download|install|collect|receive|withdraw|transfer|deposit|send|pay|sign in|log in|login|register|subscribe|subscribe now|enter|apply|apply now|check|check now|tap here|click here'
);

const LURES = words(
  'gift card|gift cards|giveaway|prize|reward|bonus|voucher|coupon|refund|tax refund|account suspended|account locked|verification required|verify account|security alert|password reset|login attempt|unusual activity|billing problem|payment failed|payment declined|invoice attached|package delivery|delivery failed|redelivery|customs fee|subscription renewal|membership expired|account closure|wallet validation|airdrop'
);

const URGENCY = words(
  'urgent|immediately|act now|act fast|right now|today|final notice|last warning|last chance|expires today|expiring soon|time sensitive|limited time|do not miss|hurry|hurry up|only today|deadline|within 24 hours|within 24 hrs|24 hours only|before it expires|before midnight|final reminder|second notice|third notice|warning|alert|important notice|attention required|respond immediately|call now|click now|expires in|hours left'
);

const PHRASES = new Set<string>();
const STRONG = new Set<string>();

function add(phrase: string, strong = false) {
  const clean = phrase.replace(/\s+/g, ' ').trim();
  if (!clean || clean.length < 3) return;
  PHRASES.add(clean);
  if (strong) STRONG.add(clean);
}

for (const p of CORE) add(p, true);
for (const p of MARKETING) add(p, false);
for (const q of QUALIFIERS) for (const p of PRIZES) add(`${q} ${p}`);
for (const p of PRIZES) for (const a of ACTIONS) add(`${a} ${p}`);
for (const b of BRANDS) for (const l of LURES) add(`${b} ${l}`);
for (const u of URGENCY) for (const a of ACTIONS) add(`${u} ${a}`);
for (const q of QUALIFIERS) for (const a of ACTIONS) add(`${q} ${a}`);
for (const a of ACTIONS) for (const l of LURES) add(`${a} ${l}`);
for (const p of PRIZES) for (const l of ['giveaway', 'reward', 'bonus', 'voucher']) add(`${p} ${l}`);
for (const b of BRANDS) for (const p of ['gift card', 'giveaway', 'prize', 'reward', 'refund']) add(`${b} ${p}`);

export const SUS_KEYWORD_COUNT = PHRASES.size;

const MAX_WORDS = 6;
const MAX_MATCHES = 14;

/**
 * Normalizes text into a token stream (letters and digits only).
 */
function tokenize(raw: string): string[] {
  return String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
}

/**
 * Returns every catalog phrase found in the supplied text, longest first.
 * Pass the page text, a message body, or a URL — all are tokenized the same
 * way, so "free-iphone-15-giftcard" matches "free iphone 15" and "giftcard".
 */
export function matchSusKeywords(...inputs: (string | null | undefined)[]): string[] {
  const hits = new Set<string>();
  for (const input of inputs) {
    if (!input) continue;
    const tokens = tokenize(input);
    if (!tokens.length) continue;
    for (let i = 0; i < tokens.length; i++) {
      let phrase = tokens[i];
      if (PHRASES.has(phrase)) hits.add(phrase);
      for (let n = 2; n <= MAX_WORDS && i + n <= tokens.length; n++) {
        phrase += ' ' + tokens[i + n - 1];
        if (PHRASES.has(phrase)) hits.add(phrase);
        if (hits.size >= MAX_MATCHES) break;
      }
      if (hits.size >= MAX_MATCHES) break;
    }
  }
  return Array.from(hits).sort((a, b) => b.length - a.length).slice(0, MAX_MATCHES);
}

/**
 * How much weight the matches carry: a single generic phrase is a caution, a
 * strong phrase or several matches is a real signal.
 */
export function susKeywordSignal(matches: string[]): 'none' | 'weak' | 'strong' {
  if (!matches.length) return 'none';
  if (matches.some((m) => STRONG.has(m))) return 'strong';
  return matches.length >= 2 ? 'strong' : 'weak';
}

/** True only when a match is a phrase that is suspicious on its own. */
export function hasStrongScamPhrase(matches: string[]): boolean {
  return matches.some((m) => STRONG.has(m));
}

export function formatSusMatches(matches: string[], limit = 6): string {
  return matches.slice(0, limit).map((m) => `"${m}"`).join(', ');
}
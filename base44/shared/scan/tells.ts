// The tells layer for Sus or Bus.
//
// Two things are checked here, both fully deterministic and both built from
// the observable evidence in the message itself:
//
//   1. GENRES. A genre fires only when every defining signal of a known fraud
//      script is present at once (a failed delivery AND a fee AND an address
//      no courier owns). Single phrases never fire a genre, so a normal email
//      that happens to say "delivery" stays clean.
//   2. TELLS. The manipulation tactics scammers reuse across every genre:
//      a deadline with a loss, an irreversible payment rail, a credential
//      request, a push off email, secrecy, a threat from an authority, a
//      prize, free goods. Predatory tells are counted together, because one
//      is noise and four in one message is a script.
//
// Everything returned here is a finding in the shape the engine scores:
// { title, severity, category, description, simpleDescription, critical }.
// A critical finding is one where the combination itself proves the fraud,
// so the scorer caps the verdict no matter what else the message contains.

import { scanCorpus, foldHomoglyphs } from './normalize.ts';

export type TellFinding = {
  title: string;
  severity: 'good' | 'warning' | 'bad';
  category: string;
  description: string;
  simpleDescription: string;
  critical?: boolean;
};

// Cheap or abuse-prone top-level domains. Context signal only.
export const RISKY_TLDS = [
  'zip', 'mov', 'tk', 'ml', 'ga', 'cf', 'gq', 'top', 'click', 'cam', 'rest',
  'country', 'stream', 'loan', 'work', 'review', 'download', 'racing', 'xyz',
  'lol', 'buzz', 'icu', 'cyou', 'monster', 'quest', 'sbs', 'win', 'bid', 'vip',
  'kim', 'men', 'date', 'party', 'trade', 'science', 'faith', 'gdn', 'wang',
  'ren', 'pw', 'cc', 'ws', 'su', 'bar', 'cfd', 'surf', 'boats', 'christmas', 'degree',
  'rest', 'fit', 'beauty', 'hair', 'skin', 'makeup', 'mom', 'dad', 'kids'
];

// ---------------------------------------------------------------------------
// Domains named inside the text

const BARE_DOMAIN_RE = /\b((?:[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?\.)+(?:[a-z]{2,24}))\b/gi;

/** Every domain the message names, with or without a scheme. */
export function domainsInText(text) {
  const out = [];
  const seen = new Set();
  let m;
  BARE_DOMAIN_RE.lastIndex = 0;
  while ((m = BARE_DOMAIN_RE.exec(String(text || ''))) && out.length < 15) {
    const host = m[1].toLowerCase().replace(/\.$/, '');
    if (seen.has(host)) continue;
    if (/\.(?:pdf|png|jpe?g|gif|webp|svg|txt|docx?|xlsx?|pptx?|html?|csv|json|zip|mp4|mov)$/.test(host)) continue;
    seen.add(host);
    out.push(host);
  }
  return out;
}

export function tldOf(host) {
  return String(host || '').split('.').pop() || '';
}

// Couriers real delivery notices come from, and the brands scammers borrow.
const OFFICIAL_COURIERS = [
  'usps.com', 'usps.gov', 'dhl.com', 'dhl.de', 'dhlparcel.co.uk', 'fedex.com', 'ups.com',
  'tnt.com', 'royalmail.com', 'parcelforce.com', 'dpd.com', 'gls-group.com', 'evri.com',
  'yodel.co.uk', 'auspost.com.au', 'nzpost.co.nz', 'canadapost-postescanada.ca',
  'purolator.com', 'poste.it', 'laposte.fr', 'deutschepost.de', 'postnl.nl', 'anpost.com',
  'correos.es', 'sf-express.com'
];

const COURIER_BRANDS = [
  ['usps', ['usps.com', 'usps.gov']],
  ['dhl', ['dhl.com', 'dhl.de', 'dhlparcel.co.uk']],
  ['fedex', ['fedex.com']],
  ['ups', ['ups.com']],
  ['royal mail', ['royalmail.com']],
  ['auspost', ['auspost.com.au']],
  ['nz post', ['nzpost.co.nz']],
  ['canada post', ['canadapost-postescanada.ca']]
];

// Words bolted onto a domain to make it look like a support desk.
const BAIT_WORDS = /(?:help|support|secure|security|verify|verification|track|tracking|deliver|delivery|parcel|package|shipment|courier|billing|invoice|refund|account|update|confirm|notice|service|redelivery|recovery|appeal|case)/i;

function isOfficialCourier(host) {
  return OFFICIAL_COURIERS.some((d) => host === d || host.endsWith('.' + d));
}

function isOfficialFor(host, domains) {
  return domains.some((d) => host === d || host.endsWith('.' + d));
}

// Names worth impersonating, with the domains that actually belong to them.
const PROTECTED_BRANDS: [string, string[]][] = [
  ['paypal', ['paypal.com']],
  ['apple', ['apple.com', 'icloud.com']],
  ['microsoft', ['microsoft.com', 'live.com', 'outlook.com', 'office.com']],
  ['amazon', ['amazon.com', 'amzn.to']],
  ['google', ['google.com', 'gmail.com', 'youtube.com']],
  ['netflix', ['netflix.com']],
  ['facebook', ['facebook.com', 'fb.com']],
  ['instagram', ['instagram.com']],
  ['whatsapp', ['whatsapp.com']],
  ['coinbase', ['coinbase.com']],
  ['binance', ['binance.com']],
  ['chase', ['chase.com']],
  ['wellsfargo', ['wellsfargo.com']],
  ['venmo', ['venmo.com']],
  ['zelle', ['zellepay.com']],
  ['usps', ['usps.com']],
  ['dhl', ['dhl.com']],
  ['fedex', ['fedex.com']],
  ['linkedin', ['linkedin.com']],
  ['spotify', ['spotify.com']],
  ['roblox', ['roblox.com']],
  ['steam', ['steampowered.com']]
];

// Words bolted onto a brand to make a fake support desk: "paypal-verify.com".
const BRAND_BAIT_SUFFIX = /^(?:secure|security|verify|verification|login|signin|signon|support|help|service|account|accounts|update|confirm|billing|refund|payment|payments|invoice|delivery|track|tracking|official|center|centre|portal|recovery|appeal|case|notice|alert)$/;

/** The letters a host is really made of, with the usual swaps undone:
 *  "paypa1", "paypaI" and "p4ypal" all read as "paypal". */
function brandKey(host) {
  return String(host || '')
    .split('.')[0]
    .toLowerCase()
    .replace(/rn/g, 'm')
    .replace(/0/g, 'o')
    .replace(/1/g, 'l')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/7/g, 't')
    .replace(/[^a-z]/g, '');
}

/** The brand this host pretends to be, or null when it is the real thing. */
function brandImpostor(host) {
  const clean = String(host || '').toLowerCase().replace(/\.$/, '');
  const key = brandKey(clean);
  for (const [brand, official] of PROTECTED_BRANDS) {
    if (isOfficialFor(clean, official)) return null;
    if (key === brand) return brand;
    const rest = key.slice(brand.length);
    if (key.startsWith(brand) && rest && BRAND_BAIT_SUFFIX.test(rest)) return brand;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Context signals shared by several genres

const COURIER_CONTEXT = /\b(?:parcel|package|shipment|consignment|delivery|courier|postal|redelivery|re-delivery|customs|tracking)\b/i;
const PAYMENT_DEMAND = /\bpay\b[^.!?]{0,40}(?:\bfee\b|[$£€]\s?\d|\b\d+(?:[.,]\d{2})?\b)|\b(?:redelivery|re-delivery|delivery|shipping|handling|customs|clearance|release|processing|storage|administration)\s+fee\b|\b(?:payment|fee)\s+(?:is\s+)?(?:required|due|outstanding)\b|\bpay\s+(?:now|here|online|today)\b/i;
const LOSS_DEADLINE = /\b(?:within|in)\s+\d{1,2}\s*(?:hours?|hrs?|days?)\b|\bwill be (?:returned|sent back|discarded|disposed|destroyed|resold|closed|suspended|terminated)\b|\breturn(?:ed)? to sender\b|\bfinal (?:notice|warning)\b/i;
const CREDENTIAL_LURE = /\b(?:verify|confirm|update|re-?enter|validate|restore|unlock)\b[^.!?]{0,30}\b(?:account|identity|password|details|information|billing|payment|card|wallet|profile)\b|\b(?:log ?in|sign ?in|login)\b[^.!?]{0,20}\b(?:below|here|link|now)\b/i;
const IRREVERSIBLE_RAIL = /\b(?:gift ?cards?|bitcoin|btc|usdt|crypto(?:currency)?|zelle|venmo|cash ?app|chime|western union|moneygram|wire transfer|prepaid card|apple pay|google pay|paypal friends)\b/i;
const PERSONAL_DATA = /\b(?:full|complete)\s+name\b|\b(?:home|delivery|postal|shipping|mailing)\s+address\b|\bdate of birth\b|\bssn\b|\bsocial security number\b|\bmother'?s maiden\b|\bcard number\b|\bcvv\b|\bpin\b|\bpassport (?:number|copy|photo)\b|\bdriver'?s licen[cs]e\b/i;
const OFF_CHANNEL = /\b(?:whatsapp|telegram|signal app)\b|\btext (?:me|us|him|her) at\b|\bdm (?:me|us)\b|\bmessage (?:me|us) (?:at|on|via)\b|\bcall (?:this|the following) number\b|\bdo not (?:reply|respond)\b|\bdon'?t reply\b/i;
const SECRECY = /\bdo not (?:tell|inform|discuss|mention)\b|\bkeep (?:this|it) (?:confidential|secret|between us)\b|\bconfidential matter\b|\bdon'?t tell anyone\b/i;
const AUTHORITY_THREAT = /\b(?:irs|hmrc|cra|ato|inland revenue|social security administration|police|fbi|interpol|europol|court|tribunal|customs authority|tax authority|legal action|lawsuit|arrest|warrant|prosecut\w*|garnishee|seiz(?:e|ure))\b/i;
const TINY_FEE = /\b(?:small|nominal|tiny|minor|administrative|administration|processing|release|clearance|redelivery|re-delivery|unlock|activation|verification)\s+fee\b|\bfee of\s?[$£€]?\s?\d/i;
const PRIZE = /\byou(?:'ve| have)? (?:won|been selected|been chosen)\b|\bclaim your (?:prize|reward|winnings|gift)\b|\blottery\b|\bjackpot\b|\bsweepstakes\b|\bcongratulations,? you\b/i;
const FREE_GOODS = /\b(?:free of charge|giving away|give away|given away|giveaway|no cost|complimentary|for free)\b/i;

// ---------------------------------------------------------------------------
// Genres: each needs every defining signal at once

type Genre = {
  id: string;
  label: string;
  all: RegExp[];
  any?: RegExp[];
  severity: 'warning' | 'bad';
  critical?: boolean;
  description: string;
  simpleDescription: string;
};

const GENRES: Genre[] = [
  {
    id: 'parcel_fee',
    label: 'Parcel-fee scam',
    all: [COURIER_CONTEXT, PAYMENT_DEMAND],
    severity: 'bad',
    critical: true,
    description:
      'A parcel that supposedly failed to arrive, a demand for a fee, and a channel that is not the courier: couriers charge postage up front or on their own account page, never through a link in a message. There is no parcel, and the fee is the product.',
    simpleDescription:
      'It says a parcel is stuck, then asks for a small fee. Couriers never charge a fee through a message. There is no parcel; the fee is the scam.'
  },
  {
    id: 'toll_utility',
    label: 'Unpaid bill or toll scam',
    all: [/\b(?:unpaid|outstanding|overdue|past due)\b/i, /\b(?:toll|fine|bill|balance|invoice|charge|fee)\b/i],
    any: [/\b(?:pay|payment|settle|clear)\b/i, /\b(?:avoid|prevent)\b[^.!?]{0,30}\b(?:penalty|late fee|suspension|disconnection)\b/i],
    severity: 'bad',
    description:
      'An unpaid balance is asserted and payment is demanded. Toll, utility and parking notices are the standard bait for this script: the amount is small enough to pay without thinking, and the link collects a full card number.',
    simpleDescription:
      'It claims you owe a small unpaid bill and pushes you to pay it now. Real toll and utility notices arrive by post or in the account you already have, not through a link in a message.'
  },
  {
    id: 'government_threat',
    label: 'Government or legal threat',
    all: [AUTHORITY_THREAT, /\b(?:suspend\w*|arrest\w*|warrant|legal action|lawsuit|penalt\w*|seiz\w*|court date|deport\w*)\b/i],
    severity: 'bad',
    description:
      'An agency or court is invoked together with a threat of arrest, suspension or legal action. No tax office, police force or court opens a case through a link in a message, and none of them ask for payment by gift card, crypto or transfer.',
    simpleDescription:
      'It pretends to be the police, a court or a tax office and threatens you with arrest or legal action. Real agencies write to you by post, and they never ask for payment in a message.'
  },
  {
    id: 'sextortion',
    label: 'Sextortion or blackmail',
    all: [/\b(?:webcam|web ?cam|recording|footage|video|photos?|screenshots?)\b/i, IRREVERSIBLE_RAIL],
    any: [/\b(?:pay|send|transfer|deposit)\b/i, LOSS_DEADLINE],
    severity: 'bad',
    critical: true,
    description:
      'A claim to hold private images or recordings is paired with a demand for an irreversible payment. These messages are sent in bulk by people who hold nothing; the deadline and the wallet address are the only real parts.',
    simpleDescription:
      'It claims to have private photos or video of you and demands payment in crypto. It is sent to thousands of people at once and the footage does not exist. Do not pay and do not reply.'
  },
  {
    id: 'tech_support',
    label: 'Tech support scam',
    all: [/\b(?:virus|infected|malware|trojan|spyware|hacked|compromised|security alert)\b/i, /\b(?:call|phone|technician|support|microsoft|apple|windows|mcafee|norton|antivirus)\b/i],
    any: [/\b(?:immediately|urgent|do not (?:shut|turn off|restart)|within \d+ (?:minutes|hours))\b/i, /\b(?:\+?\d[\d\s().-]{8,}\d)\b/],
    severity: 'bad',
    description:
      'A device infection is asserted together with a phone number or a support channel. No software vendor detects a virus and then asks you to call a number: that call is where remote access and the fake repair bill come from.',
    simpleDescription:
      'It says your device is infected and wants you to call a number. Real security software never asks you to phone in. That call is the scam.'
  },
  {
    id: 'crypto_drainer',
    label: 'Wallet or seed-phrase theft',
    all: [/\b(?:seed phrase|recovery phrase|secret phrase|private key|wallet|airdrop|connect your wallet)\b/i],
    any: [/\b(?:validate|verify|sync|restore|unlock|claim|connect|migrate|upgrade)\b/i],
    severity: 'bad',
    critical: true,
    description:
      'A wallet is asked to be connected, validated or migrated, or a seed or recovery phrase is requested. Anyone holding those words owns the wallet, and no legitimate service ever asks for them. This is how wallets are emptied in a single transaction.',
    simpleDescription:
      'It wants you to connect your crypto wallet or hand over a recovery phrase. Whoever gets that phrase takes everything in the wallet. Never enter it anywhere.'
  },
  {
    id: 'investment',
    label: 'Investment or guaranteed-return scam',
    all: [/\b(?:invest\w*|trading|portfolio|profit\w*|returns?|forex|bitcoin|crypto|stocks?|mining)\b/i, /\b(?:guaranteed|risk[- ]free|assured|\d{2,}\s?%|double your|passive income|no risk)\b/i],
    any: [/\b(?:deposit|fund|top up|wallet|telegram|whatsapp|platform|broker|account manager)\b/i, /\b(?:minimum|starting)\b[^.!?]{0,20}\b[$£€]\s?\d/i],
    severity: 'bad',
    description:
      'A guaranteed or outsized return is promised on an investment, and money is collected through a platform, a wallet or a chat contact. Guaranteed returns do not exist in any regulated market; the "platform" shows a fake balance until withdrawals are blocked.',
    simpleDescription:
      'It promises a guaranteed profit on an investment and wants a deposit. Nobody can guarantee investment returns. The account you see is a screen someone else controls.'
  },
  {
    id: 'refund_overpayment',
    label: 'Refund or overpayment scam',
    all: [/\b(?:refund|reimburse\w*|overpaid|overpayment|accidentally (?:sent|paid)|sent too much)\b/i],
    any: [/\b(?:send back|return the|transfer back|wire back|excess|difference|the extra)\b/i],
    severity: 'bad',
    description:
      'Money is said to have arrived by mistake and part of it is asked back. The original payment is reversed or was never real, so the money the reader sends back is the only real money in the exchange.',
    simpleDescription:
      'It says you were paid too much and asks you to send the difference back. The original payment gets reversed, so you lose whatever you send.'
  },
  {
    id: 'invoice_change',
    label: 'Fake invoice or changed bank details',
    all: [/\b(?:invoice|remittance|bank details|account details|payment details|wire|transfer)\b/i],
    any: [/\b(?:updated|changed|new|corrected|revised)\b[^.!?]{0,25}\b(?:bank|account|payment|remittance)\b/i, /\b(?:urgent|immediately|today|asap|before close of business)\b/i],
    severity: 'bad',
    description:
      'Payment instructions are introduced as new, corrected or urgent. This is business email compromise: the invoice looks like the real supplier, the account number belongs to someone else, and the transfer cannot be recalled.',
    simpleDescription:
      'It sends new bank details for an invoice, or rushes a payment. Always confirm bank details by phoning a number you already have, never one from the message.'
  },
  {
    id: 'job_offer',
    label: 'Fake job or task scam',
    all: [
      /\b(?:job|position|hiring|recruit\w*|employment|work from home|remote (?:work|role|job|position)|part[- ]time|coordinator|assistant)\b/i,
      /\b(?:salary|weekly pay|per hour|per day|per week|earn up to|daily payout|paid weekly)\b|\$\s?\d[\d,.]*\s?(?:\/|per)\s?(?:hr|hour|day|week|month)\b/i
    ],
    any: [/\b(?:no experience|no skills|start immediately|immediate onboarding|whatsapp|telegram|text interview|chat interview|send your (?:id|bank|details)|gift card|equipment|training fee|deposit|send a check)\b/i],
    severity: 'bad',
    description:
      'A paid role is offered with no interview and a chat-app contact, then something is requested: an equipment payment, a training fee, bank details or a "task" deposit. Real employers do not hire through a messenger app or charge to onboard.',
    simpleDescription:
      'It offers easy money for a job and then asks you to pay for training or equipment, or to send bank details. Real employers never charge you to start work.'
  },
  {
    id: 'recruitment_lure',
    label: 'No-experience job lure',
    all: [
      /\b(?:no|without)\s+(?:prior\s+)?experience\b|\banyone can (?:do|join)\b|\bno skills? (?:needed|required)\b/i,
      /\$\s?\d[\d,.]*\s?(?:\/|per|a|each)?\s?(?:day|daily|week|weekly)\b|\b(?:pay|salary|rate|wage)\s+(?:is\s+)?\$?\d[\d,.]*\s*(?:a|per)?\s*(?:day|daily|week|weekly)\b|\bper day\b|\bdaily (?:pay|payout|deposit)\b|\bweekly pay\b/i
    ],
    any: [
      OFF_CHANNEL,
      /\b(?:hiring|interview|onboarding|start (?:today|this week|immediately)|message (?:me|us)|text (?:me|us)|apply (?:now|today) via)\b/i
    ],
    severity: 'bad',
    description:
      'A rate of pay is offered to someone with no experience, and the next step is a message, a chat app or an immediate start. Legitimate employers advertise a role and interview for it; the ones that skip that are collecting a "training" or "equipment" payment, or using the new hire to move stolen money.',
    simpleDescription:
      'It offers a big daily rate to someone with no experience and pushes you to message them to start. Real jobs interview first. This is how fake job and money-mule offers begin.'
  },
  {
    id: 'fake_check_equipment',
    label: 'Fake check for equipment scam',
    all: [
      /\b(?:send|sending|mail|mailing|post|issue|provide|receive)\b[^.!?]{0,40}\b(?:a |the )?(?:check|cheque|money order)\b[^.!?]{0,40}\b(?:to cover|for your)\b|\b(?:check|cheque|money order)\b[^.!?]{0,30}\b(?:to cover|for your)\b/i,
      /\b(?:equipment|laptop|computer|software|home office|workstation|supplies|setup)\b/i
    ],
    severity: 'bad',
    description:
      'A check is promised to cover equipment or software, and the reader is expected to deposit it and pay a "vendor" out of it. The check is counterfeit: the bank reverses it days later, and the money already sent on is gone. This is the standard money-mule opening of employment fraud, and the bank holds the depositor responsible.',
    simpleDescription:
      'It promises to send you a check for equipment, then has you pay a "vendor" from it. The check bounces after you have paid, and the money you sent is gone for good.'
  },
  {
    id: 'remote_access',
    label: 'Remote-access takeover attempt',
    all: [
      /\b(?:anydesk|teamviewer|quick ?support|rustdesk|splashtop|logmein|remote (?:access|desktop|session|control)|screen shar\w*)\b/i,
      /\b(?:install|download|connect|share|grant|allow|open|run|give (?:me|us) access)\b/i
    ],
    severity: 'bad',
    critical: true,
    description:
      'A remote-control tool is introduced and the reader is asked to install it, connect it or share their screen. Once connected the other side sees the display, drives the mouse and can move money inside the banking app that is already open. No bank, tax office, software vendor or employer needs remote control of a customer device, and a genuine support desk refuses it when offered.',
    simpleDescription:
      'It wants you to install a remote-control app or share your screen. Whoever connects that way can see and use your banking app. Real companies never ask for this.'
  },
  {
    id: 'code_readback',
    label: 'One-time code read back to the sender',
    all: [
      /\b(?:one[- ]time (?:code|password|pin)|verification code|security code|confirmation code|otp|\d{4,8}[- ]?digit code)\b/i,
      /\b(?:read|tell|give|share|send|forward|repeat|type|text)\b[^.!?]{0,40}\b(?:me|us|back|over)\b/i
    ],
    severity: 'bad',
    critical: true,
    description:
      'The reader is asked to read a one-time code back to the sender. That code is the second factor on their account: whoever types it completes the login, the password reset or the transfer that generated it. No support agent, bank or delivery company ever needs one, because they are the ones who send it.',
    simpleDescription:
      'It asks you to read back the code your bank or app just sent you. That code lets whoever receives it into your account. Never share it with anyone.'
  },
  {
    id: 'marketplace_overpayment',
    label: 'Marketplace overpayment scam',
    all: [/\b(?:buyer|seller|item|listing|purchase|sold)\b/i, /\b(?:overpaid|paid too much|extra money|refund the difference|shipping agent|movers?)\b/i],
    severity: 'bad',
    description:
      'A buyer claims to have overpaid and asks for the difference back, often through a courier or agent. The incoming payment is reversed after the refund is sent.',
    simpleDescription:
      'A "buyer" says they paid you too much and wants the difference back. Their payment gets reversed and your money is gone.'
  },
  {
    id: 'rental',
    label: 'Rental deposit scam',
    all: [/\b(?:apartment|house|flat|room|rent|lease|landlord|tenant)\b/i, /\b(?:deposit|advance|upfront|first month|application fee|holding fee)\b/i],
    any: [/\b(?:before (?:viewing|you view)|without viewing|keys|out of (?:town|country)|abroad|western union|zelle|gift card|won'?t be able to show)\b/i],
    severity: 'bad',
    description:
      'A deposit is requested before the property can be seen, usually because the owner is abroad or unavailable. The listing is copied from a real one and there is no key at the end of it.',
    simpleDescription:
      'It wants a deposit before you can view the place, because the "owner" is away. Never pay for a home you have not walked through.'
  },
  {
    id: 'charity',
    label: 'Fake charity or disaster appeal',
    all: [/\b(?:donate|donation|charity|fundrais\w*|relief fund|appeal|help (?:us|them|the victims))\b/i, /\b(?:urgent|emergency|disaster|victims?|crisis|dying|starving)\b/i],
    any: [IRREVERSIBLE_RAIL, /\b(?:personal|private)\b[^.!?]{0,20}\b(?:account|wallet|number)\b/i],
    severity: 'bad',
    description:
      'An emergency appeal collects money through gift cards, crypto, a payment app or a personal account. Registered charities take donations through their own published channels, not through a stranger\'s wallet.',
    simpleDescription:
      'It asks for donations to a disaster or a sick person but wants crypto, gift cards or a personal account. Real charities use their own published donation page.'
  },
  {
    id: 'account_closure',
    label: 'Account suspension phishing',
    all: [/\b(?:account|profile|membership|subscription)\b/i, /\b(?:suspended|locked|closed|restricted|deactivated|terminated|disabled|on hold)\b/i],
    any: [CREDENTIAL_LURE, /\b(?:click|link|verify|confirm|update)\b/i],
    severity: 'bad',
    description:
      'An account is said to be locked or about to close, and the reader is pushed to verify or sign in. The link leads to a copy of the login page that sends the password to the sender.',
    simpleDescription:
      'It says your account will be closed unless you sign in through its link. Open the app or type the address yourself instead; the link is a fake login page.'
  },
  {
    id: 'credential_harvest',
    label: 'Credential harvesting',
    all: [CREDENTIAL_LURE, /\b(?:click|link|below|here|immediately|expire\w*|within \d+ (?:hours?|days?))\b/i],
    severity: 'bad',
    description:
      'Account details are requested together with a push to follow a link. Real services ask you to open their app or type their address yourself; a link that asks for a password is the phishing page itself.',
    simpleDescription:
      'It wants you to confirm your account details through a link. That link is a fake copy of the real site, built to capture your password.'
  },
  {
    id: 'unauthorized_charge',
    label: 'Fake unauthorised-charge alert',
    all: [/\b(?:you (?:have|were|'ve) been charged|your (?:card|account|subscription) (?:was|has been|will be) (?:charged|debited|renewed))\b/i],
    any: [/\b(?:did not|didn'?t|unauthori[sz]ed|if you did not)\b/i, /\b(?:call|contact|dispute|cancel)\b/i],
    severity: 'warning',
    description:
      'A charge is announced and the reader is invited to dispute it. The number or link goes to the "refund" desk, which asks for remote access or card details to reverse a charge that never existed.',
    simpleDescription:
      'It announces a charge you did not make and gives you a number to call. Check your real account yourself instead of using the contact details in the message.'
  },
  {
    id: 'romance_pivot',
    label: 'Wrong-number or romance approach',
    all: [/\b(?:wrong number|is this \w+|hello dear|my dear|dear friend|hi dear)\b/i],
    any: [/\b(?:whatsapp|telegram|single|widow\w*|invest\w*|crypto|trading|business|lonely|friendship)\b/i],
    severity: 'warning',
    description:
      'A friendly message to a stranger opens a conversation that is meant to move to a chat app. The relationship is the setup; the request for money or an "investment" comes later.',
    simpleDescription:
      'It is a friendly message from a stranger who wants to chat elsewhere. These conversations usually end in a request for money or crypto.'
  },
  {
    id: 'visa_immigration',
    label: 'Visa or immigration fee scam',
    all: [/\b(?:visa|immigration|green card|residency|work permit|citizenship|passport)\b/i, /\b(?:fee|payment|approved|selected|guaranteed|processing)\b/i],
    any: [/\b(?:pay|deposit|urgent|limited slots|agent|whatsapp|telegram)\b/i],
    severity: 'warning',
    description:
      'An immigration outcome is offered for a fee, often with a guarantee. Only official government portals issue visas, and no agent can guarantee an approval.',
    simpleDescription:
      'It offers a visa or residency for a fee. Governments issue those through their own official websites, and nobody can guarantee an approval.'
  },
  {
    id: 'prize_claim',
    label: 'Prize or giveaway claim',
    all: [PRIZE],
    any: [TINY_FEE, PERSONAL_DATA, IRREVERSIBLE_RAIL, OFF_CHANNEL, LOSS_DEADLINE],
    severity: 'bad',
    description:
      'A prize is claimed together with a condition attached to collecting it: a fee, personal details, an off-channel contact or a deadline. A real prize never costs the winner anything.',
    simpleDescription:
      'It says you won something, but collecting it costs a fee or your personal details. Real prizes are free to claim.'
  },
  {
    id: 'advance_fee_goods',
    label: 'Free goods with a fee attached',
    all: [FREE_GOODS, TINY_FEE],
    severity: 'bad',
    critical: true,
    description:
      'Goods are offered free of charge and an up-front fee is then required to release them. Advance-fee framing is the defining structure of this fraud: the goods do not exist, and the fee is the actual product.',
    simpleDescription:
      'The items are supposedly free, but you have to pay a fee first. The fee is the only real thing here.'
  }
];

// ---------------------------------------------------------------------------
// Tells: the manipulation tactics that recur in every genre. "Predatory"
// tells are the ones that cost the reader money, access or safety.

type Tell = { id: string; label: string; re: RegExp; predatory: boolean };

const TELLS: Tell[] = [
  { id: 'deadline_loss', label: 'a deadline with a loss attached', predatory: true, re: LOSS_DEADLINE },
  { id: 'irreversible', label: 'an irreversible payment rail', predatory: true, re: IRREVERSIBLE_RAIL },
  { id: 'credentials', label: 'a request for account credentials', predatory: true, re: CREDENTIAL_LURE },
  { id: 'personal_data', label: 'a request for personal details', predatory: true, re: PERSONAL_DATA },
  { id: 'off_channel', label: 'a push to a chat app or phone number', predatory: true, re: OFF_CHANNEL },
  { id: 'secrecy', label: 'an instruction to keep it secret', predatory: true, re: SECRECY },
  { id: 'authority', label: 'a threat from an authority', predatory: true, re: AUTHORITY_THREAT },
  { id: 'tiny_fee', label: 'a small fee to unlock something', predatory: true, re: TINY_FEE },
  { id: 'prize', label: 'an unearned prize', predatory: true, re: PRIZE },
  { id: 'free_goods', label: 'free goods', predatory: true, re: FREE_GOODS },
  { id: 'urgency', label: 'urgency', predatory: false, re: /\b(?:urgent\w*|immediately|act now|asap|right away|expires? (?:today|soon)|last chance|final (?:notice|warning))\b/i },
  { id: 'generic_greeting', label: 'a generic greeting', predatory: false, re: /\bdear (?:customer|user|client|member|account holder|sir|madam|candidate)\b/i },
  { id: 'shouting', label: 'shouted or over-punctuated text', predatory: false, re: /[A-Z]{6,}|!{2,}/ },
  { id: 'kindly', label: 'formal "kindly" phrasing', predatory: false, re: /\bkindly\b/i },
  { id: 'shortener', label: 'a shortened link', predatory: false, re: /\b(?:bit\.ly|tinyurl\.com|t\.co|goo\.gl|rb\.gy|cutt\.ly|is\.gd|ow\.ly|shorturl\.at|tiny\.cc)\b/i },
  { id: 'click_here', label: 'a push to click a link', predatory: false, re: /\b(?:click|tap)\s+(?:here|below|the link|this link)\b|\bclick (?:the|this) (?:link|button) below\b/i },
  { id: 'free_mail_sender', label: 'an official claim from a free mailbox', predatory: true, re: /from:\s*[^\n<]*<[^>@\s]+@(?:gmail|googlemail|outlook|hotmail|live|yahoo|aol|proton|protonmail|icloud)\.com>/i },
  { id: 'install_app', label: 'a request to install an app or open a file', predatory: true, re: /\.apk\b|\bsideload\b|\binstall (?:this|our|the) (?:app|application|profile|update)\b|\bdownload (?:this|our) (?:app|file|attachment|installer)\b|\benable (?:unknown sources|developer mode)\b/i }
];

// ---------------------------------------------------------------------------
// The analysis

export function analyzeTells(content: string): TellFinding[] {
  // The same disguise folding the phrase rules use, so a genre cannot be
  // dodged with an invisible character, a lookalike letter or a leet swap.
  const text = scanCorpus(content);
  const findings: TellFinding[] = [];
  if (!text.trim()) return findings;

  const domains = domainsInText(text);
  const paymentDemand = PAYMENT_DEMAND.test(text);
  // A cheap address is only decisive when the message also wants money,
  // credentials or a wallet out of the reader.
  const extracting = paymentDemand || CREDENTIAL_LURE.test(text) || IRREVERSIBLE_RAIL.test(text);
  const riskyDomains = domains.filter((h) => RISKY_TLDS.indexOf(tldOf(h)) !== -1);
  const baitDomains = domains.filter((h) => {
    const name = h.split('.').slice(0, -1).join('.');
    return name.indexOf('-') !== -1 && BAIT_WORDS.test(name);
  });

  // --- the address itself ---
  if (riskyDomains.length > 0) {
    findings.push({
      title: 'Message points to a domain with a risky ending',
      severity: extracting ? 'bad' : 'warning',
      category: 'email',
      description: `The message names ${riskyDomains.join(', ')}. Endings like .${tldOf(riskyDomains[0])} cost almost nothing to register and are heavily over-represented in fraud, so whoever is behind that address answers to no one.`,
      simpleDescription: `The address it sends you to (${riskyDomains[0]}) uses a cheap ending scammers buy by the thousand. Do not pay or sign in there.`
    });
  }

  if (baitDomains.length > 0) {
    findings.push({
      title: 'Address built from bait words',
      severity: extracting ? 'bad' : 'warning',
      category: 'email',
      description: `${baitDomains.join(', ')} is assembled from words like "help", "support" or "tracking" that no real company owns as a domain. Genuine businesses write from their own name, not from a phrase describing what the reader wants to hear.`,
      simpleDescription: `The address (${baitDomains[0]}) is built from words like "help" or "parcel" to sound official. Real companies do not own addresses like that.`
    });
  }

  // A courier is named, but every address belongs to someone else.
  for (const [brand, official] of COURIER_BRANDS) {
    if (!new RegExp('\\b' + brand + '\\b', 'i').test(text)) continue;
    const impostors = domains.filter((h) => !isOfficialFor(h, official));
    if (impostors.length === 0) continue;
    findings.push({
      title: `Message imitates ${brand.toUpperCase()} from a domain it does not own`,
      severity: paymentDemand || LOSS_DEADLINE.test(text) ? 'bad' : 'warning',
      category: 'email',
      description: `The message presents itself as ${brand} business, but the only address it gives is ${impostors.join(', ')}, which is not one of the official ${brand} domains (${official.join(', ')}).`,
      simpleDescription: `It pretends to be from ${brand.toUpperCase()} but sends you to ${impostors[0]}, which is not ${brand.toUpperCase()}'s website.`
    });
    break;
  }

  // A familiar name spelled on a domain that is not its own, including names
  // built from letters of another alphabet: "paypa1.com", "paypal-verify.com",
  // "аpple.com" with a Cyrillic а.
  const impostor = domains.find((h) => brandImpostor(h));
  const mixedAlphabet = (String(content || '').match(/[^\s<>"'()\[\],;]+/g) || [])
    .filter((tok) => /[^\x00-\x7F]/.test(tok) && /\.[a-z]{2,}/i.test(foldHomoglyphs(tok)))
    .map((tok) => ({ host: tok.split('/')[0], brand: brandImpostor(foldHomoglyphs(tok)) }))
    .filter((x) => x.brand)[0];
  const brandHit = impostor
    ? { host: impostor, brand: brandImpostor(impostor), mixed: false }
    : mixedAlphabet
      ? { ...mixedAlphabet, mixed: true }
      : null;
  if (brandHit) {
    findings.push({
      title: `Domain dressed up as ${brandHit.brand}`,
      // Letters borrowed from another alphabet have no innocent use in a
      // domain, so that case is always decisive.
      severity: brandHit.mixed || extracting ? 'bad' : 'warning',
      category: 'email',
      description: `The message names "${brandHit.host}", which reads as ${brandHit.brand} but is not a ${brandHit.brand} domain. Addresses like this are registered by the thousand to collect passwords on a page copied from the real login.`,
      simpleDescription: `The address "${brandHit.host}" is dressed up to look like ${brandHit.brand}, but it is not ${brandHit.brand}. Never sign in there.`
    });
  }

  // Parcel fee: the courier context AND a payment demand AND an address no
  // courier owns (or no address at all). A real courier's own customs notice
  // on its own domain therefore never fires.
  const parcelGenre = GENRES.find((g) => g.id === 'parcel_fee');
  if (parcelGenre && COURIER_CONTEXT.test(text) && paymentDemand) {
    const offCourier = domains.filter((h) => !isOfficialCourier(h));
    if (offCourier.length > 0 || domains.length === 0) {
      findings.push({
        title: parcelGenre.label,
        severity: 'bad',
        category: 'email',
        critical: true,
        description:
          parcelGenre.description +
          (offCourier.length ? ` The address it points to (${offCourier.join(', ')}) belongs to no courier.` : '') +
          (LOSS_DEADLINE.test(text) ? ' A deadline threatens to send the parcel back.' : '') +
          (domains.length ? ` Addresses named: ${domains.join(', ')}.` : ''),
        simpleDescription:
          parcelGenre.simpleDescription +
          (offCourier.length ? ` It sends you to ${offCourier[0]}, which is not the courier.` : '')
      });
    }
  }

  // --- genres: only when every defining signal is present ---
  let genreHits = 0;
  for (const g of GENRES) {
    if (g.id === 'parcel_fee') continue;
    if (genreHits >= 3) break;
    if (!g.all.every((re) => re.test(text))) continue;
    if (g.any && !g.any.some((re) => re.test(text))) continue;
    genreHits += 1;
    const evidence = domains.length ? ` Addresses named: ${domains.join(', ')}.` : '';
    findings.push({
      title: g.label,
      severity: g.severity,
      category: 'email',
      description: g.description + evidence,
      simpleDescription: g.simpleDescription,
      critical: g.critical === true
    });
  }

  // --- tells: how many manipulation tactics appear in one message ---
  const predatory = TELLS.filter((t) => t.predatory && t.re.test(text));
  const soft = TELLS.filter((t) => !t.predatory && t.re.test(text));

  if (predatory.length >= 2) {
    const names = predatory.map((t) => t.label);
    const severe = predatory.length >= 5;
    findings.push({
      title: severe
        ? 'A full scam script: several predatory tactics in one message'
        : 'Several predatory tactics stack up',
      severity: severe || predatory.length >= 3 ? 'bad' : 'warning',
      category: 'email',
      description:
        `The message uses ${predatory.length} tactics that take something from the reader at once: ${names.join('; ')}. ` +
        'One of these can appear in an honest message. This many together is how a script is written, and the more of them appear, the less likely any single one is a coincidence.',
      simpleDescription:
        `It uses ${predatory.length} different pressure tricks in one message (${names.slice(0, 3).join(', ')}). Honest messages rarely need more than one.`,
      critical: severe
    });
  } else if (soft.length >= 4) {
    findings.push({
      title: 'Heavy pressure tactics, nothing predatory yet',
      severity: 'warning',
      category: 'content',
      description:
        `The message leans on ${soft.length} persuasion tactics (${soft.map((t) => t.label).join('; ')}) without asking for money or details directly. That is typical of aggressive marketing, and also of the opening message of a scam.`,
      simpleDescription:
        `It pushes hard with ${soft.length} persuasion tricks (${soft.slice(0, 3).map((t) => t.label).join(', ')}), though it has not asked for money yet.`
    });
  }

  return findings;
}
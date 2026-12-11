// Three rounds built from real scans of real sites. Every fact below is what
// the engine actually read for that address; the verdict and score are the
// report's own. The two hard rounds are hard on purpose: one is a clean site
// with warnings, the other is a sus call with no single obvious red flag.

export const MAX_SCORE = 450;

// Plain-language explainers for the evidence rows, so the game teaches the
// terms instead of assuming them.
export const TERM_HELP = {
  Address:
    'The name part of a link, like example.com. Short, ordinary names are hard to fake convincingly; long ones full of dashes and numbers are the shape generated scam domains take.',
  Connection:
    'HTTPS means the page is encrypted, so what you send cannot be read on the way. The certificate is the site\u2019s ID card, and HSTS is the instruction that tells the browser to always come back encrypted.',
  Trackers:
    'Small scripts from other companies that watch what visitors click. One or two is normal on the modern web; four or more is worth knowing about.',
  'Independent reviews':
    'Ratings on a review site the business does not control. No profile means there is no outside track record, in either direction.',
  'Domain registered':
    'When the address was first bought. Scam sites are usually days or weeks old, because they are thrown away once they get reported.',
  'Browser protections':
    'Extra instructions a server sends to the browser. Content-Security-Policy limits what code the page may run, HSTS forces encryption, Referrer-Policy limits what other sites learn about you. Missing ones are common and are not a scam sign on their own.',
  'Certificate log':
    'A public record of every certificate ever issued for a domain. If the newest one has expired, the site may have stopped renewing it.'
};

export const QUESTIONS = [
  {
    host: 'openlibrary.org',
    difficulty: 'Round one',
    facts: [
      ['Address', 'A plain .org name, no dashes or numbers'],
      ['Connection', 'HTTPS with a valid certificate'],
      ['Trackers', 'None found'],
      ['Independent reviews', 'No profile found'],
      ['Domain registered', 'About 25 years ago'],
      ['Browser protections', 'Referrer-Policy set, no Content-Security-Policy']
    ],
    verdict: 'bus',
    score: 86,
    reasons: [
      { id: 'a', text: 'Nothing suspicious turned up: only two hardening headers are missing' },
      { id: 'b', text: 'Its login box quietly sends passwords to another site' },
      { id: 'c', text: 'The address is built out of scam words' }
    ],
    correctReason: 'a',
    explain: 'Open Library is the Internet Archive\u2019s public catalogue. Seven positive signals, zero trackers and a 25-year-old domain: the two missing headers are hygiene, not fraud. The engine scored it 86 and called it bus.'
  },
  {
    host: 'gutenberg.org',
    difficulty: 'Round two',
    facts: [
      ['Address', 'A plain .org name, no dashes or numbers'],
      ['Connection', 'HTTPS, with HSTS set for a short window'],
      ['Trackers', 'None found'],
      ['Independent reviews', '3.7 out of 5 from 7 ratings'],
      ['Domain registered', 'About 30 years ago'],
      ['Browser protections', 'No Content-Security-Policy']
    ],
    verdict: 'bus',
    score: 78,
    reasons: [
      { id: 'a', text: 'The warnings are hygiene gaps and thin reviews, not fraud signals' },
      { id: 'b', text: 'It takes card details over an unencrypted connection' },
      { id: 'c', text: 'Its certificate is issued to a different company than the site' }
    ],
    correctReason: 'a',
    explain: 'Project Gutenberg has been giving away public-domain books since 1971. Three warnings (no policy header, a short HSTS window, seven mixed reviews) pull it down to 78, but a warning is not a verdict. Bus.'
  },
  {
    host: 'pdfdrive.com',
    difficulty: 'Round three',
    facts: [
      ['Address', 'A natural-looking .com name'],
      ['Connection', 'HTTPS with a valid certificate'],
      ['Trackers', '4 known analytics or advertising services'],
      ['Independent reviews', 'No profile found'],
      ['Domain registered', 'About 13 years ago'],
      ['Browser protections', 'No Content-Security-Policy, no HSTS'],
      ['Certificate log', 'The newest logged certificate has expired']
    ],
    verdict: 'sus',
    score: 66,
    reasons: [
      { id: 'a', text: 'Four trackers plus missing protections and a stale certificate added up' },
      { id: 'b', text: 'The address imitates a well-known brand' },
      { id: 'c', text: 'The page asks for a password over plain HTTP' }
    ],
    correctReason: 'a',
    explain: 'This is the hard one for a reason: no single red flag. Four separate trackers, no policy header, no HSTS and an expired certificate in the log pushed it to 66 and a sus call. That accumulation is exactly what a person skimming the page cannot do by eye.'
  }
];
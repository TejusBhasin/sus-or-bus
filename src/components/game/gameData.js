// Three rounds built from real scans of real sites. Every fact below is what
// the engine actually read for that address; the verdict and score are the
// report's own. The two hard rounds are hard on purpose: one is a clean site
// with warnings, the other is a sus call with no single obvious red flag.

export const MAX_SCORE = 450;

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
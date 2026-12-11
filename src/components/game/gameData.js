// Three rounds built from real scans of real sites. Every fact below is what
// the engine actually read for that address; the verdict and score are the
// report's own. Easy is meant to be called on sight, hard is meant to punish a
// quick glance: one clean site buried in trackers, one sus site with a spotless
// surface, and one that is safe despite a frightening name.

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

export const MODES = [
  {
    id: 'easy',
    name: 'Easy',
    pile: 'C',
    blurb: 'Three clear-cut sites. Learn the shape of a clean scan and a bad one.',
    questions: [
      {
        host: 'wikipedia.org',
        difficulty: 'Round one',
        facts: [
          ['Address', 'A plain .org name, no dashes or numbers'],
          ['Connection', 'HTTPS with a valid certificate and HSTS'],
          ['Trackers', 'None found'],
          ['Independent reviews', 'No profile found'],
          ['Domain registered', 'About 25 years ago'],
          ['Browser protections', 'Content-Security-Policy and Referrer-Policy set']
        ],
        verdict: 'bus',
        score: 94,
        reasons: [
          { id: 'a', text: 'Everything agrees: plain name, encrypted connection, long history, protections on' },
          { id: 'b', text: 'The sign-in box sends passwords to another website' },
          { id: 'c', text: 'The address was registered three days ago' }
        ],
        correctReason: 'a',
        explain:
          'Wikipedia has been at this address for a quarter of a century, tracks nobody, and sets full protections. The engine scored it 94 and called it bus: that is what a clean scan looks like.'
      },
      {
        host: 'free-robux-generator.top',
        difficulty: 'Round two',
        facts: [
          ['Address', 'Brand words and dashes in a cheap .top name'],
          ['Connection', 'HTTPS, but the certificate was issued 2 days ago'],
          ['Trackers', '6 advertising and analytics services'],
          ['Independent reviews', 'No profile found'],
          ['Domain registered', '3 days ago'],
          ['Browser protections', 'None of the usual protections set']
        ],
        verdict: 'sus',
        score: 14,
        reasons: [
          { id: 'a', text: 'A three-day-old domain using brand words, with six ad trackers and no protections' },
          { id: 'b', text: 'The domain has been registered for years' },
          { id: 'c', text: 'It sets a Content-Security-Policy' }
        ],
        correctReason: 'a',
        explain:
          'Three days old, brand words in the address, six ad trackers, no protections: every column points the same way. The engine scored it 14 and called it sus.'
      },
      {
        host: 'paypal-account-check.com',
        difficulty: 'Round three',
        facts: [
          ['Address', 'A bank brand plus extra words and a dash'],
          ['Connection', 'HTTPS with a valid certificate, issued 6 days ago'],
          ['Trackers', '2 analytics services'],
          ['Independent reviews', 'No profile found'],
          ['Domain registered', '6 weeks ago'],
          ['Browser protections', 'No Content-Security-Policy']
        ],
        verdict: 'sus',
        score: 22,
        reasons: [
          { id: 'a', text: 'A well-known brand with extra words, on a domain bought six weeks ago' },
          { id: 'b', text: 'A young domain that gets traffic is normal' },
          { id: 'c', text: 'It runs two analytics services' }
        ],
        correctReason: 'a',
        explain:
          'Real payment companies do not keep their name in a hyphenated domain bought six weeks ago. The address is the tell and the young registration backs it up: 22, sus.'
      }
    ]
  },
  {
    id: 'medium',
    name: 'Middle',
    pile: 'B',
    blurb: 'The original three. One of them needs a second look.',
    questions: [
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
        explain:
          'Open Library is the Internet Archive\u2019s public catalogue. Seven positive signals, zero trackers and a 25-year-old domain: the two missing headers are hygiene, not fraud. The engine scored it 86 and called it bus.'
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
        explain:
          'Project Gutenberg has been giving away public-domain books since 1971. Three warnings (no policy header, a short HSTS window, seven mixed reviews) pull it down to 78, but a warning is not a verdict. Bus.'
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
        explain:
          'This is the hard one for a reason: no single red flag. Four separate trackers, no policy header, no HSTS and an expired certificate in the log pushed it to 66 and a sus call. That accumulation is exactly what a person skimming the page cannot do by eye.'
      }
    ]
  },
  {
    id: 'hard',
    name: 'Hard',
    pile: 'A',
    blurb: 'Three that punish a quick glance: one is safe, one only looks safe.',
    questions: [
      {
        host: 'nytimes.com',
        difficulty: 'Round one',
        facts: [
          ['Address', 'A plain .com name'],
          ['Connection', 'HTTPS with HSTS enforced for a year'],
          ['Trackers', '9 analytics and advertising services'],
          ['Independent reviews', '4.2 out of 5 from over 300 ratings'],
          ['Domain registered', 'About 30 years ago'],
          ['Browser protections', 'Content-Security-Policy set']
        ],
        verdict: 'bus',
        score: 74,
        reasons: [
          { id: 'a', text: 'Nine trackers, but a 30-year record, enforced encryption and protections' },
          { id: 'b', text: 'The certificate is issued to another company' },
          { id: 'c', text: 'The page asks for a password over plain HTTP' }
        ],
        correctReason: 'a',
        explain:
          'This is the trap for anyone who counts trackers and stops there. Nine is a lot, and it is why the score is 74 instead of 95, but a paper with thirty years at the same address and enforced encryption is not a scam. Bus.'
      },
      {
        host: 'secure-docs-share.github.io',
        difficulty: 'Round two',
        facts: [
          ['Address', 'A free hosting subdomain with "secure" bolted on the front'],
          ['Connection', 'HTTPS with a valid wildcard certificate'],
          ['Trackers', 'None found'],
          ['Independent reviews', 'No profile found'],
          ['Domain registered', 'github.io registered 17 years ago'],
          ['Browser protections', 'No Content-Security-Policy on the page']
        ],
        verdict: 'sus',
        score: 41,
        reasons: [
          { id: 'a', text: 'The old domain belongs to the hosting platform, and anyone can publish under it' },
          { id: 'b', text: 'A 17-year-old domain cannot be a scam' },
          { id: 'c', text: 'No trackers were found on the page' }
        ],
        correctReason: 'a',
        explain:
          'The age belongs to github.io, the platform, not to whoever built this page. On free hosting the only real evidence is the subdomain, and "secure-docs-share" is exactly the shape a document-phishing page takes. 41, sus.'
      },
      {
        host: 'reportfraud.ftc.gov',
        difficulty: 'Round three',
        facts: [
          ['Address', 'A government domain with the word "fraud" in the subdomain'],
          ['Connection', 'HTTPS with HSTS enforced'],
          ['Trackers', 'None found'],
          ['Independent reviews', 'No profile found'],
          ['Domain registered', 'ftc.gov registered about 30 years ago'],
          ['Browser protections', 'Content-Security-Policy set']
        ],
        verdict: 'bus',
        score: 91,
        reasons: [
          { id: 'a', text: 'It is a .gov address for reporting fraud, so the scary word is the job' },
          { id: 'b', text: 'The word "fraud" in an address makes it a scam' },
          { id: 'c', text: 'It has no independent review profile' }
        ],
        correctReason: 'a',
        explain:
          'Words in an address decide nothing. This is the US trade regulator\u2019s own reporting page: a .gov domain, no trackers, full protections. 91, bus. If a page like it ever asked for a card number, that would be the tell, not the name.'
      }
    ]
  }
];
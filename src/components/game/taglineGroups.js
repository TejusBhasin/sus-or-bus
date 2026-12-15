// The explanation library the game draws from.
//
// A tagline is assembled from four slots:
//   opener + mechanism + impact + proof
// The mechanism is the specific part: it names the exact piece of evidence and
// what it means. Impacts and proofs are grouped by theme so the sentence stays
// coherent, and the filters decide which group a round's evidence belongs to.

export const OPENERS = [
  'This is the kind of site that',
  'This is the profile of a page that',
  'This is exactly the shape of a site that',
  'Everything here points to a site that',
  'This one reads like a page that',
  'This is the classic pattern of a site that',
  'This looks like a site that'
];

export const IMPACTS = {
  theft: [
    'so a password you use elsewhere ends up in someone else\u2019s hands',
    'so the account you sign into here stops belonging to you',
    'so your login works for them and not for you',
    'so what you type here is worth more to them than to you',
    'so the next person to open your account is not you',
    'so a single visit can cost you an account',
    'so your details leave with whoever built the page',
    'so the thing being collected is your access, not your attention'
  ],
  money: [
    'so money leaves your account and does not come back',
    'so the fee is the only thing that was ever real',
    'so you pay for something that never arrives',
    'so the loss lands on you and the offer vanishes',
    'so your card pays for someone else\u2019s month',
    'so a small payment turns into a larger one',
    'so the charge goes through before the doubt does',
    'so you are the product being sold here'
  ],
  exposure: [
    'so your browsing is watched and sold on',
    'so people you never met know what you read here',
    'so your habits become someone else\u2019s dataset',
    'so what you do here follows you to other sites',
    'so the page learns more about you than it needs',
    'so your clicks are counted for someone else\u2019s profit',
    'so your visit is the product',
    'so nothing you do here stays private'
  ],
  infection: [
    'so the page can run code you never agreed to',
    'so a script here can act as you',
    'so something can install itself while you read',
    'so the page can change after it has been checked',
    'so code from elsewhere runs with your trust',
    'so your browser does what the page says, not what you say',
    'so the tab is not as harmless as it looks',
    'so what loads next is not under your control'
  ],
  impersonation: [
    'so the trust you feel belongs to a company that is not here',
    'so the real business has no idea this page exists',
    'so you are talking to a copy of something you trust',
    'so the logo is doing work the page has not earned',
    'so the name is the whole disguise',
    'so everything familiar here was borrowed',
    'so you are not dealing with who you think',
    'so the brand is the bait and the page is the trap'
  ],
  caution: [
    'so there is something to weigh but nothing proven yet',
    'so the honest reading is "not yet" rather than "never"',
    'so it earns a second look, not a verdict',
    'so the warning is real without being fatal',
    'so it sits on the wrong side of careful',
    'so the risk is small but not zero',
    'so caution is the right setting for this one',
    'so it needs watching rather than avoiding'
  ],
  confidence: [
    'so there is nothing here that needs a second look',
    'so the ordinary explanation is also the true one',
    'so the safe reading is the one the evidence supports',
    'so you can use it the way you use any normal site',
    'so nothing about it asks for your suspicion',
    'so the checks that matter came back clean',
    'so it behaves like a site with nothing to hide',
    'so the boring explanation wins'
  ],
  waste: [
    'so the only thing you lose is the time you spend here',
    'so expect adverts, pop-ups and little else',
    'so the page is mostly a delivery mechanism for advertising',
    'so the value is thin even when the risk is low',
    'so you get noise rather than a service',
    'so it will waste a few minutes and nothing more',
    'so the offer is smaller than the page suggests',
    'so read it, but do not count on it'
  ]
};

export const PROOFS = {
  address: [
    'The address says it before the page even loads.',
    'You can see it in the name alone.',
    'The name is the first evidence and the strongest.',
    'It is written into the address.',
    'The address gives it away without opening anything.',
    'Read the name again: that is the tell.'
  ],
  age: [
    'The registration date says the same thing.',
    'How new the domain is backs it up.',
    'The age of the name confirms it.',
    'The date it was registered agrees.',
    'Its history, or lack of one, says so too.',
    'The domain\u2019s own record backs that up.'
  ],
  connection: [
    'The connection details agree.',
    'What the server sends back says the same.',
    'The way the page is served backs it up.',
    'The certificate and the connection confirm it.',
    'The transport layer tells the same story.',
    'The connection does not contradict a word of it.'
  ],
  trackers: [
    'The scripts the page loads confirm it.',
    'What it asks other companies to run says so.',
    'The third-party code on the page agrees.',
    'The trackers it loads back it up.',
    'You can watch it happen in the page\u2019s own scripts.',
    'The list of outside services confirms it.'
  ],
  reviews: [
    'The outside record says the same.',
    'Independent reviews agree.',
    'What other people have said backs it up.',
    'The third-party profile confirms it.',
    'The reviews, or their absence, tell the same story.',
    'Its public record agrees.'
  ],
  headers: [
    'The response headers say so too.',
    'What the browser is told backs it up.',
    'The configuration of the page agrees.',
    'The headers it sends confirm it.',
    'You can read it in what the server sends.',
    'The browser-side setup says the same.'
  ],
  cert: [
    'The certificate log agrees.',
    'The public record of its certificates says so.',
    'What was issued for the domain backs it up.',
    'The certificate history confirms it.',
    'The dates in the public log agree.',
    'Its certificate record tells the same story.'
  ]
};

// polarity: what the group claims about the site.
// signals: the filters that have to fire for this group to be the true answer.
// priority: breaks ties between equally-matching groups, most telling first.
export const GROUPS = [
  {
    id: 'brand_impersonation',
    polarity: 'bad',
    theme: 'impersonation',
    proof: 'address',
    priority: 9,
    signals: ['address_brand'],
    mechanisms: [
      'borrows the name of a bank or a payment company it has nothing to do with',
      'sticks a real brand in front of extra words to look official',
      'uses a hyphenated name no real company would trade under',
      'sells itself on a logo it does not own',
      'copies the wording of a login page you already trust',
      'sits on a name built to be read quickly as the real thing',
      'asks you to confirm an account the brand it names never lost',
      'gets all its authority from a word it added to a domain'
    ]
  },
  {
    id: 'throwaway_domain',
    polarity: 'bad',
    theme: 'theft',
    proof: 'age',
    priority: 9,
    signals: ['age_young_days'],
    mechanisms: [
      'was registered days before it started asking for anything',
      'has an address nobody has had time to build a reputation on',
      'is young enough that its first certificate is older than the site',
      'exists only for as long as it takes to get reported',
      'was bought this week and will be abandoned next month',
      'has no history for anyone to check, which is the point',
      'appeared out of nowhere with an offer it cannot back',
      'was set up faster than any real business gets set up'
    ]
  },
  {
    id: 'fresh_domain_months',
    polarity: 'bad',
    theme: 'theft',
    proof: 'age',
    priority: 6,
    signals: ['age_young_months'],
    mechanisms: [
      'is only weeks old and already collecting details',
      'has a registration date that lands inside the same month as its offer',
      'was bought recently enough that nobody has reviewed it yet',
      'skipped the years a real service spends earning a name',
      'turned up recently wearing the polish of an older company',
      'is new enough that its past is completely blank',
      'was registered long after the brand it imitates got famous',
      'has a paper trail that starts and stops with this campaign'
    ]
  },
  {
    id: 'free_hosting',
    polarity: 'bad',
    theme: 'impersonation',
    proof: 'address',
    priority: 8,
    signals: ['address_free_host'],
    mechanisms: [
      'publishes under free hosting anyone can sign up for in a minute',
      'hides behind a platform subdomain instead of a name it owns',
      'puts its whole identity in a subdomain the host handed out free',
      'borrows the age and trust of a hosting company it merely rents from',
      'can be rebuilt under a new subdomain the moment it is blocked',
      'looks official while owning no domain of its own',
      'uses a free subdomain for something that claims to be a service',
      'wears a hosting platform\u2019s name as if it were the company'
    ]
  },
  {
    id: 'bait_words',
    polarity: 'bad',
    theme: 'impersonation',
    proof: 'address',
    priority: 7,
    signals: ['address_bait'],
    mechanisms: [
      'bolts words like secure, verify or login onto an address to sound official',
      'puts the reassurance in the address because the page cannot earn it',
      'names itself after the thing it wants you to do',
      'spells out its promise in the address and delivers none of it',
      'uses the word secure as decoration rather than as a fact',
      'stacks reassurance words in the name until it reads like a department',
      'is named after the action it wants, not the business behind it',
      'sounds like a support desk and is owned by nobody'
    ]
  },
  {
    id: 'risky_tld',
    polarity: 'bad',
    theme: 'theft',
    proof: 'address',
    priority: 7,
    signals: ['address_risky_tld'],
    mechanisms: [
      'sits on an ending that costs almost nothing and answers to no one',
      'uses an ending bought by the thousand for exactly this',
      'picked a cheap ending because a real one would need a real company',
      'hides in an address space with a long abuse record',
      'uses an ending no established brand would choose',
      'trades on an ending that gets blocked in bulk after every campaign',
      'rented its ending for less than the price of a coffee',
      'chose the one ending where nobody checks who you are'
    ]
  },
  {
    id: 'prize_bait',
    polarity: 'bad',
    theme: 'money',
    proof: 'address',
    priority: 3,
    signals: ['host_prize'],
    mechanisms: [
      'promises something free to get you to the point of paying',
      'offers a prize that no draw was ever held for',
      'turns a giveaway into a form that wants your card',
      'asks for a small fee to release something that does not exist',
      'leads with a reward so the request that follows feels small',
      'sells the dream of free credit and charges you for the dream',
      'wraps a payment demand in the language of winning',
      'counts on you wanting the prize more than you question the ask'
    ]
  },
  {
    id: 'tracker_surveillance',
    polarity: 'bad',
    theme: 'exposure',
    proof: 'trackers',
    priority: 6,
    signals: ['trackers_many'],
    mechanisms: [
      'loads several advertising scripts before it shows you anything',
      'hands your behaviour to a crowd of analytics and ad companies',
      'wires your clicks, scrolling and typing into third-party profiles',
      'carries more tracking code than content',
      'lets several ad networks watch everything you do here',
      'sends a running commentary about you to whoever pays',
      'builds a profile of you and passes it around',
      'loads every tracker it can before it has earned any trust'
    ]
  },
  {
    id: 'no_protections',
    polarity: 'caution',
    theme: 'infection',
    proof: 'headers',
    priority: 6,
    signals: ['headers_none'],
    mechanisms: [
      'sends none of the browser protections a careful site sets',
      'leaves out every header that would limit what its code can do',
      'runs whatever code turns up, with nothing restricting it',
      'skips the protections that stop injected scripts from working',
      'has no content policy, no frame policy and no referrer policy',
      'tells the browser nothing about how to protect you',
      'gives your browser no instructions at all',
      'is configured by someone who never thought about visitors'
    ]
  },
  {
    id: 'stale_certificate',
    polarity: 'caution',
    theme: 'caution',
    proof: 'cert',
    priority: 6,
    signals: ['cert_expired'],
    mechanisms: [
      'let its newest certificate expire and never noticed',
      'has stopped renewing the paperwork that keeps encryption honest',
      'is running on a certificate the log says has lapsed',
      'left its encryption certificate to rot',
      'has an expiry date in the public log that has already passed',
      'stopped maintaining the one piece of paperwork it cannot fake',
      'is held together by a certificate nobody is renewing',
      'shows a lapsed certificate to anyone who bothers to check'
    ]
  },
  {
    id: 'young_certificate',
    polarity: 'caution',
    theme: 'theft',
    proof: 'cert',
    priority: 5,
    signals: ['conn_young_cert'],
    mechanisms: [
      'got its first certificate days ago, the same week it started working',
      'has a certificate younger than the offer it is making',
      'was switched on only days before it asked for your details',
      'has an encryption history that begins this week',
      'got its identity paperwork issued days ago',
      'appeared with a brand-new certificate and no past',
      'has a certificate date that matches a launch, not a business',
      'was set up so recently the certificate is still warm'
    ]
  },
  {
    id: 'missing_hsts',
    polarity: 'caution',
    theme: 'exposure',
    proof: 'connection',
    priority: 4,
    signals: ['conn_no_hsts'],
    mechanisms: [
      'encrypts the page but never insists on staying encrypted',
      'will happily come back over an unencrypted connection',
      'has no HSTS, so a downgrade is one redirect away',
      'leaves the door open for a plain-text version of itself',
      'encrypts today without promising to encrypt tomorrow',
      'does not tell the browser to refuse plain HTTP',
      'treats encryption as optional rather than mandatory',
      'sets up HTTPS and then forgets to enforce it'
    ]
  },
  {
    id: 'no_outside_record',
    polarity: 'caution',
    theme: 'caution',
    proof: 'reviews',
    priority: 5,
    signals: ['reviews_none'],
    mechanisms: [
      'has no outside track record anyone can check',
      'has never been reviewed by anyone who does not work for it',
      'appears on no independent list in either direction',
      'leaves you with nothing but its own word',
      'has no history beyond its own pages',
      'cannot be checked against a review site at all',
      'exists without a single third-party mention',
      'gives you no outside evidence to weigh'
    ]
  },
  {
    id: 'mixed_reviews',
    polarity: 'caution',
    theme: 'caution',
    proof: 'reviews',
    priority: 5,
    signals: ['reviews_mixed'],
    mechanisms: [
      'sits on a mixed review record with more complaints than praise',
      'has outside ratings that average somewhere below average',
      'carries a review profile that is thin and unflattering',
      'has enough reviews to show a pattern, and not a good one',
      'is rated middling by the few people who bothered',
      'has a review history that neither clears nor condemns it',
      'collects reviews that suggest more frustration than satisfaction',
      'has a record that is honest about being ordinary'
    ]
  },
  {
    id: 'plain_http',
    polarity: 'bad',
    theme: 'theft',
    proof: 'connection',
    priority: 10,
    signals: ['conn_no_https'],
    mechanisms: [
      'sends everything you type across the network in the clear',
      'has no encryption at all, so anyone nearby can read the form',
      'runs over plain HTTP and asks for details anyway',
      'lets the network see every password typed into it',
      'sends your details readable to every device in between',
      'skips encryption on the one page where it matters',
      'carries logins over a channel anyone can watch',
      'treats your password like a postcard'
    ]
  },
  {
    id: 'platform_age_trap',
    polarity: 'bad',
    theme: 'impersonation',
    proof: 'age',
    priority: 8,
    signals: ['age_platform'],
    mechanisms: [
      'borrows the age of a hosting platform it merely rents from',
      'shows an old registration date that belongs to the host, not the page',
      'hides behind a platform whose age says nothing about this page',
      'lets the platform\u2019s history stand in for its own',
      'is one page on a host that has been around for years',
      'uses someone else\u2019s long record to look established',
      'counts on you reading the host\u2019s age as its own',
      'is a subdomain wearing the trust of the company above it'
    ]
  },
  {
    id: 'document_phishing',
    polarity: 'bad',
    theme: 'theft',
    proof: 'address',
    priority: 2,
    signals: ['host_docs'],
    mechanisms: [
      'presents itself as a document you were sent and then asks you to sign in',
      'frames a fake file share as the reason you must log in',
      'uses the promise of a document to get you past your own judgement',
      'puts a document behind a login that does not belong to you',
      'imitates a file-sharing link to collect a password',
      'claims a file is waiting for you so you stop reading the address',
      'dresses a credential form up as a shared document',
      'makes the login feel like the natural next step'
    ]
  },
  {
    id: 'payment_lure',
    polarity: 'bad',
    theme: 'money',
    proof: 'address',
    priority: 2,
    signals: ['host_payment'],
    mechanisms: [
      'asks you to confirm payment details it has no right to',
      'collects card numbers under a name it does not own',
      'turns an account warning into a card form',
      'wants your billing details to fix a problem it invented',
      'puts a payment page where a sign-in page should be',
      'moves you from a warning straight to a card field',
      'asks for the numbers on your card to resolve nothing',
      'uses a payment brand\u2019s name to make the form feel routine'
    ]
  },
  {
    id: 'government_report',
    polarity: 'good',
    theme: 'confidence',
    proof: 'address',
    priority: 9,
    signals: ['address_gov', 'host_gov_report'],
    mechanisms: [
      'is the government\u2019s own page for reporting exactly this',
      'belongs to a public agency and does the job its name says',
      'is a .gov address, which cannot be bought by a stranger',
      'exists to take reports, not to ask for your money',
      'is run by a regulator whose address is issued, not rented',
      'publishes the complaint form for the scam it is named after',
      'is an official reporting desk with nothing to sell',
      'is a public service page doing a public service job'
    ]
  },
  {
    id: 'long_record',
    polarity: 'good',
    theme: 'confidence',
    proof: 'age',
    priority: 8,
    signals: ['age_old'],
    mechanisms: [
      'has held the same address for decades',
      'has been at this name longer than most of the web has existed',
      'has a registration date old enough to be its own reference',
      'has stayed put for a quarter of a century',
      'has outlasted every scam that ever borrowed its name',
      'was registered so long ago that its history is public',
      'has a track record measured in decades',
      'has been answering at this address for a generation'
    ]
  },
  {
    id: 'enforced_encryption',
    polarity: 'good',
    theme: 'confidence',
    proof: 'connection',
    priority: 6,
    signals: ['conn_hsts'],
    mechanisms: [
      'enforces encryption instead of merely offering it',
      'refuses to load over plain HTTP at all',
      'tells the browser to come back encrypted every time',
      'sets HSTS so a downgrade cannot happen quietly',
      'treats encryption as a requirement, not an option',
      'closes the plain-text path entirely',
      'insists on the secure version of itself',
      'locks the connection to HTTPS for good'
    ]
  },
  {
    id: 'full_protections',
    polarity: 'good',
    theme: 'confidence',
    proof: 'headers',
    priority: 6,
    signals: ['headers_full'],
    mechanisms: [
      'sets the browser protections that stop injected code from running',
      'sends a content policy that limits what its own page can load',
      'tells the browser exactly what it may and may not do',
      'carries the headers a security team would configure',
      'restricts its own scripts before anyone asks it to',
      'is configured the way a site that expects visitors should be',
      'closes the usual holes before they are opened',
      'sends the protections most sites leave out'
    ]
  },
  {
    id: 'no_trackers',
    polarity: 'good',
    theme: 'confidence',
    proof: 'trackers',
    priority: 7,
    signals: ['trackers_none'],
    mechanisms: [
      'loads no advertising or analytics scripts at all',
      'watches nothing and reports to nobody',
      'has no third-party tracking on the page',
      'asks nothing of the ad networks',
      'leaves your behaviour on the page where it happened',
      'carries not one tracker from another company',
      'keeps its scripts to itself',
      'collects nothing about you to sell'
    ]
  },
  {
    id: 'good_reviews',
    polarity: 'good',
    theme: 'confidence',
    proof: 'reviews',
    priority: 7,
    signals: ['reviews_good'],
    mechanisms: [
      'has an outside review record that holds up',
      'is rated well by people it does not control',
      'has hundreds of independent ratings behind it',
      'shows a review history that agrees with its reputation',
      'is reviewed by outsiders and comes out fine',
      'has third-party ratings that back up the name',
      'earns its standing on a site it cannot edit',
      'has a public record of satisfied users'
    ]
  },
  {
    id: 'plain_address',
    polarity: 'good',
    theme: 'confidence',
    proof: 'address',
    priority: 5,
    signals: ['address_plain'],
    mechanisms: [
      'uses a plain name with no dashes and nothing bolted on',
      'keeps its address short enough to read and remember',
      'has a name that was chosen once and left alone',
      'does not need extra words to sound legitimate',
      'uses an address a company could actually trade under',
      'keeps the whole identity in one ordinary word',
      'has a name with no bait in it',
      'was named the way real businesses are named'
    ]
  },
  {
    id: 'publisher_trackers',
    polarity: 'caution',
    theme: 'exposure',
    proof: 'trackers',
    priority: 6,
    signals: ['host_news', 'trackers_many'],
    mechanisms: [
      'carries a lot of ad tracking, which is how publishers pay for the work',
      'loads many advertising scripts as part of its business model',
      'tracks heavily because advertising is the revenue',
      'hands a crowd of ad networks a look at your reading',
      'is a publication whose trackers are the price of free reading',
      'runs the ad stack that funds the reporting',
      'collects reading behaviour on behalf of advertisers',
      'carries more tracking than a private site would'
    ]
  },
  {
    id: 'library_archive',
    polarity: 'good',
    theme: 'confidence',
    proof: 'age',
    priority: 8,
    signals: ['host_library'],
    mechanisms: [
      'is a non-profit archive that has been open for decades',
      'exists to give things away rather than collect anything',
      'is run as a public catalogue, not a business',
      'has served the same material for years without asking for anything',
      'is an institution whose record is public by design',
      'keeps a library, not a customer list',
      'does the same unglamorous job it has always done',
      'is the sort of project that outlives its founders'
    ]
  },
  {
    id: 'partial_protections',
    polarity: 'caution',
    theme: 'caution',
    proof: 'headers',
    priority: 4,
    signals: ['headers_partial'],
    mechanisms: [
      'sets some browser protections and leaves others out',
      'is half-hardened: one policy on, one missing',
      'does the basics of browser safety and stops there',
      'sends a referrer policy but no content policy',
      'is careful in one place and careless in the next',
      'leaves a gap where a security header should be',
      'configures part of the response properly and forgets the rest',
      'would be safer with one more line of configuration'
    ]
  },
  {
    id: 'cheap_analytics',
    polarity: 'caution',
    theme: 'exposure',
    proof: 'trackers',
    priority: 3,
    signals: ['trackers_some'],
    mechanisms: [
      'runs a couple of analytics scripts to see how the site is used',
      'counts visitors with ordinary analytics, nothing more',
      'watches page views, which most sites do',
      'carries light tracking, the kind nearly every site has',
      'measures traffic with a standard tool',
      'keeps one or two analytics services and no ad networks',
      'collects aggregate numbers rather than personal profiles',
      'tracks enough to count visits and no more'
    ]
  },
  {
    id: 'ordinary_young',
    polarity: 'caution',
    theme: 'caution',
    proof: 'age',
    priority: 3,
    signals: ['age_young_months', 'address_plain'],
    mechanisms: [
      'is new but not obviously dishonest about it',
      'is young enough that its record has not been written yet',
      'has a short history and an ordinary name',
      'has not been around long enough to judge either way',
      'is recent without any of the usual scam shapes',
      'is a new site that has neither earned nor lost trust yet',
      'has an unremarkable name and a very short past',
      'started recently and has nothing else against it'
    ]
  }
];
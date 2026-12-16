// Plain-language twin of every knowledge-base finding. Simple mode reads from
// here, so a non-technical visitor never sees header names, protocol jargon or
// scanner terminology. Keys match findings.json ids exactly.

export type PlainFinding = {
  title: string;
  summary: string;
  why: string;
  fix?: string;
};

export const PLAIN_FINDINGS: Record<string, PlainFinding> = {
  SEC_TRANSPORT_HTTPS: {
    title: "Your connection is encrypted",
    summary: "What you send to this site is scrambled, so others cannot read it on the way.",
    why: "Scrambling stops someone on the same Wi-Fi from reading or changing what you send."
  },
  SEC_TRANSPORT_HTTP_INSECURE: {
    title: "Your connection is not encrypted",
    summary: "Anything you type on this site travels in plain text.",
    why: "Anyone sharing the network can read or change it, so never enter a password or card number here.",
    fix: "Site owner: switch the whole site to HTTPS."
  },
  SEC_FORM_PASSWORD_CROSS_ORIGIN: {
    title: "The password box sends your password somewhere else",
    summary: "This page asks for a password, then sends it to a different website.",
    why: "That is how stolen logins are collected, so do not sign in here.",
    fix: "Site owner: send the login form only to your own domain."
  },
  SEC_FORM_PASSWORD_DETECTED: {
    title: "This page has a password box",
    summary: "There is a sign-in field on the page.",
    why: "Real sites have them, and so do convincing fakes, so check the address is the real one.",
    fix: "Check the address is exactly the site you expect before typing a password."
  },
  SEC_FORM_NO_CREDENTIALS: {
    title: "No password box found",
    summary: "Nothing on the page asks you to log in.",
    why: "With no login field, there is less chance of your account details being taken."
  },
  SEC_META_REFRESH_REDIRECT: {
    title: "The page jumps you elsewhere on its own",
    summary: "This page sends you to another address without you clicking anything.",
    why: "Scam pages use that to rush you onto a fake login page.",
    fix: "Site owner: replace the automatic jump with a normal link."
  },
  SEC_HEADER_HSTS_STRONG: {
    title: "The site insists on a secure connection",
    summary: "It tells browsers to always use the encrypted version of the site.",
    why: "It keeps you on the safe version even if someone tries to downgrade it."
  },
  SEC_HEADER_HSTS_SHORT: {
    title: "The site's secure-connection rule expires quickly",
    summary: "The setting that forces encryption is set to run out soon.",
    why: "A short rule leaves more chances for an old, insecure connection to be used.",
    fix: "Site owner: make the secure-connection rule last at least a year."
  },
  SEC_HEADER_HSTS_MISSING: {
    title: "The site does not insist on a secure connection",
    summary: "Browsers are not told to always use the encrypted version.",
    why: "On public Wi-Fi, a first visit could be intercepted.",
    fix: "Site owner: send a Strict-Transport-Security header."
  },
  SEC_HEADER_CSP_ACTIVE: {
    title: "The site limits what its pages can run",
    summary: "It has rules about which code is allowed to load.",
    why: "That makes it harder for injected code to steal anything."
  },
  SEC_HEADER_CSP_MISSING: {
    title: "The site has no rule limiting what runs",
    summary: "Nothing restricts which code its pages are allowed to load.",
    why: "Without that rule, injected code is easier to slip in.",
    fix: "Site owner: add a Content-Security-Policy header."
  },
  SEC_HEADER_XCTO_PRESENT: {
    title: "The site stops files pretending to be other files",
    summary: "Browsers are told not to guess a file's type.",
    why: "That blocks a disguised script from being run as if it were a picture."
  },
  SEC_HEADER_FRAMING_PROTECTED: {
    title: "The site blocks being hidden inside another site",
    summary: "It controls whether other sites can show it inside an invisible frame.",
    why: "That stops a trick where you think you are clicking one thing but hit another."
  },
  SEC_HEADER_VERSION_DISCLOSED: {
    title: "The site reveals which software it runs",
    summary: "Its replies name the exact version of the software behind it.",
    why: "Version numbers help attackers look up known weaknesses.",
    fix: "Site owner: hide the exact software version."
  },
  CODE_SCRIPTS_MINIMAL: {
    title: "Almost no code runs on the page",
    summary: "The page loads no outside scripts at all.",
    why: "Fewer scripts means less that can go wrong."
  },
  CODE_SCRIPTS_HEAVY: {
    title: "The page pulls in a lot of outside code",
    summary: "It loads {scriptCount} scripts from {originCount} different companies.",
    why: "Every outside script is another company that could change what the page does.",
    fix: "Site owner: load fewer outside scripts."
  },
  CODE_OBFUSCATION_DYNAMIC: {
    title: "Hidden code that rebuilds itself",
    summary: "The page contains scrambled code that builds and runs more code.",
    why: "That is a common way to hide something harmful from a checker.",
    fix: "Do not interact with the page; the hidden code cannot be reviewed."
  },
  CODE_IFRAMES_THIRD_PARTY: {
    title: "The page shows content from other sites",
    summary: "It displays {frameCount} window(s) from outside companies.",
    why: "Those windows can run their own code, including ads or widgets you did not expect.",
    fix: "Site owner: lock down the outside embeds with sandbox rules."
  },
  CODE_BROWSER_CONSOLE_ERRORS: {
    title: "Parts of the page fail to load",
    summary: "Several scripts broke while the page was opening.",
    why: "Broken code can be a sign of a rushed or copied site, though it is often harmless.",
    fix: "Site owner: fix the scripts that fail to load."
  },
  REP_DOMAIN_IP_LITERAL: {
    title: "The address is a set of numbers",
    summary: "The site is reached by a number, not a real name.",
    why: "Real services use names, so number addresses are often used to dodge blocklists.",
    fix: "Leave the page rather than entering any personal details."
  },
  REP_DOMAIN_UNUSUAL_STRUCTURE: {
    title: "The name looks machine-made",
    summary: "The address follows a pattern that bulk scammers use.",
    why: "Disposable names like this are cheap to register and easy to throw away.",
    fix: "Nothing to fix; just stay careful."
  },
  REP_DOMAIN_NORMAL: {
    title: "The address looks normal",
    summary: "It uses a common ending and a natural name.",
    why: "Nothing about the name itself looks thrown together."
  },
  REP_BRAND_IMPERSONATION: {
    title: "The name borrows a famous brand",
    summary: "The address contains '{brand}' but is not run by that company.",
    why: "That is the usual way a fake login page earns trust.",
    fix: "Do not log in here; go to the brand's site directly."
  },
  CONTENT_SCAM_URGENCY: {
    title: "The wording pressures you to act",
    summary: "The page uses urgent or prize-style language.",
    why: "Pressure and free-money promises are the oldest scam script there is.",
    fix: "Ignore the urgency and check the offer somewhere else."
  },
  CONTENT_MARKETING_URGENCY: {
    title: "Sales-style urgency",
    summary: "The page pushes you to hurry. That is normal for a shop, not a scam on its own.",
    why: "Every sale says hurry. It only matters when something else is off.",
    fix: "Ignore the clock and decide at your own pace."
  },
  CONTENT_NO_SCAM_KEYWORDS: {
    title: "No pressure tactics in the wording",
    summary: "The text does not use the usual scam phrasing.",
    why: "It does not read like an automated scam page."
  },
  CONTENT_TOPIC_DETECTED: {
    title: "Looks like a {topic} site",
    summary: "The wording points to {topic}.",
    why: "This only says what kind of site it is, not whether it is honest."
  },
  POL_POLICY_AVAILABLE: {
    title: "It publishes a {kind}",
    summary: "There is a readable {kind} linked from the page.",
    why: "Published rules tell you what the site does with your information."
  },
  POL_POLICY_NONE_FOUND: {
    title: "No terms or privacy page",
    summary: "The page links to no rules or privacy notice.",
    why: "Real businesses usually publish both, so their absence is a caution sign.",
    fix: "Site owner: publish terms and a privacy notice."
  },
  POL_POLICY_UNREACHABLE: {
    title: "The {kind} link is broken",
    summary: "A {kind} is linked, but it does not open.",
    why: "You cannot read what the site does with your data.",
    fix: "Site owner: fix the broken policy link."
  },
  POL_TRACKER_DISCLOSURE_GAP: {
    title: "Tracking happens but is not disclosed",
    summary: "The page loads tracking scripts that its privacy notice never mentions.",
    why: "Sites are expected to tell you what they track.",
    fix: "Site owner: name the trackers in the privacy notice."
  },
  POL_DATA_SELLING_DENIED: {
    title: "It promises not to sell your data",
    summary: "The privacy notice says your information is not sold.",
    why: "A written promise like that is a point in the site's favour."
  }
};
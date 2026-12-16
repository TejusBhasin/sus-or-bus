// Layer J: Logic consistency.
//
// Every other layer asks "what is here?". This one asks "does any of it add
// up?" — a page that promises bank-grade security over plain HTTP, claims
// thirty years of history on a three-week-old domain, or demands card details
// while offering no way to reach a human is contradicting itself, and that
// contradiction is evidence no single observation carries on its own.
//
// Fully deterministic: fixed phrases, fixed weights, no model.

const FREE_MAILBOXES = /@(gmail|googlemail|yahoo|ymail|hotmail|outlook|live|aol|proton|protonmail|icloud|me|gmx|mail|yandex|zoho)\./i;

const SECURITY_CLAIMS = /(256[- ]bit|bank[- ]level|military[- ]grade|end[- ]to[- ]end encrypt|fully encrypted|100% secure|totally secure|your (?:data|information|details) (?:is|are|will be) (?:safe|secure|protected))/i;
const GUARANTEED_MONEY = /(guaranteed (?:profit|profits|return|returns|income|roi|earnings|payout)|risk[- ]free (?:profit|investment|returns?|income)|double your (?:money|investment|bitcoin)|guaranteed \d{1,3}% (?:return|profit|daily|weekly|monthly|per))/i;
const SECRECY = /(keep (?:this|it) (?:between us|secret|confidential|quiet|private)|don'?t tell anyone|tell no one|do not tell (?:anyone|your))/i;
const URGENCY = /(urgent|urgently|immediately|right now|within \d{1,2} (?:hours?|minutes?)|before it'?s too late|last chance|act now)/i;
const MONEY_MOVEMENT = /(gift ?cards?|wire transfer|bitcoin|crypto(?:currency)?|usdt|western union|moneygram|zelle|cash ?app|venmo|apple gift card)/i;
const COMPANY_CLAIM = /(\b(?:inc|llc|ltd|limited|gmbh|corp|corporation|pty|s\.a\.)\b\.?|we are a (?:company|business|team|registered)|our company)/i;
const CARD_FIELD = /(card[-_ ]?number|cc[-_ ]?num|cardnumber|cvc|cvv|expir(?:y|ation)|iban|routing|account[-_ ]?number|sort[-_ ]?code)/i;

function has(text, re) {
  return re.test(text || "");
}

function claimedYears(text, now) {
  const yearMatch = text.match(/(?:since|established(?: in)?|founded(?: in)?|serving (?:customers )?since|in business since)\s+((?:18|19|20)\d{2})/i);
  if (yearMatch) {
    const years = now - Number(yearMatch[1]);
    if (years > 0 && years < 200) return { years, phrase: yearMatch[0] };
  }
  const spanMatch = text.match(/over\s+(\d{1,2})\+?\s+years/i) || text.match(/(\d{1,2})\+?\s+years of (?:experience|service|business)/i);
  if (spanMatch) {
    const years = Number(spanMatch[1]);
    if (years > 0 && years < 200) return { years, phrase: spanMatch[0] };
  }
  return null;
}

function collectForms(forms = []) {
  const card = forms.some((form) => {
    const fields = (form.inputs || []).map((i) => `${i.name || ""} ${i.type || ""} ${i.placeholder || ""}`).join(" ");
    return CARD_FIELD.test(fields);
  });
  const password = forms.some((form) => form.hasPassword || (form.inputs || []).some((i) => String(i.type || "").toLowerCase() === "password"));
  const insecurePost = forms.some((form) => form.isInsecure || /^http:\/\//i.test(String(form.action || "")));
  return { card, password, insecurePost };
}

function contactChannels(text) {
  const email = (text.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i) || [])[0] || "";
  const phone = (text.match(/(?:\+\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/) || [])[0] || "";
  const address = /\b\d{1,5}\s+[A-Za-z0-9.'-]+(?:\s+[A-Za-z0-9.'-]+){0,3}\s+(street|st\.|avenue|ave\.|road|rd\.|boulevard|blvd\.|lane|ln\.|drive|dr\.|suite|floor)\b/i.test(text);
  return { email, phone, address, any: !!(email || phone || address) };
}

/**
 * Scores how internally consistent a page is, and returns the reasoning.
 */
export function analyzeLogic(input = {}) {
  const {
    host = "",
    url = "",
    text = "",
    forms = [],
    policies = [],
    links = [],
    trust = null,
    popularity = null,
    httpsWorked = false
  } = input;

  const now = new Date().getFullYear();
  const checks = [];
  const findings = [];

  const add = (id, label, weight, failed, detail, simple, severity = "medium") => {
    checks.push({ id, label, weight, status: failed ? "fail" : "pass", detail, simple });
    if (!failed) return;
    findings.push({
      id: `LOGIC_${id}`,
      category: "logic",
      subcategory: "consistency",
      title: label,
      summary: detail,
      evidence: detail,
      whyItMatters:
        "Claims that contradict what the page itself does are the clearest sign of a page built to mislead, because an honest operator has no reason to describe itself inaccurately.",
      recommendation:
        "Treat every claim on this page as unverified until it can be checked against an independent source.",
      severity,
      confidence: "high",
      source: "Logic consistency",
      status: "detected",
      level: severity === "high" ? "bad" : severity === "medium" ? "warning" : "good",
      simpleTitle: label,
      simpleSummary: simple,
      simpleWhy: "The page says one thing and does another.",
      simpleRecommendation: "Do not rely on what this page says about itself.",
      simple
    });
  };

  const formSignals = collectForms(forms);
  const contact = contactChannels(text);
  const hasPolicy = (policies || []).some((p) => p && p.ok);
  const ageDays = trust && trust.registration && typeof trust.registration.ageDays === "number" ? trust.registration.ageDays : null;
  const ranked = popularity && popularity.status === "ranked";

  // 1. Money demanded, no identity behind it.
  if (formSignals.card) {
    const anonymous = !contact.any && !hasPolicy;
    add(
      "PAYMENT_WITHOUT_IDENTITY",
      "Card details requested with no identity behind the page",
      anonymous ? 25 : 10,
      anonymous,
      `The page asks for payment card details, yet it publishes no contact address, phone number or policy page, so there is nobody identifiable to hold responsible for the charge.`,
      "It wants your card details but does not say who it is or how to reach anyone.",
      "high"
    );
  }

  // 2. Security claims the page does not deliver.
  const securityClaim = (text.match(SECURITY_CLAIMS) || [])[0] || "";
  if (securityClaim) {
    const contradiction = !httpsWorked || formSignals.insecurePost;
    add(
      "SECURITY_CLAIM_UNSUPPORTED",
      "Security promise the page does not keep",
      20,
      contradiction,
      `The page claims "${securityClaim.trim()}", but ${!httpsWorked ? "it was not served over an encrypted connection" : "a form on it submits over an unencrypted connection"}. The claim cannot be true as written.`,
      "It says your details are safe, but the connection is not actually secured.",
      "high"
    );
  }

  // 3. Guaranteed money.
  const moneyClaim = (text.match(GUARANTEED_MONEY) || [])[0] || "";
  add(
    "GUARANTEED_RETURNS",
    "Guaranteed money that cannot be guaranteed",
    30,
    !!moneyClaim,
    `The page promises "${moneyClaim.trim()}". No investment or income can be guaranteed, so this is a promise the operator cannot keep.`,
    "It guarantees money you will make. Nothing real can promise that.",
    "high"
  );

  // 4. Secrecy plus urgency plus a payment rail.
  const secrecy = has(text, SECRECY);
  const urgency = has(text, URGENCY);
  const money = has(text, MONEY_MOVEMENT);
  add(
    "SECRECY_URGENCY_MONEY",
    "Asks for secrecy, speed and an untraceable payment",
    30,
    secrecy && urgency && money,
    `The page combines a request to keep things secret with pressure to act immediately and a payment method that cannot be reversed. Legitimate businesses do not ask for all three at once.`,
    "It tells you to keep quiet, hurry, and pay in a way you cannot undo.",
    "high"
  );

  // 5. Long history claimed on a young domain.
  const claim = claimedYears(text, now);
  if (claim && ageDays !== null) {
    const realYears = Math.floor(ageDays / 365);
    add(
      "AGE_VS_CLAIM",
      "Claimed history longer than the domain has existed",
      20,
      claim.years > realYears + 3,
      `The page refers to "${claim.phrase.trim()}" (about ${claim.years} years), while the domain registration is roughly ${realYears} year${realYears === 1 ? "" : "s"} old.`,
      "It says it has been around for years, but the web address is new.",
      "high"
    );
  }

  // 6. Scale claims with nothing behind them.
  const scale = (text.match(/(millions? of (?:users|customers|members)|trusted by (?:millions|over [\d,]{3,})|[\d,]{5,}\+? (?:users|customers|members))/i) || [])[0] || "";
  if (scale) {
    add(
      "SCALE_CLAIM_UNSUPPORTED",
      "Large user numbers with no evidence",
      10,
      !ranked && (ageDays === null || ageDays < 365),
      `The page claims "${scale.trim()}", but the domain is ${ageDays === null ? "not in the independent popularity ranking" : `about ${Math.floor(ageDays / 30)} months old and not in the independent popularity ranking`}, so the numbers cannot be checked and do not fit the site's history.`,
      "It claims a huge number of users, but the site is new and not widely used.",
      "medium"
    );
  }

  // 7. A company that only offers a free mailbox.
  const freeMail = (text.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) || []).find((mail) => FREE_MAILBOXES.test(mail)) || "";
  if (freeMail && has(text, COMPANY_CLAIM)) {
    add(
      "FREE_MAILBOX_COMPANY",
      "Registered-sounding company reachable only by a free mailbox",
      10,
      true,
      `The page presents itself as a company but its only visible contact address is a free consumer mailbox (${freeMail}). Businesses that expect to be held to a contract use their own domain.`,
      "It calls itself a company but only gives a free email address.",
      "medium"
    );
  }

  // 8. Collects credentials with no way to reach a person. A published policy
  // page counts as a route to the operator, and a sign-in box alone is not a
  // demand for personal data.
  if ((formSignals.card || formSignals.password) && !contact.any && !hasPolicy) {
    add(
      "NO_CONTACT_CHANNEL",
      "Collects details with no way to contact anyone",
      10,
      true,
      "The page asks for account or payment details but publishes no email address, phone number or postal address, so there is no route to support or to a refund.",
      "It takes your details but gives you no way to contact a person.",
      "medium"
    );
  }

  // 9. A link farm dressed up as a page.
  if (links.length) {
    const own = host.replace(/^www\./i, "").toLowerCase();
    const others = new Set();
    for (const href of links) {
      try {
        const linkHost = new URL(href).hostname.replace(/^www\./i, "").toLowerCase();
        if (linkHost && linkHost !== own && !linkHost.endsWith("." + own) && !own.endsWith("." + linkHost)) others.add(linkHost);
      } catch {
        // ignore
      }
    }
    const thin = (text || "").length < 1500;
    add(
      "LINK_FARM",
      "Little content and a large spread of outside links",
      8,
      others.size >= 20 && thin,
      `The page carries very little of its own text (${(text || "").length} characters) but links out to ${others.size} different outside sites, which is the shape of a doorway page built to move visitors elsewhere.`,
      "There is almost no content here, just links pushing you to other sites.",
      "low"
    );
  }

  const failed = checks.filter((c) => c.status === "fail");
  const deduction = failed.reduce((sum, c) => sum + c.weight, 0);
  const score = Math.max(0, Math.min(100, 100 - deduction));
  const label =
    score >= 90 ? "Consistent" : score >= 75 ? "Mostly consistent" : score >= 50 ? "Questionable" : "Self-contradictory";

  return {
    score,
    label,
    checked: checks.length,
    failed: failed.length,
    checks,
    findings
  };
}
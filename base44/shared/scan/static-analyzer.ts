// Ported from https://github.com/TejusBhasin/SusOrBus-Basic-HC-Capitol (sus-or-bus/lib/static-analyzer.js)
// Layer C: Static Document Analysis.

import { classifyThirdParty } from "./trackers.ts";
import { evaluateObservationRules } from "./engine.ts";
import { phishing, findings, renderTemplate } from "./knowledge/index.ts";
import { matchSusKeywords, hasStrongScamPhrase } from "./susKeywords.ts";
import { registrableDomain } from "./registry.ts";
import { lookalikeBrand } from "./lookalike.ts";

const findingMap = new Map();
for (const f of findings.findings) {
  findingMap.set(f.id, f);
}

// Domains a brand actually operates. A brand fragment inside one of its own
// domains ("googlemail.com", "google-analytics.com") is the company itself,
// not a borrowed name, so those are never reported as impersonation.
const BRAND_OWNED = {
  google: ["google.com", "googlemail.com", "gmail.com", "googleapis.com", "google-analytics.com", "googlecommerce.com", "googletagmanager.com", "googletagservices.com", "googlesyndication.com", "googleadservices.com", "googleusercontent.com", "googlevideo.com", "gstatic.com", "youtube.com", "youtu.be", "doubleclick.net", "ggpht.com", "ytimg.com", "blogger.com", "android.com", "chrome.com", "google.org", "recaptcha.net", "1e100.net", "google.co.uk", "google.de", "google.fr", "google.ca", "google.com.au", "google.co.jp", "google.com.br", "google.es", "google.it", "google.nl", "google.co.in"],
  microsoft: ["microsoft.com", "microsoftonline.com", "microsoftstore.com", "microsoft365.com", "live.com", "live.net", "outlook.com", "hotmail.com", "msn.com", "bing.com", "bing.net", "office.com", "office.net", "office365.com", "windows.com", "windowsupdate.com", "skype.com", "skypeassets.com", "xbox.com", "xboxlive.com", "azure.com", "sharepoint.com", "onedrive.com", "msftncsi.com", "msftconnecttest.com", "msftauth.net", "msedge.net", "microsoft.co.uk", "microsoft.de", "microsoft.fr", "microsoft.ca", "microsoft.com.au", "microsoft.co.jp"],
  apple: ["apple.com", "icloud.com", "me.com", "itunes.com", "mzstatic.com", "cdn-apple.com", "appstore.com", "apple.co", "beats.com", "shazam.com"],
  paypal: ["paypal.com", "paypal.me", "paypalobjects.com", "paypal-community.com", "paypal.co.uk", "paypal.de", "paypal.fr", "paypal.ca", "paypal.com.au", "venmo.com", "braintreegateway.com"],
  amazon: ["amazon.com", "amazon.co.uk", "amazon.de", "amazon.fr", "amazon.ca", "amazon.com.au", "amazon.co.jp", "amazon.in", "amazon.es", "amazon.it", "amazon.nl", "amazon.com.br", "amazon.com.mx", "amazon.cn", "amazon.sg", "amazon.ae", "amazon.sa", "amazon.se", "amazon.pl", "amazon.com.tr", "amazon.co.za", "amazonaws.com", "media-amazon.com", "primevideo.com", "audible.com", "twitch.tv", "zappos.com", "wholefoodsmarket.com", "amzn.to"],
  netflix: ["netflix.com", "netflix.net", "nflxext.com", "nflximg.com", "nflxvideo.net", "netflix.co.uk", "netflix.de", "netflix.fr", "netflix.ca", "netflix.com.au", "netflix.co.jp", "netflix.com.br", "netflix.es", "netflix.it", "netflix.nl", "netflix.co.in"],
  chase: ["chase.com", "jpmorgan.com", "jpmorganchase.com", "chase.co.uk", "jpmorgan.co.uk"],
  bankofamerica: ["bankofamerica.com", "bofa.com", "ml.com"],
  wellsfargo: ["wellsfargo.com", "wf.com", "wellsfargoadvisors.com"],
  facebook: ["facebook.com", "fb.com", "fb.me", "fbcdn.net", "facebook.net", "messenger.com", "meta.com", "instagram.com", "whatsapp.com", "whatsapp.net", "oculus.com", "fbsbx.com", "facebookmail.com"],
  instagram: ["instagram.com", "cdninstagram.com", "ig.me", "facebook.com", "fbcdn.net"],
  coinbase: ["coinbase.com", "coinbase.co.uk", "coinbase.de", "coinbasepro.com", "cbhq.net"],
  binance: ["binance.com", "binance.us", "binance.cloud", "bnbstatic.com", "binance.org"],
  metamask: ["metamask.io", "metamask.com", "consensys.net", "consensys.io"],
  dhl: ["dhl.com", "dhl.de", "dhl.co.uk", "dhl.fr", "dhl.nl", "dhl.it", "dhl.es", "dhl.com.au", "dhl.ca", "dpdhl.com", "dhlparcel.com", "dhlexpress.com", "dhlglobalmail.com"],
  fedex: ["fedex.com", "fedex.co.uk", "fedex.ca", "fedex.com.au", "fedex.de", "fedex.fr", "fedex.nl", "fedex.it", "fedex.es", "fedex.com.mx", "fedex.com.br", "fedex.co.jp", "fedex.com.cn", "fedex.com.sg", "fedex.com.hk", "fedex.co.in", "fedex.ae", "fedex.co.za"],
  usps: ["usps.com", "usps.gov", "usps.org", "uspsdelivers.com", "uspsholdmail.com", "uspsmail.com"]
};

// Sign-in services a page may legitimately hand a password to.
const FEDERATION_HOSTS = ["okta.com", "oktapreview.com", "auth0.com", "onelogin.com", "pingidentity.com", "salesforce.com", "duosecurity.com", "login.gov", "microsoftonline.com", "google.com", "apple.com"];

function sharesBrand(a, b) {
  const ra = registrableDomain(a);
  const rb = registrableDomain(b);
  if (!ra || !rb) return false;
  if (ra === rb) return true;
  if (phishing.brands.some((brand) => ra.includes(brand) && rb.includes(brand))) return true;
  // A password handed to the parent brand's own domain ("dyndns.com" to
  // "dyn.com") stays with the same operator rather than going to a third party.
  const sourceLabel = ra.split(".")[0];
  const destinationLabel = rb.split(".")[0];
  return destinationLabel.length >= 3 && sourceLabel.startsWith(destinationLabel);
}

function isFederatedLogin(host, destinationHost) {
  if (sharesBrand(host, destinationHost)) return true;
  const dest = String(destinationHost || "").toLowerCase();
  return FEDERATION_HOSTS.some((known) => dest === known || dest.endsWith("." + known));
}

/**
 * Lightweight, safe HTML element and attribute tokenizer.
 */
export function parseHtmlElements(html) {
  const elements = [];
  const tagRegex = /<\/?([a-zA-Z0-9:-]+)((?:\s+[^'">\s=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*\/?>/g;
  const attrRegex = /([a-zA-Z0-9:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;

  let match;
  while ((match = tagRegex.exec(html)) !== null) {
    const rawTag = match[1].toLowerCase();
    const isClosing = match[0].startsWith("</");
    const rawAttrs = match[2] || "";

    const attributes = {};
    if (!isClosing && rawAttrs) {
      let attrMatch;
      while ((attrMatch = attrRegex.exec(rawAttrs)) !== null) {
        const attrName = attrMatch[1].toLowerCase();
        const attrVal = attrMatch[2] !== undefined ? attrMatch[2]
          : attrMatch[3] !== undefined ? attrMatch[3]
          : attrMatch[4] !== undefined ? attrMatch[4]
          : "";
        attributes[attrName] = attrVal;
      }
    }

    elements.push({
      tag: rawTag,
      isClosing,
      attributes,
      startIndex: match.index,
      endIndex: match.index + match[0].length
    });
  }

  return elements;
}

/**
 * Extracts visible plain text by stripping scripts, styles, comments, and tags.
 */
export function extractVisibleText(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Scans static HTML, collects observations, and evaluates them through the rule engine.
 */
export function analyzeStaticDocument(html, targetHost, finalUrl = "") {
  const elements = parseHtmlElements(html);
  const text = extractVisibleText(html).toLowerCase();

  // Document metadata
  let title = "";
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (titleMatch) {
    title = titleMatch[1].replace(/<[^>]+>/g, "").trim();
  }

  let metaRefreshContent = null;
  let canonicalUrl = null;

  // Trackers and script collections
  let inlineScriptsCount = 0;
  const externalScripts = [];
  const iframes = [];
  const forms = [];
  const thirdPartyTrackers = new Map();
  const scriptOrigins = new Set();

  for (let i = 0; i < elements.length; i++) {
    const el = elements[i];
    if (el.isClosing) continue;

    if (el.tag === "meta") {
      const httpEquiv = (el.attributes["http-equiv"] || "").toLowerCase();
      if (httpEquiv === "refresh") {
        metaRefreshContent = el.attributes["content"] || "";
      }
    } else if (el.tag === "link") {
      const rel = (el.attributes["rel"] || "").toLowerCase();
      if (rel === "canonical") {
        canonicalUrl = el.attributes["href"] || null;
      }
    } else if (el.tag === "script") {
      const src = el.attributes["src"];
      if (src) {
        externalScripts.push(src);
        try {
          const scriptUrl = new URL(src, finalUrl || "https://" + targetHost);
          scriptOrigins.add(scriptUrl.hostname.toLowerCase());
          const classification = classifyThirdParty(scriptUrl.href, targetHost);
          if (classification.isThirdParty) {
            thirdPartyTrackers.set(classification.domain, classification);
          }
        } catch {}
      } else {
        inlineScriptsCount++;
      }
    } else if (el.tag === "iframe") {
      const src = el.attributes["src"] || "";
      let isThirdParty = false;
      let frameHost = "";
      if (src && !src.startsWith("data:") && !src.startsWith("javascript:")) {
        try {
          const frameUrl = new URL(src, finalUrl || "https://" + targetHost);
          frameHost = frameUrl.hostname.toLowerCase();
          isThirdParty = frameHost !== targetHost && !frameHost.endsWith("." + targetHost);
        } catch {}
      }
      iframes.push({ src, isThirdParty, frameHost, sandbox: el.attributes["sandbox"] !== undefined });
    } else if (el.tag === "form") {
      const method = (el.attributes["method"] || "GET").toUpperCase();
      const action = el.attributes["action"] || "";
      let destinationUrl = null;
      let isCrossOrigin = false;
      let isInsecure = false;

      if (action) {
        try {
          destinationUrl = new URL(action, finalUrl || "https://" + targetHost);
          // A password box that hands off to the same brand's sign-in service,
          // or to a known identity provider, is ordinary federation rather than
          // a credential leaving the organization.
          isCrossOrigin = destinationUrl.hostname.toLowerCase() !== targetHost.toLowerCase() &&
            !destinationUrl.hostname.toLowerCase().endsWith("." + targetHost.toLowerCase()) &&
            !isFederatedLogin(targetHost, destinationUrl.hostname);
          isInsecure = destinationUrl.protocol === "http:";
        } catch {}
      }

      const inputs = [];
      let hasPassword = false;
      for (let j = i + 1; j < elements.length; j++) {
        if (elements[j].tag === "form" && elements[j].isClosing) break;
        if (elements[j].tag === "input" && !elements[j].isClosing) {
          const inputType = (elements[j].attributes["type"] || "text").toLowerCase();
          inputs.push(inputType);
          if (inputType === "password") hasPassword = true;
        }
      }

      forms.push({
        method,
        action,
        destinationUrl: destinationUrl ? destinationUrl.href : null,
        isCrossOrigin,
        isInsecure,
        hasPassword,
        inputs
      });
    }
  }

  // Evaluate form conditions
  const hasPasswordInput = /<input[^>]+type=["']password["']/i.test(html);
  const insecureForm = forms.find(f => f.hasPassword && (f.isInsecure || f.isCrossOrigin));

  // Script obfuscation check. A real build ships many script files; an
  // eval-unpacker does not, so a page with a normal bundle is never flagged for
  // one match inside its own bootstrap code.
  const bundleLike = externalScripts.length >= 5;
  const hasScriptObfuscation =
    !bundleLike &&
    /(?:eval\s*\(\s*(?:unescape|atob|decodeURIComponent)\s*\(|document\.write\s*\(\s*unescape\s*\()/i.test(html);

  // Scam language match against knowledge base catalog
  // Scam wording in the page text AND in the address itself — the address is
  // scanned so a bait-named domain is caught even if the page is empty.
  const matchedScamPhrases = [];
  for (const item of phishing.scamKeywords) {
    if (text.includes(item.phrase)) {
      matchedScamPhrases.push(item.phrase);
    }
  }
  // The address is matched without its query string: a search box's contents
  // are the visitor's words, not the site's.
  let addressOnly = finalUrl;
  try {
    const parsed = new URL(finalUrl);
    addressOnly = parsed.origin + parsed.pathname;
  } catch {
    // keep the raw address
  }
  for (const phrase of matchSusKeywords(text, addressOnly)) {
    if (!matchedScamPhrases.includes(phrase)) matchedScamPhrases.push(phrase);
  }

  // A challenge or login interstitial carries too few words to judge tone by,
  // so there only wording in the address itself still counts.
  if (text.trim().length < 200) {
    const address = String(finalUrl || "").toLowerCase();
    for (let i = matchedScamPhrases.length - 1; i >= 0; i--) {
      if (!address.includes(matchedScamPhrases[i])) matchedScamPhrases.splice(i, 1);
    }
  }

  // Domain structure & brand impersonation check
  const isIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(targetHost);
  const freeTld = phishing.freeTlds.some(tld => targetHost.endsWith("." + tld));
  const hyphens = (targetHost.match(/-/g) || []).length;
  const isLong = targetHost.replace(/\./g, "").length > 30;
  const hasUnusualDomainStructure = freeTld || hyphens >= 3 || isLong;

  // A brand only counts as borrowed when it is a fragment of a label rather
  // than the domain's own name. "about.google" and "paypal.co.uk" belong to the
  // brand; "paypal-secure.com" and "google.evil.com" do not.
  const hostLabels = targetHost.split(".");
  let brandMatched = null;
  let hasBrandImpersonation = false;
  const ownDomain = registrableDomain(targetHost);
  for (const b of phishing.brands) {
    if (!targetHost.includes(b)) continue;
    if ((BRAND_OWNED[b] || []).includes(ownDomain)) continue;
    const at = hostLabels.indexOf(b);
    if (at === -1) {
      brandMatched = b;
      hasBrandImpersonation = true;
      break;
    }
    const labelsAfter = hostLabels.length - at - 1;
    // 0: the brand is the TLD itself (about.google); 1: brand.com;
    // 2 with a two-letter middle label: brand.co.uk
    const brandOwnsHost = labelsAfter === 0 || labelsAfter === 1 || (labelsAfter === 2 && hostLabels[at + 1].length === 2);
    if (!brandOwnsHost) {
      brandMatched = b;
      hasBrandImpersonation = true;
      break;
    }
  }

  // A name that only imitates a brand: "paypa1" with a digit, or a Cyrillic
  // spelling of a familiar name. The disguise is the whole point of the domain.
  const lookalike = hasBrandImpersonation ? null : lookalikeBrand(targetHost);

  const thirdPartyFrames = iframes.filter(f => f.isThirdParty);

  // Marketing urgency ("last chance", "act now") is what every shop writes. It
  // counts as a scam signal only when the page also shows a deception
  // technique: a borrowed brand, a credential form aimed off-site, a bait-shaped
  // domain, or an obfuscated unpacker. Otherwise it stays a mild caution, so an
  // honest shop with a lazy developer is never rated SUS for its sale banner.
  const strongScamPhrase = hasStrongScamPhrase(matchedScamPhrases);
  // Obfuscated script is a code signal, not a claim in the copy: a bundled
  // tracker on an honest page must never turn sale wording into a scam verdict.
  const deceptionContext =
    hasBrandImpersonation || Boolean(lookalike) || Boolean(insecureForm) || hasUnusualDomainStructure;
  // Wording alone is thin evidence on a page: shops and news sites carry the
  // same phrases inside their ads. A page is rated for scam wording only when
  // that wording sits beside a real deception technique, or when the page is
  // short enough to be a lure and says something decisive.
  const pageTextLength = text.trim().length;
  const lureShaped = pageTextLength > 0 && pageTextLength < 1200;
  // On a normal page, wording alone is never decisive: shops, news sites and ad
  // slots carry the same phrases. It sinks the verdict only beside a deception
  // technique, or on a page short enough to be a lure.
  const scamIsDeception =
    (matchedScamPhrases.length > 0 && deceptionContext) ||
    (strongScamPhrase && lureShaped);

  // Build normalized observations object for the Rule Engine
  const observations = {
    targetHost,
    finalUrl,
    protocol: finalUrl.startsWith("https:") ? "https:" : "http:",
    isIpLiteral: isIp,
    hasUnusualDomainStructure,
    unusualDomainDetail: `Free TLD: ${freeTld}, Hyphen count: ${hyphens}, Length: ${targetHost.length}`,
    hasBrandImpersonation,
    brandMatched,
    hasPasswordInput,
    hasInsecureOrCrossOriginPasswordForm: Boolean(insecureForm),
    passwordFormAction: insecureForm ? insecureForm.action : "",
    passwordFormDestinationDetail: insecureForm ? (insecureForm.isInsecure ? "plain HTTP" : "cross-origin domain") : "",
    hasMetaRefresh: Boolean(metaRefreshContent),
    metaRefreshContent,
    scripts: {
      total: externalScripts.length + inlineScriptsCount,
      external: externalScripts.length,
      inline: inlineScriptsCount,
      distinctOrigins: Array.from(scriptOrigins)
    },
    hasScriptObfuscation,
    scriptObfuscationPattern: "eval(unescape(...)) or eval(atob(...)) unpacker",
    thirdPartyIframesCount: thirdPartyFrames.length,
    thirdPartyIframeDomains: thirdPartyFrames.map(f => f.frameHost || "external").slice(0, 3).join(", "),
    hasScamKeywords: scamIsDeception,
    hasWeakScamKeywords: !scamIsDeception && matchedScamPhrases.length > 0,
    scamPhrasesMatched: matchedScamPhrases.join(", ")
  };

  // Evaluate rules in Rule Engine
  const { findings: engineFindings } = evaluateObservationRules(observations);

  // Content topics analysis (deterministic word frequency)
  const topicFindings = [];
  const topics = {
    gambling: { level: "warning", words: ["casino", "jackpot", "odds", "wager", "poker", "betting", "roulette"] },
    crypto: { level: "warning", words: ["bitcoin", "crypto", "blockchain", "wallet", "token", "airdrop", "defi"] },
    finance: { level: "warning", words: ["loan", "interest rate", "credit score", "mortgage", "debt relief"] },
    adult: { level: "warning", words: ["adult content", "xxx", "webcam", "nsfw"] },
    shopping: { level: "good", words: ["cart", "checkout", "shipping", "add to cart", "order now", "free shipping"] },
    news: { level: "good", words: ["breaking news", "headlines", "subscribe", "editorial"] }
  };

  const countWord = (hay, w) => {
    const escaped = w.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
    const m = hay.match(new RegExp("\\b" + escaped + "\\b", "g"));
    return m ? m.length : 0;
  };

  const topicDef = findingMap.get("CONTENT_TOPIC_DETECTED");
  for (const [topic, info] of Object.entries(topics)) {
    const matched = info.words.map(w => ({ w, n: countWord(text, w) })).filter(h => h.n > 0);
    if (matched.length === 0) continue;
    // One incidental word is not a topic: "wallet" on a shoe shop, "token" in a
    // sign-in flow. Two distinct terms, used at least three times, is.
    const totalHits = matched.reduce((sum, h) => sum + h.n, 0);
    if (matched.length < 2 || totalHits < 3) continue;
    const evidenceStr = matched.map(h => `'${h.w}' x${h.n}`).join(", ");
    if (topicDef) {
      const vars = { topic, evidenceStr, title: title || "" };
      const fTitle = renderTemplate(topicDef.titleTemplate, vars);
      const fSummary = renderTemplate(topicDef.summaryTemplate, vars);
      const fEvidence = renderTemplate(topicDef.evidenceTemplate, vars);

      topicFindings.push({
        id: `topic-${topic}`,
        category: "topic",
        title: fTitle,
        summary: fSummary,
        evidence: fEvidence,
        whyItMatters: renderTemplate(topicDef.whyItMattersTemplate, vars),
        recommendation: renderTemplate(topicDef.recommendationTemplate, vars),
        severity: info.level === "good" ? "informational" : "low",
        confidence: "medium",
        source: topicDef.source,
        status: "detected",
        level: info.level,
        simple: fSummary,
        nerd: fEvidence
      });
    }
  }

  const lookalikeFindings = [];
  if (lookalike) {
    lookalikeFindings.push({
      id: 'REP_BRAND_LOOKALIKE',
      category: 'reputation',
      subcategory: 'domain',
      title: 'Address imitates a well-known brand',
      simpleTitle: 'The address copies a known name',
      summary: `The address spells ${lookalike.brand} with swapped characters (${targetHost}), which is how lookalike domains are built: at a glance it reads as the real brand.`,
      simpleSummary: `The address copies ${lookalike.brand} using swapped letters or characters, the usual way a fake site is made to look real.`,
      evidence: `Registrable domain: ${ownDomain}.`,
      whyItMatters: 'The real brand already owns its own name, so a name built to read the same can only be there to be mistaken for it.',
      simpleWhy: 'Real companies use their own name. This address copies it.',
      recommendation: 'Reach the service through its official address rather than this link.',
      simpleRecommendation: 'Close this and type the real site address yourself.',
      severity: 'high',
      confidence: 'high',
      source: 'Address Inspection',
      status: 'detected',
      level: 'bad',
      simple: `The address copies ${lookalike.brand} with swapped characters.`,
      nerd: `${targetHost} folds back to ${lookalike.brand}.`
    });
  }

  return {
    findings: [...engineFindings, ...topicFindings, ...lookalikeFindings],
    meta: {
      title,
      canonicalUrl,
      metaRefresh: metaRefreshContent
    },
    trackers: Array.from(thirdPartyTrackers.values()),
    scripts: observations.scripts,
    forms,
    iframes
  };
}
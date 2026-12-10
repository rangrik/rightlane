import type { Engine } from "$domain/rightlane";

/** A canned answer: the prototype has no engine, so it picks one of these. */
interface Canned {
  claude: string;
  chatgpt: string;
  remember?: string;
}

const BY_TOPIC: Record<string, Canned> = {
  explain: {
    claude:
      "People judge a price by comparing it with the first price they saw. If the first number is high, everything after it feels cheaper, even when nothing about the product changed.\n\nFor your deck: this is why the Enterprise plan earns its place on the page.",
    chatgpt:
      "In plain words: the first price sets the yardstick. A high first number makes the next ones look like a deal.\n\nOne next step: put the line “show the expensive plan first” on slide 3.",
    remember: "The Q1 deck uses anchoring as its main argument (slide 3).",
  },
  claim: {
    claude:
      "| Claim | Evidence in the article |\n| --- | --- |\n| Plan order changes what people buy | 31% more middle-plan buyers when Enterprise is listed first |\n| Discounts weaken the anchor | Median discount fell 22% → 17% with steady win rates |\n| Annual framing helps | Annual-default pages converted 12% better |\n\nThe evidence is observational: no controlled tests are described.",
    chatgpt:
      "**Main claim:** the first price shown sets the reference.\n\n**Evidence:** a review of 212 pricing pages and 1,400 sales calls, plus the 31% middle-plan figure.\n\n**Gap:** correlation only; the article does not say how companies were chosen.",
  },
  holes: {
    claude:
      "1. Companies that list Enterprise first may simply be bigger brands, which sell more middle plans anyway.\n2. “31% more buyers” has no base rate: 31% of what?\n3. Sales calls are recorded by the vendors that chose to share them.",
    chatgpt:
      "- Selection bias: who shared their 1,400 calls?\n- No control group for plan order.\n- Enterprise-first could hurt small buyers who bounce on a big number.",
  },
  todo: {
    claude:
      "1. Copy the 31% figure into slide 3 of the Q1 deck.\n2. Ask Maya whether Enterprise should lead the pricing page.\n\nStart with 1: it takes two minutes.",
    chatgpt:
      "One thing now: paste the 31% line into slide 3. Later: raise “Enterprise first?” with Maya in your next 1:1.",
  },
  future: {
    claude:
      "The first price a buyer sees sets the reference for every later number, so plan order and early discounts matter. You read this while building the Q1 pricing deck in December 2026.",
    chatgpt:
      "Anchoring: lead with the high plan, say list price before discounts, default to annual. Saved for the Q1 pricing deck.",
  },
  compare: {
    claude:
      "It agrees with your notes. [[Anchoring notes]] already says the Enterprise tier exists to make Team look reasonable, and [[Analyst report on discounting]] found vendors with public prices discount 9 points less.\n\nNew here: the 12% lift from annual-first billing, which answers the open question in your Anchoring notes.",
    chatgpt:
      "Matches [[Anchoring notes]] on Enterprise as a reference point. Adds one thing your notes lack: annual-default pages converted 12% better.",
  },
  discount: {
    claude:
      "The median first-year discount is 17% this year, down from 22%. You asked nearly this on Dec 8, and the benchmark said the same. The new point here is that companies cutting discounts kept their win rates.",
    chatgpt:
      "About 17% at the median, and falling. Teams that cut discounts did not lose deals, according to this article.",
  },
  anchor: {
    claude:
      "Yes. The article's numbers support leading with the expensive plan: 31% more buyers chose the middle plan when Enterprise came first. For your deck, that is the one figure to quote.",
    chatgpt:
      "It supports it: Enterprise-first pages sold 31% more middle plans. Quote that figure.",
    remember: "The Q1 deck uses anchoring as its main argument (slide 3).",
  },
  token: {
    claude:
      "Fifteen minutes is a common choice and matches Sam's review. On a password change, revoke every refresh token for that user; existing access tokens then die within fifteen minutes.\n\nOne next step: add that sentence to the RFC's Proposal section.",
    chatgpt:
      "Use 15-minute access tokens, and revoke all refresh tokens when a password changes. Put that in the RFC and reply to Sam.",
    remember: "Access tokens last 15 minutes; a password change revokes all refresh tokens.",
  },
  bank: {
    claude:
      "From your notes: discounts are shallower this year (17%, down from 22%, from your comment on the benchmark), and vendors with public prices discount less ([[Analyst report on discounting]]). Your decision log says annual billing is the default on the pricing page.",
    chatgpt:
      "Your Bank says: discounts are down to 17% (benchmark), public pricing means smaller discounts ([[Analyst report on discounting]]), and annual is your default (Decisions).",
  },
};

const DESK: Record<string, Canned> = {
  shape: {
    claude:
      "**Point:** You'll know what you pay before you talk to anyone.\n\n1. Three plans; most teams pick the middle one.\n2. Annual is the default: it's cheaper, and 400 of you asked for it in October.\n3. Why Enterprise is on the page at all (your next paragraph).\n\nYour draft already has all three. Paragraph one does too much; split it at “There are three plans”.",
    chatgpt:
      "Outline:\n\n- Hook: prices you can see before a sales call\n- Three plans, middle is the usual pick\n- Annual by default (cheaper; 400 survey answers)\n- Why Enterprise stays on the page",
  },
  sharpen: {
    claude:
      "> We rebuilt pricing so you know what you'll pay before you talk to anyone. There are three plans, and most teams pick the middle one. Annual billing is now the default: it's cheaper, and it's what 400 of you asked for in October.\n\nCut: “around one idea, which is that”, and the survey detail moved to the end of the sentence.",
    chatgpt:
      "> Pricing, rebuilt: see what you'll pay before you talk to us. Three plans; most teams choose the middle. Annual is the default because it's cheaper, and because 400 of you asked.\n\nCut about 40% of the words; kept every claim.",
  },
  question: {
    claude:
      "1. Who is this post for: current customers, or people comparing you with competitors?\n2. What should a reader do after reading it?\n3. Is Enterprise on the page to be bought, or to make Team look reasonable, and are you willing to say that?",
    chatgpt:
      "1. What's the one sentence you want people to remember?\n2. What did customers complain about before this change?\n3. Will you show prices in the post itself?",
  },
  decide: {
    claude:
      "**The decision:** explain the Enterprise plan honestly, or leave it unexplained.\n\n| Option | Cost |\n| --- | --- |\n| Say it anchors the page | Candid; some readers feel handled |\n| Say it's for large teams | Safe; a little evasive |\n| Don't mention it | Short; the question stays open |\n\nI'd pick the second, with one honest line: “most teams won't need it.”",
    chatgpt:
      "Options: (1) explain anchoring openly, (2) position Enterprise as for big teams, (3) skip it. Pick (2): it's true and keeps the post short.",
  },
  untangle: {
    claude:
      "**Next five minutes:** write the one sentence that says why Enterprise is on the page. Don't polish it.\n\nThen:\n1. Paste the 31% figure from the anchoring article under it.\n2. Send the draft to Maya with one question: “too candid?”",
    chatgpt:
      "Five minutes: write one sentence on why Enterprise exists. Then: add the 31% stat, then send to Maya.",
  },
  "check-maya": {
    claude:
      "1. **Line 1:** the point is in there but buried. Lead with “you'll see the price before you talk to us”.\n2. **“about four hundred answers”:** she'll ask for the exact number. It's 412 in your notes.\n3. **Enterprise paragraph:** she'll want to approve how candid this is before it ships.",
    chatgpt:
      "Maya would say: put the point first, use the exact survey number (412), and run the Enterprise paragraph past her.",
    remember: "Maya wants the point in the first line of anything she reviews.",
  },
  "check-customer": {
    claude:
      "1. **“the middle one is the one most teams pick”:** reads like a nudge. Say why they pick it.\n2. **Annual default:** “cheaper” needs a number, or it sounds like a lock-in.\n3. **Enterprise:** if nobody buys it, why is it there? They'll suspect a decoy.",
    chatgpt:
      "A skeptic would push on: the nudge toward the middle plan, an unquantified “cheaper”, and Enterprise looking like a decoy.",
  },
  "check-newcomer": {
    claude:
      "1. **“rebuilt pricing”:** rebuilt from what? One line on the old way helps.\n2. **“Enterprise plan”:** not explained yet in this draft.\n3. **“annual is the default”:** say what the default means on the page.",
    chatgpt:
      "Someone new won't know what changed, what Enterprise is, or what “default” means here. Add one line each.",
  },
};

const ANSWERS: Record<string, Canned> = { ...BY_TOPIC, ...DESK };

const KEYWORDS: ReadonlyArray<[RegExp, string]> = [
  [/discount/iu, "discount"],
  [/token|session|password|refresh|lifetime/iu, "token"],
  [/anchor|enterprise|first price|order/iu, "anchor"],
];

function quoted(prompt: string) {
  return /\[([^\]]{4,160})\]/u.exec(prompt)?.[1];
}

export function cannedAnswer(
  engine: Engine,
  question: string,
  prompt: string,
  topic?: string,
): { text: string; remember?: string } {
  let key = topic && ANSWERS[topic] ? topic : undefined;
  if (!key) key = KEYWORDS.find(([pattern]) => pattern.test(question))?.[1];
  const canned = key ? ANSWERS[key] : undefined;
  if (canned)
    return { text: canned[engine], ...(canned.remember ? { remember: canned.remember } : {}) };
  const quote = quoted(prompt);
  const about = quote ? `the passage “${quote}”` : "this page";
  return engine === "claude"
    ? {
        text: `This is a sample answer: the prototype has no engine yet. In the real app, Claude would answer “${question}” about ${about}, using your Brief and your current lane.\n\nOne next step would follow here.`,
      }
    : {
        text: `Sample answer from ChatGPT. In the real app it would answer “${question}” about ${about}, through the Codex app signed in to your ChatGPT plan.`,
      };
}

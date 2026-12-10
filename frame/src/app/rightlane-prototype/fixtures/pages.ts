import type { PageKind, SourceRef } from "$domain/rightlane";

/** A sample page the prototype draws in place of a real web page. */
export interface SamplePage {
  source: SourceRef;
  kind: PageKind;
  byline?: string;
  blocks: Block[];
}

type Block =
  | { t: "h1" | "h2" | "p" | "li" | "pull"; text: string }
  | { t: "comment"; who: string; when: string; text: string }
  | { t: "video"; text: string };

const src = (url: string, title: string): SourceRef => ({
  url,
  title,
  host: new URL(url).host,
});

export const ANCHORING = src(
  "https://pricing-notes.example/anchoring-in-b2b-saas",
  "Why the first price wins: anchoring in B2B SaaS",
);
export const BENCHMARK = src(
  "https://benchmarks.example/saas-discounting-2026",
  "2026 SaaS discounting benchmark",
);
export const RFC = src(
  "https://docs.internal.example/rfc/014-signed-tokens",
  "RFC 014: Move sessions to signed tokens",
);
export const ISSUE = src(
  "https://git.example/acme/app/issues/482",
  "Users logged out after every deploy · Issue #482",
);
export const LAUNCH = src(
  "https://docs.internal.example/launch/q1-checklist",
  "Q1 launch checklist",
);
export const VIDEO = src(
  "https://video.example/watch?v=lofi10h",
  "Lo-fi beats to focus to (10 hours)",
);

export const PAGES: SamplePage[] = [
  {
    source: ANCHORING,
    kind: "article",
    byline: "Lena Ortiz · Pricing Field Notes · 9 min read",
    blocks: [
      { t: "h1", text: ANCHORING.title },
      {
        t: "p",
        text: "Customers anchor on the first price they see. Every later number on the page is judged against it, which is why the order of your plans matters more than the plans themselves.",
      },
      {
        t: "p",
        text: "Over the last year we reviewed 212 pricing pages and listened to 1,400 recorded sales calls from 38 companies selling software to other businesses. The pattern was steady across categories, deal sizes and regions.",
      },
      { t: "h2", text: "The enterprise tier is an anchor, not a product" },
      {
        t: "p",
        text: "The enterprise tier is an anchor, not a product. Pages that listed a high-priced Enterprise plan first saw 31% more buyers choose the middle plan than pages that led with the cheapest one, even when almost nobody bought Enterprise.",
      },
      {
        t: "pull",
        text: "Show the expensive option first, and the middle option starts to look like the sensible one.",
      },
      {
        t: "p",
        text: "Sales teams told the same story. When a rep opened a call with the full list price before any discount, later concessions felt generous. When the first number mentioned was a discounted one, buyers treated it as the real price and pushed for more.",
      },
      { t: "h2", text: "Discounting erodes the anchor" },
      {
        t: "p",
        text: "Discount depth fell again this year. The median first-year discount on annual contracts dropped from 22% to 17%, and companies that cut discounts held their win rates steady.",
      },
      {
        t: "p",
        text: "The companies that struggled were the ones that discounted early and often. Their list prices stopped meaning anything, so each renewal started a new negotiation from the last discounted number.",
      },
      { t: "h2", text: "Annual or monthly: the framing problem" },
      {
        t: "p",
        text: "Showing the monthly price of an annual plan lowers the anchor without lowering revenue. Pages that defaulted to annual billing, with the monthly equivalent in large type, converted 12% better than pages that defaulted to monthly.",
      },
      { t: "h2", text: "What to do on Monday" },
      { t: "li", text: "Put your highest tier first, or at least make it visible on first load." },
      {
        t: "li",
        text: "Say the list price before you say any discount, on the page and on calls.",
      },
      { t: "li", text: "Default the toggle to annual and show the monthly equivalent." },
      {
        t: "li",
        text: "Track discount depth every quarter as a sign of how strong your anchor is.",
      },
    ],
  },
  {
    source: BENCHMARK,
    kind: "article",
    byline: "Benchmarks desk · Updated December 2026",
    blocks: [
      { t: "h1", text: BENCHMARK.title },
      {
        t: "p",
        text: "This benchmark covers 640 software companies with between 20 and 2,000 employees. Figures are medians unless noted.",
      },
      { t: "h2", text: "Headline numbers" },
      {
        t: "li",
        text: "Median first-year discount on annual contracts: 17%, down from 22% in 2025.",
      },
      { t: "li", text: "Share of deals with any discount: 58%, down from 66%." },
      { t: "li", text: "Net revenue retention for companies discounting under 10%: 112%." },
      { t: "li", text: "Net revenue retention for companies discounting over 25%: 96%." },
      { t: "h2", text: "Where discounts still happen" },
      {
        t: "p",
        text: "Multi-year commitments and competitive replacements remain the main reasons for deep discounts. Companies with a published price page discounted less than those that quoted every deal by hand.",
      },
    ],
  },
  {
    source: RFC,
    kind: "doc",
    byline: "Backend team · Draft · Last edited Tuesday",
    blocks: [
      { t: "h1", text: RFC.title },
      { t: "h2", text: "Problem" },
      {
        t: "p",
        text: "Sessions live in a single database table. Every request reads it, and every deploy that restarts the session service logs people out because in-memory sessions are lost.",
      },
      { t: "h2", text: "Proposal" },
      {
        t: "p",
        text: "Replace stored sessions with short-lived signed access tokens and long-lived refresh tokens. Access tokens are checked without a database read. Refresh tokens are stored, rotate on every use, and can be revoked.",
      },
      {
        t: "p",
        text: "The open question is the access token lifetime. Shorter lifetimes limit the damage of a stolen token but add refresh traffic; longer ones do the opposite.",
      },
      { t: "h2", text: "Rollout" },
      { t: "li", text: "Ship token issuing behind a flag, alongside existing sessions." },
      { t: "li", text: "Move the web app, then the mobile app, to tokens." },
      { t: "li", text: "Remove the sessions table after two releases with no reads." },
      { t: "h2", text: "Review" },
      {
        t: "comment",
        who: "Sam",
        when: "Tue",
        text: "Fifteen minutes feels right for access tokens. What happens to a refresh token when a password changes?",
      },
    ],
  },
  {
    source: ISSUE,
    kind: "issue",
    byline: "Opened 6 days ago · bug · auth",
    blocks: [
      { t: "h1", text: ISSUE.title },
      {
        t: "comment",
        who: "support-bot",
        when: "6 days ago",
        text: "Eleven customers reported being signed out after Tuesday's deploy. Two lost unsaved work in the editor.",
      },
      {
        t: "comment",
        who: "Sam",
        when: "5 days ago",
        text: "Root cause: the session service keeps sessions in memory between writes. A restart drops anything not flushed yet. RFC 014 removes the problem; a quick fix is to flush on shutdown.",
      },
      {
        t: "comment",
        who: "You",
        when: "4 days ago",
        text: "Agreed on the quick fix for now. I'll link this issue from the RFC.",
      },
    ],
  },
  {
    source: LAUNCH,
    kind: "doc",
    byline: "Marketing · Shared with you",
    blocks: [
      { t: "h1", text: LAUNCH.title },
      { t: "li", text: "Final pricing page copy, signed off by Maya" },
      { t: "li", text: "Launch post: first draft by Monday" },
      { t: "li", text: "Customer quotes: three, approved for use" },
      { t: "li", text: "Email to the beta list, scheduled for launch morning" },
    ],
  },
  {
    source: VIDEO,
    kind: "video",
    byline: "Chill Channel · 4.1M views",
    blocks: [
      { t: "video", text: "Lo-fi beats to focus to" },
      { t: "h1", text: VIDEO.title },
      {
        t: "p",
        text: "Up next: 47 more videos picked for you. Autoplay is on.",
      },
    ],
  },
];

export function pageFor(url: string): SamplePage | undefined {
  return PAGES.find((page) => page.source.url === url);
}

/** The page's text as Margin and Echo read it. */
export function pageText(page: SamplePage): string {
  return page.blocks.map((block) => block.text).join("\n\n");
}

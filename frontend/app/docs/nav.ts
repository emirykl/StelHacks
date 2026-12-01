/**
 * Every docs page, in reading order.
 *
 * One list rather than a folder scan, because the order is an argument: the
 * concepts come before the guides since every guide leans on them, and the
 * previous and next links at the foot of each page walk this same list.
 */

export interface DocPage {
  slug: string;
  title: string;
  /** One line, for cards, search results and the page's own lead. */
  summary: string;
  /** Extra words a search should match that the title does not contain. */
  keywords?: string;
}

export interface DocGroup {
  name: string;
  pages: DocPage[];
}

export const GROUPS: DocGroup[] = [
  {
    name: "Get started",
    pages: [
      {
        slug: "introduction",
        title: "Introduction",
        summary: "A hackathon platform where the rules, the money and the result are on chain.",
        keywords: "overview what is stelhacks",
      },
      {
        slug: "quickstart",
        title: "Quickstart",
        summary: "From signing in to submitting a project, in five steps.",
        keywords: "start begin wallet sign in apply",
      },
      {
        slug: "how-it-works",
        title: "How it works",
        summary: "Two contracts, one locked document and nine stages that only move forward.",
        keywords: "architecture overview contracts",
      },
    ],
  },
  {
    name: "Concepts",
    pages: [
      {
        slug: "constitution",
        title: "The constitution",
        summary: "Everything that decides an outcome, hashed and frozen at the lock.",
        keywords: "rules lock hash digest frozen",
      },
      {
        slug: "lifecycle",
        title: "Lifecycle",
        summary: "The stages a hackathon passes through, and what each one opens.",
        keywords: "phases stages draft funding open screening judging reveal settlement",
      },
      {
        slug: "prize-vault",
        title: "Prize vault",
        summary: "Where the prize sits, who can add to it and why nobody can take it out.",
        keywords: "money usdc deposit payout escrow",
      },
      {
        slug: "sealed-judging",
        title: "Sealed judging",
        summary: "Scorecards nobody can read until all of them open at once.",
        keywords: "judges scores merkle seal reveal receipt",
      },
      {
        slug: "community-vote",
        title: "Community vote",
        summary: "Ten points per wallet, cast under seal inside the judging window.",
        keywords: "ballot voting crowd points",
      },
      {
        slug: "ranking",
        title: "Ranking and payouts",
        summary: "How the contract computes the winners and pays every team member.",
        keywords: "results ties winners split prize settle",
      },
    ],
  },
  {
    name: "Guides",
    pages: [
      {
        slug: "organizers",
        title: "For organizers",
        summary: "Apply, write the rules, fund the vault and run the event.",
        keywords: "create hackathon organizer apply manage",
      },
      {
        slug: "judges",
        title: "For judges",
        summary: "Score under seal, with or without the AI review, and keep your receipt.",
        keywords: "judge scorecard ai review receipt",
      },
      {
        slug: "builders",
        title: "For builders",
        summary: "Read the rules, apply, build and submit before the deadline.",
        keywords: "hacker participant submit project",
      },
      {
        slug: "teams",
        title: "Teams",
        summary: "Invitations, requests to join and why both need two signatures.",
        keywords: "team invite request captain members",
      },
      {
        slug: "sponsors",
        title: "For sponsors",
        summary: "Add to a prize, back a place or propose a track of your own.",
        keywords: "sponsor donate contribute backer track wall",
      },
    ],
  },
  {
    name: "Trust and limits",
    pages: [
      {
        slug: "discretion",
        title: "Organizer discretion",
        summary: "Extensions, disqualification and cancellation, bounded before the lock.",
        keywords: "extend deadline disqualify appeal cancel refund",
      },
      {
        slug: "data",
        title: "What we store",
        summary: "What lives in our database, and why it is never the authority.",
        keywords: "supabase database privacy off chain",
      },
      {
        slug: "verify",
        title: "Verify it yourself",
        summary: "Check a hackathon's rules, money and result without trusting us.",
        keywords: "audit explorer proof check",
      },
    ],
  },
  {
    name: "Resources",
    pages: [
      {
        slug: "fees",
        title: "Fees",
        summary: "What StelHacks charges, and how it is written into the rules.",
        keywords: "pricing fee percent free cost",
      },
      {
        slug: "contracts",
        title: "Contracts",
        summary: "The deployed contracts and where to read them.",
        keywords: "testnet address soroban deployment",
      },
      {
        slug: "faq",
        title: "FAQ",
        summary: "Short answers to the questions people ask first.",
        keywords: "questions help",
      },
      {
        slug: "glossary",
        title: "Glossary",
        summary: "The words this product uses, and what each one means here.",
        keywords: "terms definitions",
      },
    ],
  },
];

export const PAGES: (DocPage & { group: string })[] = GROUPS.flatMap((group) =>
  group.pages.map((page) => ({ ...page, group: group.name })),
);

/** The introduction lives at /docs itself, so the section has a front door. */
export function hrefOf(slug: string): string {
  return slug === "introduction" ? "/docs" : `/docs/${slug}`;
}

export function pageOf(slug: string) {
  return PAGES.find((page) => page.slug === slug);
}

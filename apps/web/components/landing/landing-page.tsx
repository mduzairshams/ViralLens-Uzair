import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  FileText,
  Lock,
  MessageSquare,
  Search,
} from "lucide-react";
import { InsighterWordmark } from "@/components/brand/insighter-logo";
import { Button } from "@/components/ui/button";
import { BRAND } from "@/lib/brand";

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Upload",
    description:
      "Add PDFs to a private, user-isolated archive. Every file is validated and stored in your own protected workspace.",
  },
  {
    step: "02",
    title: "Understand",
    description:
      "Text is extracted in reading order with page numbers preserved, segmented into coherent chunks, and indexed as semantic vectors.",
  },
  {
    step: "03",
    title: "Discover",
    description:
      "Ask questions in plain language. Insighter retrieves relevant passages and writes concise answers with clickable page citations.",
  },
] as const;

const CAPABILITIES = [
  {
    title: "Document intelligence",
    description:
      "Page-aware PDF extraction preserves structure, headings, and tabular data for accurate downstream retrieval.",
    icon: FileText,
  },
  {
    title: "Contextual conversations",
    description:
      "Ask follow-up questions that build on prior turns while re-verifying every claim against retrieved document passages.",
    icon: MessageSquare,
  },
  {
    title: "Semantic search",
    description:
      "Vector similarity search surfaces relevant excerpts by meaning—even when exact keywords differ.",
    icon: Search,
  },
  {
    title: "Verifiable citations",
    description:
      "Every factual claim links directly to its source document, page range, and highlighted excerpt.",
    icon: BookOpen,
  },
  {
    title: "Private document management",
    description:
      "Row-level security and per-user storage isolation ensure your files and conversations remain strictly yours.",
    icon: Lock,
  },
] as const;

export function LandingPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Public Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/" aria-label={BRAND.name}>
            <InsighterWordmark variant="dark" size="md" />
          </Link>

          <nav
            aria-label="Landing navigation"
            className="hidden items-center gap-7 text-sm font-medium text-muted-foreground md:flex"
          >
            <a
              href="#how-it-works"
              className="transition-colors hover:text-foreground"
            >
              How it works
            </a>
            <a
              href="#capabilities"
              className="transition-colors hover:text-foreground"
            >
              Capabilities
            </a>
            <a
              href="#citations"
              className="transition-colors hover:text-foreground"
            >
              Citations
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link href="/login">
              <Button variant="ghost" size="sm">
                Sign in
              </Button>
            </Link>
            <Link href="/signup">
              <Button size="sm">Get Started</Button>
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* 1. Hero Section */}
        <section className="mx-auto max-w-6xl px-4 pb-16 pt-16 sm:px-6 sm:pt-24 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
              {BRAND.name} · {BRAND.tagline}
            </p>
            <h1 className="mt-4 font-serif text-4xl leading-[1.1] tracking-tight text-foreground sm:text-5xl lg:text-[56px]">
              Your documents hold answers. Find them.
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              Upload your documents, ask questions in plain language, and get
              answers grounded in the information that matters — with sources
              you can verify.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link href="/signup">
                <Button size="lg">
                  <span>Get Started</span>
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <a href="#workspace-preview">
                <Button variant="outline" size="lg">
                  Explore the Workspace
                </Button>
              </a>
            </div>
          </div>

          {/* 2. Product Workspace Preview (Static Illustrative Composition) */}
          <div
            id="workspace-preview"
            aria-label="Insighter workspace preview"
            className="mt-14 overflow-hidden rounded-md border border-border bg-card"
          >
            {/* Preview Window Header */}
            <div className="flex items-center justify-between border-b border-border bg-background/70 px-4 py-2.5">
              <div className="flex items-center gap-6">
                <InsighterWordmark variant="dark" size="sm" />
                <div className="hidden items-center gap-5 text-xs text-muted-foreground sm:flex">
                  <span>Overview</span>
                  <span>Documents</span>
                  <span className="font-semibold text-foreground">Chat</span>
                </div>
              </div>
              <span className="text-[11px] text-muted-foreground">
                Scope: q3-operations-review.pdf
              </span>
            </div>

            {/* Preview Split Workspace (75% reading / 25% source context) */}
            <div className="grid lg:grid-cols-12">
              <div className="space-y-5 p-6 sm:p-8 lg:col-span-8 lg:border-r lg:border-border">
                {/* User prompt */}
                <div className="border-l-2 border-[#111111] pl-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Question
                  </p>
                  <p className="mt-1 text-sm font-medium text-foreground">
                    What were the main operational findings and delivery
                    timelines in the Q3 review?
                  </p>
                </div>

                {/* Grounded research response */}
                <div className="space-y-3 text-sm leading-relaxed text-foreground">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Grounded Answer
                  </p>
                  <p>
                    The Q3 review reports a{" "}
                    <strong className="font-semibold">
                      31% reduction in median processing latency
                    </strong>{" "}
                    following the August indexing rollout{" "}
                    <span className="inline-flex items-center rounded border border-[#111111]/25 bg-background px-1.5 py-0.5 text-[11px] font-medium">
                      [Source 1]
                    </span>
                    .
                  </p>
                  <ul className="list-disc space-y-1.5 pl-5 text-muted-foreground">
                    <li>
                      <span className="text-foreground">
                        Phase 2 regional migration completed on September 18
                        with zero data loss
                      </span>{" "}
                      <span className="inline-flex items-center rounded border border-[#111111]/25 bg-background px-1.5 py-0.5 text-[11px] font-medium text-foreground">
                        [Source 1]
                      </span>
                    </li>
                    <li>
                      <span className="text-foreground">
                        Remaining archival backfill is scheduled for Q4 Week 3
                      </span>{" "}
                      <span className="inline-flex items-center rounded border border-[#111111]/25 bg-background px-1.5 py-0.5 text-[11px] font-medium text-foreground">
                        [Source 2]
                      </span>
                    </li>
                  </ul>
                </div>
              </div>

              {/* Contextual Source Panel Preview */}
              <div className="border-t border-border bg-background/50 p-6 lg:col-span-4 lg:border-t-0">
                <div className="flex items-center justify-between border-b border-border pb-3">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Source Context
                  </span>
                  <span className="rounded bg-[#111111] px-2 py-0.5 text-[10px] font-medium text-white">
                    Source 1
                  </span>
                </div>
                <div className="mt-4 space-y-3">
                  <div>
                    <p className="text-xs font-semibold text-foreground">
                      q3-operations-review.pdf
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Page 4 · Chunk 7
                    </p>
                  </div>
                  <div className="rounded border border-[#111111] bg-card p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Highlighted Excerpt
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-foreground">
                      “Following the August indexing rollout, median processing
                      latency declined by 31%. Regional migration concluded on
                      September 18 with zero data loss.”
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. How Insighter Works */}
        <section
          id="how-it-works"
          className="border-t border-border bg-card py-16 sm:py-20"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-xl">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Workflow
              </p>
              <h2 className="mt-2 font-serif text-3xl tracking-tight text-foreground">
                From raw PDFs to traceable insight
              </h2>
            </div>

            <div className="mt-10 grid gap-8 md:grid-cols-3">
              {WORKFLOW_STEPS.map((item) => (
                <div
                  key={item.step}
                  className="border-t border-[#111111]/20 pt-5"
                >
                  <span className="font-mono text-xs text-muted-foreground">
                    {item.step}
                  </span>
                  <h3 className="mt-2 text-base font-semibold text-foreground">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 4. Key Capabilities */}
        <section
          id="capabilities"
          className="border-t border-border bg-background py-16 sm:py-20"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="grid gap-12 lg:grid-cols-12">
              <div className="lg:col-span-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  Capabilities
                </p>
                <h2 className="mt-2 font-serif text-3xl tracking-tight text-foreground">
                  Built for serious document work
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                  Every layer—from private storage to vector retrieval and
                  inline citations—is designed for clarity and control.
                </p>
              </div>

              <div className="divide-y divide-border border-y border-border lg:col-span-8">
                {CAPABILITIES.map((cap) => {
                  const Icon = cap.icon;
                  return (
                    <div
                      key={cap.title}
                      className="flex items-start gap-4 py-5"
                    >
                      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded border border-border bg-card text-foreground">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold text-foreground">
                          {cap.title}
                        </h3>
                        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                          {cap.description}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* 5. Why Source-Backed Answers Matter */}
        <section
          id="citations"
          className="border-t border-border bg-[#111111] py-16 text-white sm:py-20"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-7">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-400">
                  Grounded by Design
                </p>
                <h2 className="mt-2 font-serif text-3xl tracking-tight text-white sm:text-4xl">
                  Answers you can verify, not guesses you have to trust.
                </h2>
                <p className="mt-4 text-sm leading-relaxed text-neutral-300 sm:text-base">
                  General-purpose chat tools blend training memory with
                  speculation. Insighter restricts answers strictly to passages
                  retrieved from your uploaded files—and surfaces the exact
                  page and excerpt beside every claim.
                </p>
              </div>

              <div className="space-y-3 rounded-md border border-neutral-800 bg-[#181818] p-6 text-xs text-neutral-300 lg:col-span-5">
                <p className="font-semibold text-white">
                  What happens when evidence is missing?
                </p>
                <p className="leading-relaxed">
                  If your documents do not contain enough information to answer
                  a question, Insighter explicitly states that the answer cannot
                  be found rather than fabricating facts, dates, or citations.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 6. Final CTA */}
        <section className="border-t border-border bg-card py-16 sm:py-20">
          <div className="mx-auto max-w-3xl px-4 text-center sm:px-6">
            <h2 className="font-serif text-3xl tracking-tight text-foreground">
              Turn complex documents into clear, traceable insights.
            </h2>
            <p className="mt-3 text-sm text-muted-foreground">
              Create your private workspace and upload your first PDF in
              seconds.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link href="/signup">
                <Button size="lg">
                  <span>Get Started</span>
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link href="/login">
                <Button variant="outline" size="lg">
                  Sign in
                </Button>
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* 7. Refined Footer */}
      <footer className="border-t border-border bg-background py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-xs text-muted-foreground sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <InsighterWordmark variant="dark" size="sm" />
            <span>·</span>
            <span>{BRAND.tagline}</span>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/login" className="hover:text-foreground">
              Sign in
            </Link>
            <Link href="/signup" className="hover:text-foreground">
              Create account
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

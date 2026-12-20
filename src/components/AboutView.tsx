import { useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookmarkCheck,
  Briefcase,
  Compass,
  Eye,
  GitCompareArrows,
  GraduationCap,
  HeartHandshake,
  Lightbulb,
  ListChecks,
  MessageSquare,
  Scale,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import { BrandMark } from './BrandMark.tsx';
import tirumalaHeroImg from '../assets/images/tirumala_sunrise_hero_1797681381496.jpg';
import sriVenkateswaraImg from '../assets/images/sri_venkateswara_devotional_1797759526850.jpg';
import futureMirrorImg from '../assets/images/sv_future_mirror_visual_1797759526704.jpg';

interface AboutViewProps {
  onBack: () => void;
  onExploreFutureMirror: () => void;
}

const SECTION_LINKS = [
  { id: 'about-welcome', label: 'Overview' },
  { id: 'about-founder', label: 'Founder' },
  { id: 'about-inspiration', label: 'Inspiration' },
  { id: 'about-purpose', label: 'Purpose' },
  { id: 'about-future-mirror', label: 'Future Mirror' },
  { id: 'about-vision-mission', label: 'Vision & Mission' },
];

const PURPOSE_ITEMS = [
  { icon: Sparkles, text: 'Make AI accessible and useful.' },
  { icon: GraduationCap, text: 'Help students with learning and education.' },
  { icon: Briefcase, text: 'Support professionals with productivity.' },
  { icon: TrendingUp, text: 'Help businesses explore AI-powered solutions.' },
  { icon: Lightbulb, text: 'Encourage creativity and innovation.' },
  { icon: Scale, text: 'Help users make informed decisions.' },
  { icon: Compass, text: 'Create new and meaningful AI experiences.' },
];

const FUTURE_MIRROR_FEATURES = [
  {
    number: '01',
    icon: MessageSquare,
    title: 'Future Conversations',
    desc: 'Users can naturally talk with AI about their future, dreams, ambitions, career, education, business and personal goals.',
  },
  {
    number: '02',
    icon: Compass,
    title: 'Explore Possible Futures',
    desc: 'AI helps users explore three different possibilities:',
    bullets: ['Best Possible Future', 'Most Likely Future', 'Risk Future'],
  },
  {
    number: '03',
    icon: GitCompareArrows,
    title: 'Compare Decisions',
    desc: 'Users can explore advantages, disadvantages, opportunities, challenges and possible outcomes of different choices.',
  },
  {
    number: '04',
    icon: ListChecks,
    title: 'Build an Action Plan',
    desc: 'AI can help users create practical plans with daily tasks, weekly goals and long-term milestones.',
  },
  {
    number: '05',
    icon: BookmarkCheck,
    title: 'Future Tracking',
    desc: 'Users can review their decisions, track progress and reflect on how their actual journey compares with their original plans.',
  },
  {
    number: '06',
    icon: Sparkles,
    title: 'Personalized Guidance',
    desc: 'AI can use relevant conversation context to provide more meaningful recommendations.',
  },
];

const MISSION_ITEMS = [
  'Build useful and innovative AI experiences.',
  'Make technology easier to access.',
  'Encourage learning and creativity.',
  'Support students, professionals and businesses.',
  'Help people explore new possibilities.',
  'Continuously improve our AI platform.',
  'Build technology with responsibility and purpose.',
];

export function AboutView({ onBack, onExploreFutureMirror }: AboutViewProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [heroFailed, setHeroFailed] = useState(false);
  const [deityFailed, setDeityFailed] = useState(false);
  const [mirrorFailed, setMirrorFailed] = useState(false);

  const scrollToSection = (id: string) => {
    const container = scrollContainerRef.current;
    const target = container?.querySelector<HTMLElement>(`#${id}`);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div
      ref={scrollContainerRef}
      className="sv-fade-in h-full overflow-y-auto scroll-smooth bg-[var(--bg-canvas)] px-4 py-6 sm:px-8 sm:py-8"
    >
      <div className="mx-auto max-w-5xl space-y-12 pb-16 sm:space-y-16">
        {/* Top Navigation Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--accent-gold)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to chat
          </button>

          <nav aria-label="About page sections" className="flex flex-wrap items-center gap-1">
            {SECTION_LINKS.map((link) => (
              <button
                key={link.id}
                type="button"
                onClick={() => scrollToSection(link.id)}
                className="cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--accent-gold)]"
              >
                {link.label}
              </button>
            ))}
          </nav>
        </div>

        {/* SECTION 1: WELCOME TO SV AI */}
        <section
          id="about-welcome"
          className="relative overflow-hidden rounded-3xl border border-[var(--border-strong)] bg-[#08080a] shadow-[var(--shadow-soft)]"
        >
          {!heroFailed ? (
            <img
              src={tirumalaHeroImg}
              alt="Traditional Dravidian temple tower silhouetted against a golden sunrise over forested hills"
              onError={() => setHeroFailed(true)}
              className="h-64 w-full object-cover sm:h-80 lg:h-96"
            />
          ) : (
            <div className="h-64 w-full bg-gradient-to-br from-[#0b0b0c] via-[#1c1608] to-[#0b0b0c] sm:h-80 lg:h-96" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#08080a] via-[#08080a]/65 to-black/25" />

          <div className="relative -mt-44 px-6 pb-8 sm:-mt-52 sm:px-10 sm:pb-12">
            <div className="flex items-center gap-4">
              <BrandMark size="lg" />
              <div>
                <p className="text-[11px] font-semibold tracking-[0.22em] text-[#e5c678] uppercase">
                  Sri Venkateswara Artificial Intelligence
                </p>
                <h1 className="mt-1 font-[var(--font-display)] text-3xl font-semibold tracking-wider text-[#f7f4ec] sm:text-5xl">
                  ABOUT SV AI
                </h1>
              </div>
            </div>

            <p className="mt-4 font-[var(--font-display)] text-lg font-medium tracking-wide text-[#dfc27e] sm:text-xl">
              &ldquo;An Idea. A Vision. A Journey Towards the Future.&rdquo;
            </p>

            <div className="mt-5 max-w-3xl space-y-3 text-sm leading-relaxed text-[#e6e2d8] sm:text-[15px]">
              <p>Welcome to SV AI &ndash; Sri Venkateswara Artificial Intelligence.</p>
              <p>
                SV AI is an innovative AI platform created with the vision of bringing intelligent
                conversations, creativity, learning and future-oriented thinking together in one
                place.
              </p>
              <p className="text-[var(--text-secondary)]">
                Our goal is to make artificial intelligence more useful, accessible and meaningful
                for students, professionals, businesses and everyone who wants to explore the
                possibilities of AI.
              </p>
            </div>
          </div>
        </section>

        {/* SECTION 2: FOUNDER – THE PERSON BEHIND SV AI */}
        <section
          id="about-founder"
          className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-10"
        >
          <div className="grid gap-8 lg:grid-cols-[260px_minmax(0,1fr)] lg:items-center">
            {/* Typographic Monogram Crest (No fake portrait generated) */}
            <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--border-strong)] bg-gradient-to-b from-[#17130a] to-[#0a0a0c] px-6 py-9 text-center">
              <div className="flex h-24 w-24 items-center justify-center rounded-full border border-[#c9a24b]/60 bg-[#0d0c09] shadow-inner">
                <span className="font-[var(--font-display)] text-2xl font-semibold tracking-[0.14em] text-[#dfc27e]">
                  GBS
                </span>
              </div>
              <div className="mt-5 h-px w-14 bg-gradient-to-r from-transparent via-[#c9a24b] to-transparent" />
              <p className="mt-4 font-[var(--font-display)] text-base font-semibold tracking-wider text-[#f4efe2]">
                GURRAPUSALA BHARADWAJ SAI
              </p>
              <p className="mt-1.5 text-xs font-medium text-[#dfc27e]">
                Founder &amp; Creator of SV AI
              </p>
            </div>

            <div>
              <p className="text-[11px] font-semibold tracking-[0.2em] text-[var(--accent-gold)] uppercase">
                Founder Story
              </p>
              <h2 className="mt-2 font-[var(--font-display)] text-2xl font-semibold tracking-wide text-[var(--text-primary)] sm:text-3xl">
                THE PERSON BEHIND SV AI
              </h2>

              <div className="mt-5 space-y-3.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                <p className="font-medium text-[var(--text-primary)]">
                  Every great creation begins with an idea.
                </p>
                <p>
                  SV AI is a journey driven by curiosity, creativity and the ambition to build
                  something meaningful in the world of artificial intelligence.
                </p>
                <p>
                  <span className="font-semibold text-[#dfc27e]">
                    GURRAPUSALA BHARADWAJ SAI
                  </span>{' '}
                  started this project with a vision to create an AI platform that goes beyond
                  ordinary conversations.
                </p>
                <p>
                  The ambition is to bring different AI experiences together in one place and help
                  people learn, explore, create, solve problems and discover new possibilities.
                </p>
                <p className="text-[var(--text-primary)]">
                  SV AI represents a continuous journey of innovation, learning and improvement.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 3: WHY THE NAME SRI VENKATESWARA? */}
        <section
          id="about-inspiration"
          className="overflow-hidden rounded-3xl border border-[#c9a24b]/40 bg-gradient-to-br from-[#0e0c08] via-[#0a0a0c] to-[#08080a]"
        >
          <div className="grid gap-0 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:items-center">
            <div className="relative bg-[#070708]">
              {!deityFailed ? (
                <img
                  src={sriVenkateswaraImg}
                  alt="Respectful golden devotional illustration inspired by Lord Sri Venkateswara inside a traditional Dravidian arch"
                  onError={() => setDeityFailed(true)}
                  className="h-full max-h-[460px] w-full object-contain object-center p-4 sm:p-6"
                />
              ) : (
                <div className="flex min-h-[300px] items-center justify-center p-10">
                  <BrandMark size="lg" />
                </div>
              )}
            </div>

            <div className="space-y-4 p-6 sm:p-10">
              <p className="text-[11px] font-semibold tracking-[0.2em] text-[#dfc27e] uppercase">
                Spiritual Inspiration
              </p>
              <h2 className="font-[var(--font-display)] text-2xl font-semibold tracking-wide text-[#f7f4ec] sm:text-3xl">
                WHY SRI VENKATESWARA?
              </h2>
              <div className="h-px w-16 bg-gradient-to-r from-[#c9a24b] to-transparent" />

              <div className="space-y-3.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                <p>The name SV AI is inspired by Sri Venkateswara.</p>
                <p>
                  Sri Venkateswara represents the inspiration and identity behind this project.
                </p>
                <p>
                  The name carries a meaningful connection to faith, hope, guidance and positive
                  aspirations.
                </p>
                <p>
                  This inspiration reminds us to approach technology with responsibility, purpose
                  and a desire to create something meaningful.
                </p>
              </div>

              <div className="rounded-xl border border-[var(--border-subtle)] bg-black/40 p-4 text-xs leading-relaxed text-[var(--text-muted)]">
                SV AI is an independent technology project inspired by this name. It is not
                officially affiliated with Tirumala Tirupati Devasthanams, any temple, or any
                religious institution.
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 4: WHY WE BUILT SV AI */}
        <section id="about-purpose" className="space-y-6">
          <div className="max-w-3xl">
            <p className="text-[11px] font-semibold tracking-[0.2em] text-[var(--accent-gold)] uppercase">
              Our Purpose
            </p>
            <h2 className="mt-2 font-[var(--font-display)] text-2xl font-semibold tracking-wide text-[var(--text-primary)] sm:text-3xl">
              WHY SV AI EXISTS
            </h2>
            <div className="mt-4 space-y-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
              <p>We believe artificial intelligence should be more than just answering questions.</p>
              <p>
                It should help people learn, think, create, explore possibilities and achieve their
                goals.
              </p>
              <p className="text-[var(--text-primary)]">
                That is why SV AI is being developed as an all-in-one AI platform.
              </p>
            </div>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {PURPOSE_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.text}
                  className="sv-card-hover flex items-start gap-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--accent-gold-soft)]">
                    <Icon className="h-4 w-4 text-[var(--accent-gold)]" />
                  </div>
                  <p className="pt-1 text-sm leading-snug text-[var(--text-primary)]">
                    {item.text}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* SECTION 5: INTRODUCING OUR SIGNATURE FEATURE — SV FUTURE MIRROR */}
        <section
          id="about-future-mirror"
          className="overflow-hidden rounded-3xl border border-[#c9a24b]/55 bg-gradient-to-b from-[#131008] via-[#0c0b09] to-[#08080a]"
        >
          <div className="relative">
            {!mirrorFailed ? (
              <img
                src={futureMirrorImg}
                alt="Futuristic golden mirror portal reflecting three diverging light pathways"
                onError={() => setMirrorFailed(true)}
                className="h-56 w-full object-cover sm:h-72 lg:h-80"
              />
            ) : (
              <div className="h-56 w-full bg-gradient-to-br from-[#0d0c09] via-[#211909] to-[#08080a] sm:h-72" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#0c0b09] via-[#0c0b09]/45 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-6 sm:p-10">
              <p className="text-[11px] font-semibold tracking-[0.22em] text-[#dfc27e] uppercase">
                Signature Feature
              </p>
              <h2 className="mt-1 font-[var(--font-display)] text-3xl font-semibold tracking-wider text-[#f7f4ec] sm:text-4xl">
                SV FUTURE MIRROR
              </h2>
              <p className="mt-2 font-[var(--font-display)] text-base text-[#e5c678] sm:text-lg">
                &ldquo;See Possibilities. Shape Your Future.&rdquo;
              </p>
            </div>
          </div>

          <div className="space-y-8 p-6 pt-4 sm:p-10 sm:pt-6">
            <div className="max-w-3xl space-y-3 text-sm leading-relaxed text-[var(--text-secondary)]">
              <p>
                SV Future Mirror is a special future-oriented AI experience inside SV AI.
              </p>
              <p>
                It is designed to help people think about their future, explore different
                possibilities, understand their decisions and prepare for what comes next.
              </p>
              <p>
                Instead of being limited to ordinary AI conversations, SV Future Mirror focuses on
                future-related discussions, decision exploration and practical planning.
              </p>
            </div>

            <div>
              <h3 className="text-xs font-semibold tracking-[0.18em] text-[var(--accent-gold)] uppercase">
                What Can Users Do With SV Future Mirror?
              </h3>
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {FUTURE_MIRROR_FEATURES.map((feat) => {
                  const Icon = feat.icon;
                  return (
                    <div
                      key={feat.number}
                      className="rounded-2xl border border-[var(--border-subtle)] bg-black/35 p-5"
                    >
                      <div className="flex items-center justify-between">
                        <Icon className="h-4.5 w-4.5 text-[var(--accent-gold)]" />
                        <span className="text-[11px] font-semibold tabular-nums text-[var(--text-muted)]">
                          {feat.number}
                        </span>
                      </div>
                      <h4 className="mt-3 text-sm font-semibold text-[var(--text-primary)]">
                        {feat.title}
                      </h4>
                      <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                        {feat.desc}
                      </p>
                      {feat.bullets && (
                        <ul className="mt-2 space-y-1 text-xs text-[#dfc27e]">
                          {feat.bullets.map((b) => (
                            <li key={b} className="flex items-center gap-2">
                              <span className="h-1 w-1 rounded-full bg-[#dfc27e]" />
                              <span>{b}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-5 rounded-2xl border border-[var(--border-subtle)] bg-black/45 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent-gold)]" />
                <p className="max-w-2xl text-xs leading-relaxed text-[var(--text-secondary)]">
                  <span className="font-semibold text-[var(--text-primary)]">Important:</span>{' '}
                  Future Mirror does not guarantee or predict the future with certainty. Its
                  scenarios are AI-generated possibilities based on the information users provide.
                </p>
              </div>
              <button
                type="button"
                onClick={onExploreFutureMirror}
                className="sv-gold-btn inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl px-5 py-3 text-xs font-semibold tracking-wider uppercase whitespace-nowrap"
              >
                Explore SV Future Mirror
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </section>

        {/* SECTION 6 & SECTION 7: OUR VISION & OUR MISSION */}
        <section id="about-vision-mission" className="grid gap-6 lg:grid-cols-2">
          <div className="flex flex-col justify-between rounded-3xl border border-[var(--border-strong)] bg-gradient-to-br from-[#161209] to-[#0b0b0e] p-6 sm:p-8">
            <div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--accent-gold-soft)]">
                <Eye className="h-5 w-5 text-[var(--accent-gold)]" />
              </div>
              <h2 className="mt-4 font-[var(--font-display)] text-2xl font-semibold tracking-wide text-[var(--accent-gold)]">
                OUR VISION
              </h2>
              <blockquote className="mt-4 font-[var(--font-display)] text-lg leading-relaxed font-medium text-[#f4efe2] sm:text-xl">
                &ldquo;To build an intelligent platform that makes artificial intelligence more
                useful, accessible, creative and meaningful for everyone.&rdquo;
              </blockquote>
              <p className="mt-4 text-sm leading-relaxed text-[var(--text-secondary)]">
                We imagine a future where AI helps people discover their potential, explore new
                opportunities and turn ideas into meaningful achievements.
              </p>
            </div>
          </div>

          <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--accent-gold-soft)]">
              <Target className="h-5 w-5 text-[var(--accent-gold)]" />
            </div>
            <h2 className="mt-4 font-[var(--font-display)] text-2xl font-semibold tracking-wide text-[var(--text-primary)]">
              OUR MISSION
            </h2>
            <p className="mt-2 text-xs text-[var(--text-muted)]">Our mission is to:</p>
            <ul className="mt-4 space-y-2.5 text-sm text-[var(--text-secondary)]">
              {MISSION_ITEMS.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-gold)]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* SECTION 8: WHAT MAKES SV AI SPECIAL? */}
        <section className="space-y-6">
          <div className="max-w-3xl">
            <p className="text-[11px] font-semibold tracking-[0.2em] text-[var(--accent-gold)] uppercase">
              Two Independent Experiences
            </p>
            <h2 className="mt-2 font-[var(--font-display)] text-2xl font-semibold tracking-wide text-[var(--text-primary)] sm:text-3xl">
              MORE THAN JUST AN AI CHATBOT
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
              Both experiences exist independently inside one unified SV AI platform &mdash; each
              with its own workspace and separate conversation history.
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <div className="sv-card-hover flex flex-col justify-between rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8">
              <div>
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-black/40">
                  <MessageSquare className="h-5 w-5 text-[var(--accent-gold)]" />
                </div>
                <h3 className="mt-4 font-[var(--font-display)] text-xl font-semibold tracking-wide text-[var(--text-primary)]">
                  NORMAL CHAT
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                  For everyday questions, learning, coding, writing, explanations and general AI
                  conversations.
                </p>
              </div>
              <button
                type="button"
                onClick={onBack}
                className="mt-6 inline-flex w-fit cursor-pointer items-center gap-1.5 text-xs font-semibold text-[var(--accent-gold)] hover:underline"
              >
                Open Normal Chat
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="sv-card-hover flex flex-col justify-between rounded-3xl border border-[#c9a24b]/55 bg-gradient-to-br from-[#18130a] to-[#0d0d10] p-6 sm:p-8">
              <div>
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--accent-gold-soft)]">
                  <Compass className="h-5 w-5 text-[var(--accent-gold)]" />
                </div>
                <h3 className="mt-4 font-[var(--font-display)] text-xl font-semibold tracking-wide text-[#dfc27e]">
                  SV FUTURE MIRROR
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                  For future-oriented discussions, exploring possible outcomes, decision-making and
                  action planning.
                </p>
              </div>
              <button
                type="button"
                onClick={onExploreFutureMirror}
                className="mt-6 inline-flex w-fit cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#dfc27e] hover:underline"
              >
                Open SV Future Mirror
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </section>

        {/* SECTION 9: OUR PROMISE */}
        <section className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-10">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-6">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[var(--border-strong)] bg-[var(--accent-gold-soft)]">
              <HeartHandshake className="h-6 w-6 text-[var(--accent-gold)]" />
            </div>
            <div className="max-w-3xl space-y-3">
              <h2 className="font-[var(--font-display)] text-2xl font-semibold tracking-wide text-[var(--text-primary)]">
                OUR PROMISE
              </h2>
              <p className="text-sm leading-relaxed text-[var(--text-secondary)] sm:text-[15px]">
                We are committed to continuously learning, improving and building meaningful AI
                experiences.
              </p>
              <p className="text-sm leading-relaxed text-[var(--text-primary)] sm:text-[15px]">
                SV AI is a journey of innovation. Every improvement brings us closer to our vision
                of making artificial intelligence more useful for everyone.
              </p>
            </div>
          </div>
        </section>

        {/* SECTION 10: FINAL MESSAGE */}
        <section className="rounded-3xl border border-[#c9a24b]/50 bg-gradient-to-b from-[#141008] via-[#0c0b09] to-[#08080a] px-6 py-12 text-center sm:px-12 sm:py-16">
          <div className="mx-auto max-w-2xl space-y-4">
            <div className="mx-auto h-px w-20 bg-gradient-to-r from-transparent via-[#c9a24b] to-transparent" />
            <p className="font-[var(--font-display)] text-lg leading-relaxed text-[#e6e0d2] sm:text-2xl">
              Every great idea starts with a vision.
            </p>
            <p className="font-[var(--font-display)] text-lg leading-relaxed text-[#e6e0d2] sm:text-2xl">
              Every meaningful journey starts with a step.
            </p>
            <p className="font-[var(--font-display)] text-lg leading-relaxed font-medium text-[#dfc27e] sm:text-2xl">
              SV AI is our journey towards creating something extraordinary.
            </p>

            <div className="pt-6">
              <p className="font-[var(--font-display)] text-2xl font-semibold tracking-[0.14em] text-[#f7f4ec] sm:text-3xl">
                WELCOME TO SV AI.
              </p>
              <p className="mt-2 text-xs font-medium tracking-[0.2em] text-[#dfc27e] uppercase sm:text-sm">
                Sri Venkateswara Artificial Intelligence.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

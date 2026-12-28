import Image from "next/image";
import Link from "next/link";
import { writings } from "./data/writings";
import NewsletterSignup from "./components/NewsletterSignup";

const collections = [
  {
    title: "Days Between",
    description: "The quiet spaces between who we were and who we are becoming.",
    href: "/collections/the-days-between",
    image: "/images/cee-about-2.png",
    position: "center",
  },
  {
    title: "Things I Learned Slowly",
    description: "Lessons that only time and living could teach.",
    href: "/collections/things-i-learned-slowly",
    image: "/images/cee-editorial.png",
    position: "center",
  },
  {
    title: "Love & Loss",
    description: "The things we hold, the things we release, and what remains.",
    href: "/collections/love-and-loss",
    image: "/images/cee-about.png",
    position: "center",
  },
  {
    title: "Letters I Never Sent",
    description: "Words that needed somewhere to exist.",
    href: "/collections/letters-i-never-sent",
    image: null,
    position: "center",
  },
];

const letters = writings
  .filter((writing) => writing.type === "letter")
  .sort((a, b) => new Date(b.date || "1970-01-01").getTime() - new Date(a.date || "1970-01-01").getTime());

const latestLetter = letters[0];

const fragments = writings
  .filter((writing) => writing.type === "fragment")
  .slice(0, 3);

export default function Home() {
  return (
    <main className="home-page">
      <section className="home-hero">
        <Image
          src="/images/cee-editorial.png"
          alt="A quiet writing space with books and a journal in warm natural light"
          fill
          priority
          sizes="100vw"
          className="home-hero__image"
        />
        <div className="home-hero__shade" />
        <div className="home-hero__content">
          <p className="home-eyebrow">Letters · Fragments · Reflections</p>
          <h1 className="home-hero__title">
            Where feelings
            <br />
            become words
            <span className="home-hero__ellipsis" aria-hidden="true">...</span>
          </h1>
          <p className="home-hero__intro">
            A quiet space for honest letters, small thoughts, and the in-between
            days of life, love, loss, and becoming.
          </p>
          <Link
            href={latestLetter ? "/letters/" + latestLetter.slug : "/letters"}
            className="home-button"
          >
            Read today&apos;s letter <span aria-hidden="true">→</span>
          </Link>
        </div>
        <div className="home-hero__signature" aria-hidden="true">
          THOUGHTS OF CEE
        </div>
      </section>

      <section className="home-section home-collections" aria-labelledby="collections-title">
        <div className="home-section-heading">
          <p className="home-eyebrow home-eyebrow--dark">Explore the writings</p>
          <h2 id="collections-title">A collection of in-between days.</h2>
        </div>

        <div className="home-collection-grid">
          {collections.map((collection, index) => (
            <Link
              href={collection.href}
              className="home-collection-card"
              key={collection.href}
            >
              <div className={collection.image ? "home-collection-card__image" : "home-collection-card__image home-collection-card__image--letter"}>
                {collection.image ? (
                  <Image
                    src={collection.image}
                    alt=""
                    fill
                    sizes="(max-width: 700px) 90vw, 25vw"
                    style={{ objectPosition: collection.position }}
                  />
                ) : (
                  <div className="home-collection-card__letter-art" aria-hidden="true">
                    <span>04 / THE UNSENT</span>
                    <strong>Some words<br />stay on paper.</strong>
                    <span className="home-collection-card__letter-rule" />
                  </div>
                )}
                <span className="home-collection-card__number">
                  0{index + 1}
                </span>
              </div>
              <div className="home-collection-card__copy">
                <h3>{collection.title}</h3>
                <p>{collection.description}</p>
                <span className="home-text-link" aria-hidden="true">Explore →</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="home-section home-latest" aria-labelledby="latest-title">
        <div className="home-latest__image">
          <Image
            src="/images/cee-editorial.png"
            alt="A still life of books and a quiet writing space"
            fill
            sizes="(max-width: 800px) 100vw, 40vw"
          />
        </div>

        <div className="home-latest__feature">
          <p className="home-eyebrow home-eyebrow--dark">The latest letter</p>
          {latestLetter ? (
            <>
              <h2 id="latest-title">{latestLetter.title}</h2>
              <p>{latestLetter.excerpt || latestLetter.fragment}</p>
              <Link href={"/letters/" + latestLetter.slug} className="home-text-link">
                Read the letter <span aria-hidden="true">→</span>
              </Link>
            </>
          ) : (
            <>
              <h2 id="latest-title">Letters from Cee</h2>
              <p>New words are finding their way onto the page.</p>
              <Link href="/letters" className="home-text-link">Explore letters →</Link>
            </>
          )}
        </div>

        <aside className="home-latest__fragments" aria-labelledby="fragments-preview-title">
          <p className="home-eyebrow home-eyebrow--dark">Shorter thoughts</p>
          <h2 id="fragments-preview-title">Fragments</h2>
          <p className="home-latest__aside-intro">Small pieces of thought for ordinary days.</p>
          <div className="home-fragment-list">
            {fragments.map((fragment) => (
              <Link href={"/fragments/" + fragment.slug} key={fragment.slug}>
                <span>{fragment.title}</span>
                <span aria-hidden="true">→</span>
              </Link>
            ))}
          </div>
          <Link href="/fragments" className="home-text-link">Explore all fragments →</Link>
        </aside>
      </section>

      <section className="home-newsletter" id="letters-from-cee" aria-labelledby="newsletter-title">
        <div className="home-newsletter__art" aria-hidden="true">
          <div className="home-newsletter__envelope">
            <span>...</span>
          </div>
          <span className="home-newsletter__stem" />
        </div>
        <div className="home-newsletter__copy">
          <p className="home-eyebrow">A little something from me to you</p>
          <h2 id="newsletter-title">Letters from Cee</h2>
          <p>
            Personal letters, unpublished thoughts, reflections and words for
            the days when you don&apos;t quite know what you&apos;re feeling.
          </p>
        </div>
        <NewsletterSignup />
      </section>
    </main>
  );
}

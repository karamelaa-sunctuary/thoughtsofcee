import Link from "next/link";

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="site-footer__inner">
        <div className="site-footer__brand">
          <Link href="/" className="site-wordmark">Thoughts of Cee</Link>
          <p>Where feelings become words ...</p>
          <p className="site-footer__description">
            A collection of thoughts, experiences, and feelings. Words for the
            things we sometimes find difficult to say.
          </p>
        </div>

        <div className="site-footer__links" aria-label="Footer navigation">
          <Link href="/">Home</Link>
          <Link href="/letters">Letters</Link>
          <Link href="/fragments">Fragments</Link>
          <Link href="/about">About</Link>
          <a href="mailto:thoughtsofcee@gmail.com">Contact</a>
        </div>

        <div className="site-footer__social">
          <a href="https://www.facebook.com/share/1FH9TDwGsF/?mibextid=wwXIfr" target="_blank" rel="noopener noreferrer">Facebook ↗</a>
          <a href="https://www.tiktok.com/@thoughtsofceee" target="_blank" rel="noopener noreferrer">TikTok ↗</a>
          <span>Instagram · On pause</span>
          <span>Pinterest · Coming soon</span>
        </div>
      </div>

      <div className="site-footer__bottom">
        <span>© {new Date().getFullYear()} Thoughts of Cee</span>
        <span>Made with words and feelings.</span>
      </div>
    </footer>
  );
}

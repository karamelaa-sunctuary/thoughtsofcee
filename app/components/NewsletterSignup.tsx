"use client";

import { useState, type FormEvent } from "react";

export default function NewsletterSignup() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const address = email.trim();
    if (!address) return;

    const subject = encodeURIComponent("Letters from Cee — subscription request");
    const body = encodeURIComponent(
      "Hello Cee,\n\nPlease add this email address to the Letters from Cee mailing list:\n" +
        address +
        "\n\nThank you."
    );

    window.location.href =
      "mailto:thoughtsofcee@gmail.com?subject=" + subject + "&body=" + body;

    setMessage("Your email app should open with a subscription request. Your address is not stored on this website yet.");
  }

  return (
    <form className="newsletter-form" onSubmit={handleSubmit}>
      <label className="sr-only" htmlFor="letters-from-cee-email">Your email address</label>
      <input
        id="letters-from-cee-email"
        type="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        placeholder="Your email address"
        autoComplete="email"
        required
      />
      <button type="submit">Subscribe <span aria-hidden="true">→</span></button>
      <p className="newsletter-form__note" aria-live="polite">
        {message || "A quiet corner of your inbox. No noise, no pressure."}
      </p>
    </form>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";

import { ButtonLink } from "../../components/primitives";
import { backFromGoogle } from "../../../lib/google";
import { enterWithGoogle } from "./actions";

/** Where Google sends somebody back. On screen for as long as one request takes. */
export default function BackFromGoogle() {
  const [failed, setFailed] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    /* Reading the answer uses it up, and an effect may run twice. */
    if (started.current) {
      return;
    }

    started.current = true;

    const answer = backFromGoogle();

    if (answer === null) {
      setFailed(true);

      return;
    }

    void enterWithGoogle(answer.token, answer.nonce, answer.next)
      .then((destination) => {
        if (destination === null) {
          setFailed(true);
        } else {
          /* A full load, so the header is drawn for the person who just
             arrived rather than for the visitor they were. */
          window.location.replace(destination);
        }
      })
      .catch(() => setFailed(true));
  }, []);

  return (
    <main className="grid flex-1 place-items-center px-6 py-24 text-center">
      {failed ? (
        <div className="grid justify-items-center gap-5">
          <p className="text-[1.125rem] text-ink">Google sign in did not finish.</p>
          <ButtonLink href="/login">Try again</ButtonLink>
        </div>
      ) : (
        <p className="text-[1.125rem] text-ink-soft" role="status">
          Signing you in
        </p>
      )}
    </main>
  );
}

import type { Metadata } from "next";

import { Introduction } from "./content/get-started";
import { Page } from "./ui";

export const metadata: Metadata = {
  title: "Docs · StelHacks",
  description: "How StelHacks runs verifiable hackathons on Stellar: the rules, the money and the result.",
};

export default function Docs() {
  return (
    <Page slug="introduction">
      <Introduction />
    </Page>
  );
}

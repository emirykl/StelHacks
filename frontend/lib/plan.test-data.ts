import { OFFERED_ASSETS } from "./money";
import type { Plan } from "./plan";

/** A plan with nothing missing, for the tests that take one thing away. */
export const PLAN: Plan = {
  asset: OFFERED_ASSETS[0].contract,
  zone: "Europe/Istanbul",
  tracks: [
    {
      id: "Payments",
      noAwardAllowed: false,
      criteria: [
        { id: "Innovation", weightBps: 6_000, description: "Is it new?" },
        { id: "Relevance", weightBps: 4_000, description: "Does it fit?" },
        { id: "", weightBps: 0, description: "" },
      ],
      prizes: [
        { rank: 1, amount: "1000" },
        { rank: 2, amount: "500" },
      ],
    },
  ],
  judges: ["GD6VIYOQ6XZRAKQDOI2SSPD7VVJCB6U2G67NIYDMWNTFQQVVVM5RWZKF"],
  dates: {
    opens: "2027-03-12T10:00",
    registrationCloses: "2027-03-19T10:00",
    submissionCloses: "2027-03-19T10:00",
    judgingCloses: "2027-03-26T10:00",
  },
  allowance: 2,
  requires: { repository: "required", demoVideo: "optional", liveUrl: "unasked", pitchDeck: "optional", deployedContract: "optional" },
  openRegistration: false,
  visibility: 0,
  sponsorship: "closed",
  name: "Acme Hack",
  tagline: "",
  description: "",
  location: "Virtual",
  tags: "",
  logo: "",
  banner: "",
};

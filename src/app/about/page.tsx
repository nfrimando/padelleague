import type { Metadata } from "next";
import Link from "next/link";
import LegalPage, { ContactLink, Section } from "@/components/LegalPage";
import { SITE_URL } from "@/lib/siteConfig";

export const metadata: Metadata = {
  title: "About · Padel League PH",
  description: "Padel League PH is a competitive padel league in the Philippines. Matches, ratings, events and courts.",
  alternates: { canonical: `${SITE_URL}/about` },
};

export default function AboutPage() {
  return (
    <LegalPage
      eyebrow="About"
      title="Padel League PH"
      intro={
        <p>
          Padel League PH is a competitive padel league in the Philippines. This site is the league&rsquo;s home: it
          keeps every match, rating and event in one place so members can follow their game and find good matches.
        </p>
      }
    >
      <Section title="What you can do here">
        <ul>
          <li>
            <Link href="/players">Players</Link>: every member as a player card, with ratings, form and streaks.
          </li>
          <li>
            <Link href="/matches">Matches</Link>: every league match and its score, by day or on a calendar.
          </li>
          <li>
            <Link href="/events">Events</Link>: seasons and other events, with signups, standings and results.
          </li>
          <li>
            <Link href="/courts">Courts</Link>: a map of padel clubs across the Philippines.
          </li>
          <li>
            Your dashboard: your rating progression, partners, rivals and upcoming matches.
          </li>
        </ul>
      </Section>

      <Section title="Ratings">
        <p>
          After every match, each player&rsquo;s rating moves based on the expected result and the games actually
          won, so a dominant win counts for more than a close one. Ratings help organizers make balanced matches.
        </p>
      </Section>

      <Section title="Joining">
        <p>
          New players can <Link href="/join">apply to join</Link>. Existing members sign in with Google or email to
          claim their player profile and sign up for events. The league is independent of the clubs listed on the
          courts map.
        </p>
      </Section>

      <Section title="Privacy">
        <p>
          Only signed-in members see other members&rsquo; real names and photos; everyone else sees nicknames and
          initials. Read the <Link href="/privacy">Privacy Policy</Link> and <Link href="/terms">Terms of Service</Link>.
        </p>
      </Section>

      <Section title="Contact">
        <p>
          Questions, corrections or data requests: <ContactLink />.
        </p>
      </Section>
    </LegalPage>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import LegalPage, { ContactLink, Section } from "@/components/LegalPage";
import { LEGAL_UPDATED, SITE_URL } from "@/lib/siteConfig";

export const metadata: Metadata = {
  title: "Terms of Service · Padel League PH",
  description: "The terms for using the Padel League PH website and taking part in the league.",
  alternates: { canonical: `${SITE_URL}/terms` },
};

export default function TermsPage() {
  return (
    <LegalPage
      eyebrow="Padel League PH"
      title="Terms of Service"
      updated={LEGAL_UPDATED}
      intro={
        <p>
          These terms apply to your use of padelph.org (&ldquo;the site&rdquo;), run by Padel League PH (&ldquo;the
          league&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;). By using the site or signing in, you agree to them. If you
          do not agree, please do not use the site.
        </p>
      }
    >
      <Section title="Accounts">
        <ul>
          <li>You can sign in with Google or with email. Keep your sign-in secure; you are responsible for activity on your account.</li>
          <li>Use one account per person and give accurate information when you apply or edit your profile.</li>
          <li>You must be at least 18 years old to become a member.</li>
          <li>Membership is approved by league admins, who may decline or revoke it.</li>
        </ul>
      </Section>

      <Section title="Playing in the league">
        <ul>
          <li>Play fairly, report scores honestly and treat other players, organizers and venue staff with respect.</li>
          <li>
            Ratings, rankings and predictions are calculated by our formulas for fun and for making balanced matches.
            They are informational, not official or professional rankings.
          </li>
          <li>Admins record and may correct match results and ratings. Their decisions on league matters are final.</li>
        </ul>
      </Section>

      <Section title="Events and payments">
        <p>
          Organizers set up events and approve signups. Any event fees are paid directly to the organizers, not
          through the site; the site does not process payments. Refunds, if any, are between you and the organizer.
        </p>
      </Section>

      <Section title="Courts information">
        <p>
          The courts map lists padel clubs for information only. The league is independent of these clubs and does
          not take bookings for them. Details may be out of date, so check with the club directly.
        </p>
      </Section>

      <Section title="Content you submit">
        <p>
          When you upload a photo or submit a suggestion, you confirm you have the right to share it and you give the
          league a free, non-exclusive licence to display it on the site. We may review, edit or remove submissions
          at our discretion.
        </p>
      </Section>

      <Section title="Acceptable use">
        <p>Do not:</p>
        <ul>
          <li>impersonate another person or claim a player profile that is not yours;</li>
          <li>post content that is unlawful, offensive or infringes someone else&rsquo;s rights;</li>
          <li>try to access data or admin tools you are not allowed to, or disrupt the site;</li>
          <li>scrape or harvest other members&rsquo; personal information.</li>
        </ul>
      </Section>

      <Section title="Your own risk">
        <p>
          Padel is a physical sport. You take part in matches and events at your own risk and are responsible for
          your own health, fitness and equipment.
        </p>
        <p>
          The site is provided &ldquo;as is&rdquo;, without warranties of any kind. To the extent permitted by law,
          the league and its organizers are not liable for any indirect or consequential loss, or for injury, loss
          or damage arising from using the site or taking part in league activities.
        </p>
      </Section>

      <Section title="Ending your use">
        <p>
          You can stop using the site at any time and ask us to delete your account (see the{" "}
          <Link href="/privacy">Privacy Policy</Link>). We may suspend or remove accounts that break these terms.
        </p>
      </Section>

      <Section title="Changes and governing law">
        <p>
          We may update these terms; the date at the top shows the latest version, and continuing to use the site
          means you accept it. These terms are governed by the laws of the Republic of the Philippines.
        </p>
      </Section>

      <Section title="Contact">
        <p>
          Questions about these terms: <ContactLink />.
        </p>
      </Section>
    </LegalPage>
  );
}

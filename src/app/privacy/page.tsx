import type { Metadata } from "next";
import Link from "next/link";
import LegalPage, { ContactLink, Section } from "@/components/LegalPage";
import { LEGAL_UPDATED, SITE_URL } from "@/lib/siteConfig";

export const metadata: Metadata = {
  title: "Privacy Policy · Padel League PH",
  description: "How Padel League PH collects, uses and protects your personal information.",
  alternates: { canonical: `${SITE_URL}/privacy` },
};

export default function PrivacyPage() {
  return (
    <LegalPage
      eyebrow="Padel League PH"
      title="Privacy Policy"
      updated={LEGAL_UPDATED}
      intro={
        <p>
          Padel League PH (&ldquo;the league&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;) runs a competitive padel
          league in the Philippines and the website at <a href={SITE_URL} className="text-[#00C8DC] hover:underline">padelph.org</a>{" "}
          (&ldquo;the site&rdquo;). This policy explains what personal information we collect, how we use it, who can
          see it, and the choices you have.
        </p>
      }
    >
      <Section title="Information we collect">
        <ul>
          <li>
            <strong>Sign-in details.</strong> When you sign in with Google we receive your name, email address and
            profile picture from your Google account. If you sign in with email instead, we receive your email
            address. We do not receive or store your Google password.
          </li>
          <li>
            <strong>Member profile.</strong> Information you give us when you apply to join or edit your profile:
            your name, nickname, phone number, country, preferred playing side, profile photo, playing schedule
            preferences and the players who referred you.
          </li>
          <li>
            <strong>League records.</strong> Matches you play and their scores, your ratings and rating history,
            event signups, whether an organizer has marked your event fee as paid, match predictions and skill
            assessments.
          </li>
          <li>
            <strong>Community contributions.</strong> Court photos and suggested edits you submit for the courts map.
          </li>
          <li>
            <strong>Email preferences.</strong> Which notification emails you have chosen to receive.
          </li>
          <li>
            <strong>Usage data.</strong> Anonymous, aggregated page-view and performance data (Vercel Analytics and
            Speed Insights). These do not use cookies to track you across sites.
          </li>
        </ul>
      </Section>

      <Section title="How we use it">
        <ul>
          <li>To sign you in and link your account to your player profile.</li>
          <li>To run the league: record matches, calculate ratings, organize events and show standings.</li>
          <li>To send you emails about your matches, events and signups. Every email has an unsubscribe link.</li>
          <li>To review membership applications and keep the league safe and fair.</li>
          <li>To understand how the site is used and improve it.</li>
        </ul>
        <p>We do not sell your personal information and we do not show ads.</p>
      </Section>

      <Section title="Google user data">
        <p>
          When you choose &ldquo;Continue with Google&rdquo;, we request only the basic <strong>openid</strong>,{" "}
          <strong>email</strong> and <strong>profile</strong> scopes. We use this data only to sign you in, identify
          your account and match it to your player profile. We do not access your Gmail, Drive, Calendar, contacts or
          any other Google data.
        </p>
        <p>
          We do not sell Google user data, share it with third parties (other than the service providers listed
          below that host the site), use it for advertising, or use it to train AI or machine-learning models. Our use
          and transfer of information received from Google APIs adheres to the{" "}
          <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener noreferrer">
            Google API Services User Data Policy
          </a>
          , including the Limited Use requirements.
        </p>
      </Section>

      <Section title="Who can see your information">
        <ul>
          <li>
            <strong>The public</strong> sees nicknames and initials only, along with match results, scores, ratings
            and league statistics.
          </li>
          <li>
            <strong>Signed-in league members</strong> can also see real names and profile photos of other members,
            and the contact details members have shared.
          </li>
          <li>
            <strong>League admins</strong> can see the information needed to run the league, including applications,
            contact details and payment marks.
          </li>
        </ul>
      </Section>

      <Section title="Service providers">
        <p>We use a small number of providers to run the site. They process data only on our behalf:</p>
        <ul>
          <li><strong>Supabase</strong>: database, sign-in and file storage.</li>
          <li><strong>Vercel</strong>: website hosting and anonymous analytics.</li>
          <li><strong>Resend</strong>: sending notification emails.</li>
          <li><strong>Google</strong>: &ldquo;Sign in with Google&rdquo;.</li>
        </ul>
        <p>These providers may store data on servers outside the Philippines.</p>
      </Section>

      <Section title="How long we keep it">
        <p>
          We keep your profile while you are a member. Match results and rating history are part of the league&rsquo;s
          record and also affect other players&rsquo; ratings, so we keep them after you leave. If you ask us to delete
          your account, we remove or anonymise your personal details and keep the match records without your
          identity.
        </p>
      </Section>

      <Section title="Your rights and choices">
        <p>
          Under the Philippine Data Privacy Act of 2012 (Republic Act No. 10173) and similar laws, you can ask to
          access, correct or delete your personal information, object to its processing, or withdraw your consent.
        </p>
        <ul>
          <li>Edit most of your profile yourself from your dashboard.</li>
          <li>Turn off notification emails from your profile or with the unsubscribe link in any email.</li>
          <li>
            To delete your account and personal data, or for any other request, email <ContactLink /> from the address
            linked to your account. We respond within 30 days.
          </li>
          <li>
            You can also remove the site&rsquo;s access to your Google account at any time at{" "}
            <a href="https://myaccount.google.com/permissions" target="_blank" rel="noopener noreferrer">
              myaccount.google.com/permissions
            </a>
            .
          </li>
        </ul>
        <p>
          If you are not satisfied with our response, you may complain to the National Privacy Commission of the
          Philippines.
        </p>
      </Section>

      <Section title="Security">
        <p>
          Data is sent over encrypted connections (HTTPS) and access is restricted by database permissions: visitors
          cannot read members&rsquo; real names or contact details, and admin tools are limited to league admins. No
          system is perfectly secure, so please tell us at once if you notice anything wrong.
        </p>
      </Section>

      <Section title="Children">
        <p>The league and the site are intended for adults. We do not knowingly collect data from anyone under 18.</p>
      </Section>

      <Section title="Changes to this policy">
        <p>
          We may update this policy from time to time. We will change the date at the top and, for significant
          changes, let members know by email or on the site.
        </p>
      </Section>

      <Section title="Contact">
        <p>
          Questions about this policy or your data: <ContactLink />. See also our{" "}
          <Link href="/terms">Terms of Service</Link>.
        </p>
      </Section>
    </LegalPage>
  );
}

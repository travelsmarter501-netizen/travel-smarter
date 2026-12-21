import Link from "next/link";
import LegalPageLayout, { LegalContactBlock, LegalList, LegalSection } from "../components/legal/LegalPageLayout";
import { PRIVACY_LAST_UPDATED } from "./lastUpdated";

const linkClass = "font-semibold text-teal-700 hover:underline";

export default function PrivacyPolicyEn() {
  return (
    <LegalPageLayout title="Privacy Policy" lastUpdated={PRIVACY_LAST_UPDATED.en} lang="en">
      <p>
        This Privacy Policy explains how Travel Smarter (“Travel Smarter”, “we”, “us”) collects, uses and protects personal
        data when you visit our website, create an account, buy our products or contact us. By using the website you
        acknowledge this policy. Our{" "}
        <Link href="/terms-of-service" className={linkClass}>
          Terms of Service
        </Link>{" "}
        also apply.
      </p>

      <LegalSection title="1. Who we are">
        <p>
          Travel Smarter sells digital travel guides, ready-made itineraries and personalized trip planning services through
          this website. We are not a travel agency and we do not sell or book flights, hotels or travel packages.
        </p>
        <LegalContactBlock lang="en" />
      </LegalSection>

      <LegalSection title="2. Information we collect">
        <p>Depending on how you use the website, we may collect the following:</p>
        <LegalList>
          <li>
            <strong>Account information:</strong> your name (if provided), your email address and your sign-in details. If
            you choose to sign in with Google, we receive the basic profile information Google shares with us, such as your
            name and email address. We never receive your Google password. Passwords for accounts created with email are
            stored in hashed form by our authentication provider.
          </li>
          <li>
            <strong>Order information:</strong> the products you buy, the price and currency, the order status and date, the
            payment reference supplied by the payment provider, and the access granted to your account. If you check out
            without an account, this also includes the email address you enter.
          </li>
          <li>
            <strong>Contact details entered at checkout:</strong> your full name and mobile phone number, which the payment
            provider requires. We pass them, together with your email address, to the payment provider to create the
            payment page and to send you the payment confirmation. We do not store your name or phone number in our
            database.
          </li>
          <li>
            <strong>Trip planning information:</strong> the destination, trip length or travel dates, interests, and the
            accommodation name or address you enter into the planner. When you continue to payment for a personalized plan,
            these answers are stored with your order so that we can create and provide the plan you purchased, and they
            are not changed afterwards. For some requests the plan is built and checked before payment; that plan is stored
            then, so that the same plan is delivered after payment. We also keep the plans we create for you.
          </li>
          <li>
            <strong>Contact details:</strong> any information you send us when you contact us by email, such as your name,
            your email address and anything else you include in your message.
          </li>
          <li>
            <strong>Technical information:</strong> standard server and hosting logs (such as IP address, browser type, pages
            requested and time of access), and small pieces of data stored in your browser as described in the Cookies and
            local storage section below.
          </li>
        </LegalList>
        <p>We do not collect or store full payment card numbers (see “Payments” below).</p>
      </LegalSection>

      <LegalSection title="3. How we use your information">
        <LegalList>
          <li>To create and manage your account.</li>
          <li>To process orders, confirm payments and grant access to the digital products you buy.</li>
          <li>To store your planner answers with your order, and to generate, display and save the personalized trip plan you purchased.</li>
          <li>To respond to inquiries, support requests and access or refund issues.</li>
          <li>To protect the website and prevent fraud, abuse and unauthorized access.</li>
          <li>To comply with legal, tax and accounting obligations.</li>
          <li>To maintain and improve the website and our products.</li>
        </LegalList>
        <p>We do not sell your personal data.</p>
      </LegalSection>

      <LegalSection title="4. Payments">
        <p>
          Payments are processed by a licensed third-party payment provider. When you check out, you are redirected to
          the payment provider’s secure payment page, where you enter your payment details directly with the provider.
          Travel Smarter does not collect or store your full credit card number or security code.
        </p>
        <p>
          After a payment attempt, the payment provider sends us confirmation data such as the order reference, payment
          status, amount and currency, so that we can activate your purchase. The payment provider handles your payment
          data under its own terms and privacy policy, which we encourage you to read.
        </p>
        <p>
          Our payment provider is Grow. To connect our website to Grow we use the automation platform Make (make.com) as an
          intermediary: when you start to pay, we send through it to Grow the order reference, the amount, a short
          description of the product, your full name, your mobile phone number and your email address, to create the
          payment page; after payment, Make passes the payment confirmation from Grow back to us. Your full card number
          never passes through our website or through Make; you enter it only on Grow’s page. The payment confirmation data
          that Make receives from Grow may include details such as the amount, the payer’s name and contact details, and
          the last digits of the card. Make may keep an execution log of these messages for a limited period under its own
          policies.
        </p>
      </LegalSection>

      <LegalSection title="5. Service providers and third parties">
        <p>We share personal data only as needed to operate the website, with providers that help us deliver it:</p>
        <LegalList>
          <li>
            <strong>Supabase:</strong> database, authentication and storage of account, order, planner-answer and saved-plan data.
          </li>
          <li>
            <strong>Grow (payment provider):</strong> payment processing and receiving your payment details on its secure
            page.
          </li>
          <li>
            <strong>Make (make.com):</strong> an automation platform we use as an intermediary between our website and Grow,
            to create the payment page and pass on the payment confirmation (see Section 4).
          </li>
          <li>
            <strong>Google:</strong> if you choose to sign in with Google, Google authenticates you under its own privacy
            policy.
          </li>
          <li>
            <strong>Geoapify:</strong> a geocoding service. If you enter an accommodation name or address in the planner,
            that text may be sent to Geoapify when your plan is generated, to find its location on the map.
          </li>
          <li>
            <strong>Website hosting and infrastructure providers (currently Vercel):</strong> to serve the website and, through Vercel
            Web Analytics, to provide aggregate website analytics (see Section 6).
          </li>
        </LegalList>
        <p>
          We may also disclose information where required by law or court order, or to protect our rights, our users or the
          public. The website links to third-party sites (for example maps or official attraction websites). Those services
          are outside our control and their own privacy policies apply.
        </p>
      </LegalSection>

      <LegalSection title="6. Cookies and local storage">
        <p>
          We use only what is necessary for the website to work: authentication session cookies that keep you signed in,
          a short-lived secure cookie that remembers a purchase made without an account while you sign in to add it to your account,
          and browser local storage that remembers your language choice, the items in your cart, and your saved favorites and
          checklist (tick) states in the guide. While you move from the planner to checkout, a temporary copy of your planner answers
          is kept in your browser session (removed once your purchase is confirmed or the tab is closed); when that move opens a new tab
          or passes through sign-in, the same answers are also kept in your browser&apos;s local storage for at most 24 hours (removed
          earlier once your purchase is confirmed). When a purchase you made without an account is automatically added to your account
          after you sign in, we also set a short-lived functional cookie named <code>ts_purchases_linked</code> so the website can show
          you a one-time confirmation message. It contains only the value &ldquo;1&rdquo; (no personal data), expires after 5 minutes, and
          is deleted as soon as the message has been shown. When the checkout suggests a shorter plan than the one you asked for, we set
          a short-lived functional cookie named <code>ts_plan_alternative</code> so that, if you choose it, our server checks that plan
          again before your order is created. It contains only a one-way code derived from the suggested planner answers (no name,
          email or other personal details), expires after 6 hours, is replaced by the next suggestion, and is deleted once an order
          for that plan is created. We do not currently use advertising cookies or cross-site tracking. You can clear cookies and local
          storage in your browser settings; doing so may sign you out and empty your cart.
        </p>
        <p>
          <strong>Website analytics:</strong> we use Vercel Web Analytics to understand, in aggregate, how the website is used (for
          example which pages are viewed, the referring site, the visitor&apos;s approximate country or region, and the device type,
          operating system and browser). It is cookieless: it does not set cookies on your device, does not follow you across other
          websites or apps, and does not tell us who an individual visitor is. Page addresses are reduced to the page path before they
          are sent, so query strings and fragments are not included. The data is used only for aggregate traffic statistics and to
          improve the website.
        </p>
        <p>
          <strong>Campaign measurement:</strong> if you arrive from a marketing link that carries campaign tags (such as utm_source and
          utm_campaign), the website keeps a short campaign label (for example &ldquo;tiktok&rdquo;) in your browser&apos;s session storage
          for that browser tab only. If you then start a checkout, the label is saved together with the order so we can see which
          campaigns lead to sales. It is not a cookie, contains no personal data and no visitor identifier, and is removed when you close
          the tab.
        </p>
      </LegalSection>

      <LegalSection title="7. Data security">
        <p>
          We use reasonable technical and organizational measures to protect personal data, including encrypted (HTTPS)
          connections, access controls on our database, and keeping payment card entry on the payment provider’s own page
          rather than on our servers. No method of transmission or storage is completely secure, so we cannot guarantee
          absolute security.
        </p>
      </LegalSection>

      <LegalSection title="8. Data retention">
        <p>
          We keep personal data only for as long as needed to provide the website and your purchased products, maintain
          your account, resolve disputes and enforce our terms, and meet legal, tax and accounting obligations. When data is
          no longer needed, we delete or anonymize it. Planner answers saved with an order that is never completed may be
          deleted. You can ask us to delete your account and data at any time (see
          “Your rights”); we may keep information that we are legally required to retain, such as records of transactions.
        </p>
      </LegalSection>

      <LegalSection title="9. Your rights">
        <p>Subject to applicable law, you may ask us to:</p>
        <LegalList>
          <li>give you access to the personal data we hold about you;</li>
          <li>correct inaccurate or incomplete data;</li>
          <li>delete your data;</li>
          <li>restrict or object to certain uses of your data; and</li>
          <li>withdraw your consent where we rely on it.</li>
        </LegalList>
        <p>
          Under the Israeli Protection of Privacy Law, 1981, you may review personal information held about you in a
          database and request its correction or deletion where it is inaccurate. Depending on where you live, additional
          rights may apply under local data-protection law (for example the EU/UK GDPR). To exercise your rights, contact
          us using the details below. We may need to verify your identity first.
        </p>
      </LegalSection>

      <LegalSection title="10. International data transfers">
        <p>
          Our service providers may process data on servers located outside Israel. We choose providers that publish
          security and data-protection commitments.
        </p>
      </LegalSection>

      <LegalSection title="11. Children">
        <p>
          We do not knowingly collect personal data in violation of applicable law. If you believe personal data has been
          provided to us in a way that requires parental or guardian consent under applicable law, please contact us.
        </p>
      </LegalSection>

      <LegalSection title="12. Changes to this policy">
        <p>
          We may update this Privacy Policy from time to time. The updated version will be posted on this page with a
          revised “Last updated” date.
        </p>
      </LegalSection>

      <LegalSection title="13. Contact us">
        <p>For questions or requests about this policy or your personal data, contact us:</p>
        <LegalContactBlock lang="en" />
      </LegalSection>
    </LegalPageLayout>
  );
}

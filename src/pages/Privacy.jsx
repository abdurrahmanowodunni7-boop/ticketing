import { Link } from 'react-router-dom';
import { WHATSAPP_NUMBER, WHATSAPP_URL } from '../contact';

const EMAIL = 'abdurrahmanowodunni7@gmail.com';

const sections = [
  ['What we collect', [
    'Your name and email address, and a scrambled form of your password that we cannot read.',
    'Door staff passwords set by an organizer are also kept in an encrypted form, so that organizer can see them again. Do not use a password you use anywhere else.',
    'Your orders and tickets, and when a ticket is scanned at the door.',
    'For organizers: event details and pictures, the bank name, account name and last four digits of the payout account.',
    'For door staff: the name the organizer typed, and an email if one was given.',
  ]],
  ['Signing in with Google', [
    'If you choose "Continue with Google", Google sends us your name and email address. We use them only to create your account and log you in.',
    'We do not get your Google password, contacts, files or mail. We do not sell this information or use it for advertising.',
  ]],
  ['Why we use it', [
    'To run your account, sell and deliver tickets, check them at the door, pay organizers, help you and prevent fraud.',
  ]],
  ['Who sees it', [
    'The organizer of an event sees the names, email addresses and tickets of the people who bought from them.',
    'Companies that help run this website: Paystack (payments and payout accounts), Brevo (email), Cloudflare (website), Railway (server), Neon (database) and Google (sign in). Some of them keep data outside Nigeria.',
    'Card details are typed on Paystack pages. We never receive or keep them.',
    'We may share information when the law requires it. We do not sell it.',
  ]],
  ['Keeping it safe and for how long', [
    'We limit who can reach the data and we scramble passwords. No website can promise perfect safety.',
    'We keep your data while your account is in use. Records of payments may be kept longer, for accounts, disputes and the law.',
    'This website saves your login in your browser. Logging out removes it.',
  ]],
  ['Your rights', [
    'You can ask to see, correct or delete your data, object to how we use it, or withdraw your permission. Contact us using the details below.',
    'You can also complain to the Nigeria Data Protection Commission.',
  ]],
];

export default function Privacy() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-8 sm:py-12">
      <h2 className="text-3xl font-bold">Privacy Policy</h2>
      <p className="mt-2 text-sm text-gray-500">Raymond Ticketing. Last updated: 31 December 2026.</p>
      {sections.map(([title, lines]) => (
        <section key={title} className="mt-8">
          <h3 className="text-xl font-bold">{title}</h3>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-gray-300">
            {lines.map((l) => <li key={l}>{l}</li>)}
          </ul>
        </section>
      ))}
      <section className="mt-8">
        <h3 className="text-xl font-bold">Contact us</h3>
        <p className="mt-3 text-gray-300">
          WhatsApp: <a href={WHATSAPP_URL} className="text-purple-400 underline">{WHATSAPP_NUMBER}</a>
          <br />
          Email: <a href={`mailto:${EMAIL}`} className="break-all text-purple-400 underline">{EMAIL}</a>
        </p>
      </section>
      <Link to="/" className="mt-8 inline-block text-purple-400 hover:underline">← Back to events</Link>
    </div>
  );
}

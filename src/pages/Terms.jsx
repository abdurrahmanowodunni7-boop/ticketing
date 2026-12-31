import { Link } from 'react-router-dom';
import { WHATSAPP_NUMBER, WHATSAPP_URL } from '../contact';

const EMAIL = 'abdurrahmanowodunni7@gmail.com';

const sections = [
  ['About us', [
    'Raymond Ticketing lets organizers sell tickets to their events and lets people buy them. By using the website you agree to these terms.',
    'The organizer, not Raymond Ticketing, plans and runs each event and is responsible for it.',
  ]],
  ['Buying tickets', [
    'You pay the ticket price plus a service fee and a payment processing fee. The total is shown before you pay.',
    'Tickets are held for 15 minutes while you pay. If payment arrives late and the tickets have sold out, you get no ticket and we will refund your payment.',
    'Each QR code admits one person, plus re-entry where the event allows it. Keep it private: the first person to use it gets in.',
    'The organizer may refuse entry to anyone who breaks the law or the rules of the venue.',
  ]],
  ['Refunds', [
    'Tickets are not refundable, unless the event is cancelled or moved to another date.',
    'A refund for a cancelled or moved event returns the ticket price only. The service fee and payment processing fee are not returned.',
    'If that happens, contact us with your name, the event and your payment reference to ask for a refund.',
  ]],
  ['Organizers', [
    'You must give true information about your event and have the right to hold it and to use any picture you upload.',
    'Tell us as soon as an event is cancelled or moved. You must provide the money for refunds to your buyers, including money already paid to your account.',
    'Keep your door staff links private. Use buyer details only to run your event.',
    'We may hide or remove events that are false, unlawful or harmful.',
  ]],
  ['Your account', [
    'Give correct details and keep your password private. We may close accounts used for fraud or abuse.',
  ]],
  ['Changes and law', [
    'We may update these terms. The date above shows the latest version. The laws of Nigeria apply, and nothing here removes rights the law gives you.',
  ]],
];

export default function Terms() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-8 sm:py-12">
      <h2 className="text-3xl font-bold">Terms of Service</h2>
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

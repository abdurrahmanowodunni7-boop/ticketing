import { useState } from 'react';
import { Link } from 'react-router-dom';
import cards from '../guideCards.json';
import { WHATSAPP_NUMBER, WHATSAPP_URL } from '../contact';

const groups = ['All', 'Buying tickets', 'Organizing', 'At the door'];

export default function HowItWorks() {
  const [group, setGroup] = useState('All');
  const [index, setIndex] = useState(0);
  const shown = group === 'All' ? cards : cards.filter((c) => c.group === group || c.group === 'Help');
  const card = shown[index];
  const last = index === shown.length - 1;

  function choose(g) {
    setGroup(g);
    setIndex(0);
  }

  function move(step) {
    setIndex((i) => Math.max(0, Math.min(shown.length - 1, i + step)));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const nav = (
    <div className="flex items-center justify-between gap-3">
      <button onClick={() => move(-1)} disabled={index === 0} className="rounded-lg bg-gray-800 px-5 py-3 font-semibold disabled:opacity-40">
        ← Back
      </button>
      <span className="text-sm text-gray-400">{index + 1} of {shown.length}</span>
      <button onClick={() => move(1)} disabled={last} className="rounded-lg bg-purple-600 px-5 py-3 font-semibold disabled:opacity-40">
        Next →
      </button>
    </div>
  );

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 pb-28 sm:px-8">
      <h2 className="text-3xl font-bold">How it works</h2>
      <p className="mt-2 text-gray-400">Choose what you want to do, then tap Next. The pictures use example names and events.</p>

      <div className="mt-4 flex flex-wrap gap-2">
        {groups.map((g) => (
          <button
            key={g}
            onClick={() => choose(g)}
            className={`rounded-full px-4 py-2 text-sm font-semibold ${group === g ? 'bg-purple-600' : 'bg-gray-800 hover:bg-gray-700'}`}
          >
            {g}
          </button>
        ))}
      </div>

      <div className="mt-6">{nav}</div>

      <div className="mt-4 rounded-2xl border border-gray-800 bg-gray-900 p-4 sm:p-6">
        <p className="text-xs font-semibold uppercase tracking-wide text-purple-400">{card.group}</p>
        <h3 className="mt-1 text-2xl font-bold">{card.title}</h3>
        <p className="mt-2 text-gray-300">{card.intro}</p>
        <div className={card.image ? 'mt-4 grid gap-5 sm:grid-cols-2' : 'mt-4'}>
          {card.image && (
            <img src={card.image} alt={`Picture of the screen: ${card.title}`} className="mx-auto w-full max-w-xs self-start rounded-xl border border-gray-700" />
          )}
          <ol className="space-y-3">
            {card.points.map((p, i) => (
              <li key={p} className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-yellow-400 text-sm font-bold text-gray-900">{i + 1}</span>
                <span className="text-gray-200">{p}</span>
              </li>
            ))}
          </ol>
        </div>
        {card.whatsapp && (
          <a href={WHATSAPP_URL} target="_blank" rel="noreferrer" className="mt-5 block rounded-lg bg-green-600 py-3 text-center font-semibold hover:bg-green-700">
            Chat with us on WhatsApp: {WHATSAPP_NUMBER}
          </a>
        )}
      </div>

      <div className="mt-4">{nav}</div>
      <Link to="/" className="mt-6 inline-block text-purple-400 hover:underline">← Back to events</Link>
    </div>
  );
}

import { useEffect, useRef } from 'react';

// Public value from Google Cloud. The button stays hidden until it is set.
const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const SCRIPT = 'https://accounts.google.com/gsi/client';

export default function GoogleButton({ onCredential }) {
  const box = useRef(null);
  const handler = useRef(onCredential);
  useEffect(() => {
    handler.current = onCredential;
  });

  useEffect(() => {
    if (!CLIENT_ID) return undefined;
    function draw() {
      if (!window.google || !box.current) return;
      window.google.accounts.id.initialize({
        client_id: CLIENT_ID,
        callback: (r) => handler.current(r.credential),
      });
      window.google.accounts.id.renderButton(box.current, {
        theme: 'filled_black',
        size: 'large',
        text: 'continue_with',
        width: Math.min(box.current.offsetWidth, 400),
      });
    }
    if (window.google) {
      draw();
      return undefined;
    }
    let script = document.querySelector(`script[src="${SCRIPT}"]`);
    if (!script) {
      script = document.createElement('script');
      script.src = SCRIPT;
      script.async = true;
      document.head.appendChild(script);
    }
    script.addEventListener('load', draw);
    return () => script.removeEventListener('load', draw);
  }, []);

  if (!CLIENT_ID) return null;
  return (
    <div className="mt-4">
      <p className="mb-3 text-center text-sm text-gray-500">or</p>
      <div ref={box} className="flex justify-center" />
    </div>
  );
}

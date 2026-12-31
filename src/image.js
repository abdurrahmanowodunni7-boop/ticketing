import { API_URL } from './api';

export const bannerUrl = (eventId, version) => `${API_URL}/events/${eventId}/image?v=${version}`;

// Phone photos are big, so make the picture smaller before sending it.
async function shrink(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('Could not read that picture. Use a JPG or PNG.');
  }
  const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  for (const quality of [0.85, 0.7, 0.55, 0.4]) {
    const blob = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', quality));
    if (blob && blob.size < 900_000) return blob;
  }
  throw new Error('That picture is too large. Try another one.');
}

export async function uploadBanner(eventId, file, token) {
  const blob = await shrink(file);
  const res = await fetch(`${API_URL}/events/${eventId}/image`, {
    method: 'PUT',
    headers: { 'Content-Type': 'image/jpeg', Authorization: `Bearer ${token}` },
    body: blob,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not upload the picture.');
}

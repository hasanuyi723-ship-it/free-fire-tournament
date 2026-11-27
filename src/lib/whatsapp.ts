export function normalizeWhatsAppDigits(raw: string): string {
  let digits = String(raw || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('01') && digits.length === 11) {
    digits = `88${digits}`;
  } else if (digits.startsWith('1') && digits.length === 10) {
    digits = `880${digits}`;
  }
  return digits;
}

export function buildWhatsAppUrl(rawNumber: string, text?: string): string {
  const digits = normalizeWhatsAppDigits(rawNumber);
  if (!digits) return '#';
  const base = `https://wa.me/${digits}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

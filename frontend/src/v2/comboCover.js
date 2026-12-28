// Covers for two combined trips only: Phuket + Krabi, and Singapore + Malaysia.
// A trip gets one when it covers both places and no other destination. Flight
// codes are never read, so a change of planes in Singapore does not count.
const ELSEWHERE = 'indonesia|bali|vietnam|hanoi|saigon|ho chi minh|da nang|phu quoc|cambodia|siem reap|laos|philippines|hong ?kong|macau|china|japan|tokyo|korea|seoul|dubai|abu dhabi|uae|emirates|qatar|doha|oman|muscat|maldives|sri lanka|colombo|mauritius|seychelles|australia|sydney|melbourne|new zealand|nepal|bhutan|turkey|istanbul|egypt|kazakhstan|almaty|azerbaijan|baku|georgia|armenia|europe|uk|london|usa|canada';
const words = (list) => new RegExp(`\\b(${list})\\b`, 'i');

const COMBOS = [
  { file: 'phuket-krabi.jpg', needs: [words('ph?uc?ket'), words('krabi|ao ?nang|railay')],
    never: words(`${ELSEWHERE}|singapore|malaysia|kuala lumpur|langkawi|bangkok|pattaya|koh samui|samui|chiang mai|chiang rai|hua hin|cruise`) },
  { file: 'singapore-malaysia.jpg', needs: [words('singapore|sentosa'), words('malaysia|malasia|kuala lumpur|kl|genting|langkawi|penang|malacca|melaka|johor bahru|putrajaya|kota kinabalu')],
    never: words(`${ELSEWHERE}|thailand|phuket|krabi|bangkok|pattaya|samui`) },
];

/** Address of the cover for a combined trip, or '' when the trip is not one. */
export function comboCover(deal) {
  const name = String((deal && deal.destination) || '');
  const stays = ((deal && deal.hotelVendors) || []).flatMap((h) => (h ? [h.city, h.country] : []));
  const text = [name, ...stays].filter(Boolean).join(' | ').replace(/[_-]/g, ' ');
  const hit = COMBOS.find((c) => c.needs.every((n) => n.test(text)) && !c.never.test(text));
  if (!hit) return '';
  // A Singapore cruise that only calls at a Malaysian port is not a Malaysia trip.
  if (/cruise/i.test(name) && !hit.needs.every((n) => n.test(name))) return '';
  return `${typeof window !== 'undefined' && window.location ? window.location.origin : ''}/hero/${hit.file}`;
}

// PartBridge matching engine. Pure function: easy to unit test, runs client- or server-side.
export type Label = 'Excellent Match' | 'Good Match' | 'Possible Match' | 'Low Compatibility';

export interface RequestInput {
  partName: string; partNumber?: string; category?: string; quantity: number; area?: string;
}
export interface Candidate {
  partId: string; name: string; partNumber?: string | null; category: string;
  quantity: number; status: string; area?: string | null;
}
export interface MatchResult {
  partId: string; score: number; label: Label; reasons: string[]; warnings: string[];
  distanceKm: number | null;
}

// APPROXIMATE area centroids (not surveyed GPS). Distances are rough straight-line
// estimates between areas; verify the values before relying on them.
export const AREA_CENTROIDS: Record<string, [number, number]> = {
  'Hingna MIDC': [21.10, 78.98],
  'Butibori MIDC': [20.97, 78.95],
  'MIHAN': [21.03, 79.03],
  'Wadi Industrial Area': [21.16, 79.03],
};

const norm = (s?: string | null) => (s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const tokens = (s: string) => new Set(s.toLowerCase().split(/[^a-z0-9]+/).filter(t => t.length > 1));

export function nameSimilarity(a: string, b: string): number {
  const A = tokens(a), B = tokens(b);
  if (!A.size || !B.size) return 0;
  let inter = 0; A.forEach(t => B.has(t) && inter++);
  return inter / (A.size + B.size - inter); // Jaccard, 0..1
}

export function distanceKm(areaA?: string | null, areaB?: string | null): number | null {
  const a = areaA && AREA_CENTROIDS[areaA], b = areaB && AREA_CENTROIDS[areaB];
  if (!a || !b) return null; // unknown location: never guess
  const R = 6371, rad = (d: number) => d * Math.PI / 180;
  const dLat = rad(b[0] - a[0]), dLng = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)) * 10) / 10;
}

export const labelFor = (s: number): Label =>
  s >= 90 ? 'Excellent Match' : s >= 70 ? 'Good Match' : s >= 50 ? 'Possible Match' : 'Low Compatibility';

export function scoreCandidate(req: RequestInput, c: Candidate): MatchResult {
  const reasons: string[] = [], warnings: string[] = [];
  let score = 0;

  const exact = !!req.partNumber && norm(req.partNumber) === norm(c.partNumber);
  if (exact) { score += 50; reasons.push('Exact part-number match (+50)'); }
  else if (req.partNumber) warnings.push('Part number does not match; compatibility is unverified.');

  const sim = nameSimilarity(req.partName, c.name);
  const namePts = Math.round(sim * 20);
  if (namePts) { score += namePts; reasons.push(`Name similarity ${Math.round(sim * 100)}% (+${namePts})`); }
  if (!exact && namePts) warnings.push('Similar name only. Verify specifications before ordering.');

  if (req.category && req.category === c.category) { score += 10; reasons.push('Same category (+10)'); }

  const km = distanceKm(req.area, c.area);
  if (km !== null) {
    const pts = Math.round(10 * Math.max(0, 1 - km / 50)); // full at 0 km, zero at 50+ km
    score += pts; reasons.push(`About ${km} km away, area-level estimate (+${pts})`);
  } else reasons.push('Distance unknown (location not recognised, +0)');

  if (c.status === 'out_of_stock' || c.quantity <= 0) warnings.push('Listed as out of stock.');
  else {
    const pts = Math.round(10 * Math.min(1, c.quantity / Math.max(1, req.quantity)));
    score += pts;
    reasons.push(c.quantity >= req.quantity
      ? `Listed quantity covers the request (+${pts})`
      : `Only ${c.quantity} of ${req.quantity} listed (+${pts})`);
  }
  warnings.push('Stock is supplier-reported and not verified in real time.');

  score = Math.min(100, score);
  return { partId: c.partId, score, label: labelFor(score), reasons, warnings, distanceKm: km };
}

export function rankMatches(req: RequestInput, candidates: Candidate[]): MatchResult[] {
  return candidates.map(c => scoreCandidate(req, c)).sort((a, b) => b.score - a.score);
}

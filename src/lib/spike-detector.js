// R3: early-warning detection.
// A spike = today's count for (store, category) exceeds factor x its average daily count over the previous `windowDays` days.
// `minCount` stops tiny numbers (1 vs 0) from raising false alarms.
const dayKey = (value) => new Date(value).toISOString().slice(0, 10);
const shiftDay = (key, days) => dayKey(Date.parse(`${key}T00:00:00Z`) + days * 86_400_000);

export function detectSpikes(events, { today, windowDays = 14, factor = 2, minCount = 4 } = {}) {
  const todayKey = dayKey(today ?? Date.now());
  const windowStart = shiftDay(todayKey, -windowDays);
  const groups = new Map();
  for (const event of events) {
    const day = dayKey(event.date);
    if (day > todayKey || day < windowStart) continue;
    const key = `${event.store}\u0000${event.category}`;
    if (!groups.has(key)) groups.set(key, { store: event.store, category: event.category, today: 0, past: 0 });
    const group = groups.get(key);
    if (day === todayKey) group.today += 1;
    else group.past += 1;
  }
  const spikes = [];
  for (const group of groups.values()) {
    const average = group.past / windowDays;
    if (group.today >= minCount && group.today > factor * average) {
      spikes.push({ store: group.store, category: group.category, today: group.today, average: Number(average.toFixed(2)), ratio: average ? Number((group.today / average).toFixed(1)) : null, date: todayKey });
    }
  }
  return spikes.sort((a, b) => b.today - a.today);
}

// Groups unseen complaint topics: greedy clustering on word overlap (cosine), each cluster keeps 3 example comments.
const words = (text) => new Set((String(text).toLowerCase().match(/[\p{L}\p{M}\p{N}]{3,}/gu) ?? []));
const similarity = (a, b) => {
  if (!a.size || !b.size) return 0;
  let shared = 0;
  for (const word of a) if (b.has(word)) shared += 1;
  return shared / Math.sqrt(a.size * b.size);
};

export function clusterTopics(comments, { threshold = 0.3, minSize = 3 } = {}) {
  const clusters = [];
  for (const comment of comments) {
    const vector = words(comment);
    let best = null;
    let bestScore = 0;
    for (const cluster of clusters) {
      const score = similarity(vector, cluster.vector);
      if (score > bestScore) { bestScore = score; best = cluster; }
    }
    if (best && bestScore >= threshold) {
      best.members.push(comment);
      for (const word of vector) best.vector.add(word);
    } else clusters.push({ vector: new Set(vector), members: [comment] });
  }
  return clusters
    .filter((cluster) => cluster.members.length >= minSize)
    .map((cluster) => ({ size: cluster.members.length, examples: cluster.members.slice(0, 3) }))
    .sort((a, b) => b.size - a.size);
}

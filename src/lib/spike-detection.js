export function detectCategoryStoreSpike({ records, category, storeId, today = new Date(), fourteenDayAverage }) {
  const start = new Date(today);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setHours(23, 59, 59, 999);

  const todayCount = records.filter((record) => {
    if (record.category !== category || record.location_id !== storeId) return false;
    const submitted = new Date(record.submitted_at || record.created_date);
    return submitted >= start && submitted <= end;
  }).length;

  const average = fourteenDayAverage ?? (() => {
    const counts = [];
    for (let offset = 1; offset <= 14; offset += 1) {
      const dayStart = new Date(start);
      dayStart.setDate(dayStart.getDate() - offset);
      const dayEnd = new Date(dayStart);
      dayEnd.setHours(23, 59, 59, 999);
      counts.push(records.filter((record) => {
        if (record.category !== category || record.location_id !== storeId) return false;
        const submitted = new Date(record.submitted_at || record.created_date);
        return submitted >= dayStart && submitted <= dayEnd;
      }).length);
    }
    return counts.reduce((sum, count) => sum + count, 0) / 14;
  })();

  return {
    todayCount,
    fourteenDayAverage: average,
    flagged: todayCount > 2 * average,
    ratio: average > 0 ? todayCount / average : todayCount,
  };
}

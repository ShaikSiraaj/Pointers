export async function fetchAllPages(fetchPage, pageSize = 1000) {
  const rows = [];

  for (let skip = 0; ; skip += pageSize) {
    const page = await fetchPage({ skip, limit: pageSize });
    if (!Array.isArray(page)) {
      throw new Error("Paged data query returned an invalid result.");
    }
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

export function parsePagination(query = {}, defaults = { page: 1, limit: 20, maxLimit: 100 }) {
  const page = Math.max(1, Number.parseInt(query.page ?? defaults.page, 10) || defaults.page);
  const rawLimit = Number.parseInt(query.limit ?? defaults.limit, 10) || defaults.limit;
  const limit = Math.min(defaults.maxLimit, Math.max(1, rawLimit));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}

export function buildPaginationMeta({ page, limit, total }) {
  return {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

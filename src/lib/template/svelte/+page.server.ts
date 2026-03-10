import type { PageServerLoad } from './$types';
import { db } from '$lib/server/db';
import { eq, count } from 'drizzle-orm';
import { categoryTable } from '$lib/server/schema';

export const load = (async ({depends, locals, url}) => {
  depends('getCategorias');

  let page = parseInt(url.searchParams.get("page") ?? "1")
  let pageSize = parseInt(url.searchParams.get("pageSize") ?? "30")
  if (pageSize > 100) pageSize = 100
  if (page < 1) page = 1
  const offset = (page - 1) * pageSize

  const activeString = url.searchParams.get('active')
  const active = activeString === 'true' ? true : activeString === 'false' ? false : undefined

  const [categories, [countCategory]] = await db.batch([
    db
      .select()
      .from(categoryTable)
      .limit(pageSize)
      .offset(offset)
      .where(active ? eq(categoryTable.active, active) : undefined),

    db
      .select({ count: count(categoryTable.id) })
      .from(categoryTable)
      .where(active ? eq(categoryTable.active, active) : undefined),
  ]);

  const total = countCategory.count;
  return {
    categories,
    total,
  };
}) satisfies PageServerLoad;

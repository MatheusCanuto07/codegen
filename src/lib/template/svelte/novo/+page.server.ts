import { db } from '$lib/server/db';
import { categoryTable, themeTable } from '$lib/server/schema';
import type { NewCategoryType } from '$lib/server/schema/schema';
import { processCategoryForm } from '../validityCategoryForm';
import type { PageServerLoad } from './$types';
import { fail } from '@sveltejs/kit';

export const load = (async () => {
  const [themes] = await Promise.all([db.select().from(themeTable)]);
  return {
    themes
  };
}) satisfies PageServerLoad;

export const actions = {
  default: async ({ request, locals }) => {
    const result = await processCategoryForm(request);

    if (!result.success) {
      return fail(422, { success: false, errors: result.errors });
    }

    try {
      let insertedNewCategory : NewCategoryType = {
        ...result.data,
        idUser: 1,
        createdAt : new Date(),
      }
      await db.insert(categoryTable).values(insertedNewCategory);
      return { success: true };
    } catch (e) {
      console.log(e);
      return fail(400, {
        success: false,
        exception: "Ocorreu uma excecao nao tratada, favor contatar o suporte.",
      });
    }
  }
};

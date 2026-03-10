import type { Actions, PageServerLoad } from "./$types";
import { db } from "$lib/server/db";
import { categoryTable, type CategoryType, themeTable } from "$lib/server/schema/schema";
import { eq } from "drizzle-orm";
import { fail } from "@sveltejs/kit";
import { processCategoryForm } from "../validityCategoryForm";

export const load = (async ({ params, locals }) => {
  if (!params.id) {
    return fail(400, {
      success: false,
      message: "Categoria nao encontrada",
    });
  }

  const idCategoria = parseInt(params.id);
  const [category, themes] = await Promise.all([
    db.select().from(categoryTable).where(eq(categoryTable.id, idCategoria)),
    db.select().from(themeTable),
  ]);

  return {
    category: category[0],
    themes,
  };
}) satisfies PageServerLoad;

export const actions = {
  default: async ({ request, locals, params }) => {
    const result = await processCategoryForm(request);

    let id = parseInt(params.id);
    if (!result.success) {
      return fail(422, { success: false, errors: result.errors });
    }

    if (!id) {
      return fail(400, {
        success: false,
        message: "Categoria nao encontrada",
      });
    }

    try {
      let editedCategory : CategoryType = {
        ...result.data,
        id,
      }
      await db.update(categoryTable).set(editedCategory).where(eq(categoryTable.id, editedCategory.id));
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

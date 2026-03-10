import { json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import JSZip from "jszip";
import { parseSchema } from "$lib/server/schemaParser";
import {
  genValidityForm,
  genListPageServer,
  genListPageSvelte,
  genEditPageServer,
  genEditPageSvelte,
  genFormComponent,
  genNewPageServer,
  genNewPageSvelte,
} from "$lib/server/codeGenerator";

export const POST: RequestHandler = async ({ request }) => {
  let schema: string;
  let framework: string;

  try {
    const formData = await request.formData();
    schema = formData.get("schema")?.toString().trim() ?? "";
    framework = formData.get("framework")?.toString() ?? "";
  } catch {
    return json({ error: "Requisição inválida." }, { status: 400 });
  }

  if (!schema) {
    return json({ error: "O campo schema é obrigatório." }, { status: 422 });
  }

  let parsed;
  try {
    parsed = parseSchema(schema);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Schema inválido.";
    return json({ error: msg }, { status: 422 });
  }

  const { entityNameLower, entityName } = parsed;

  const files: Record<string, string> = {
    [`${entityNameLower}/validity${entityName}Form.ts`]: genValidityForm(parsed),
    [`${entityNameLower}/+page.server.ts`]: genListPageServer(parsed),
    [`${entityNameLower}/+page.svelte`]: genListPageSvelte(parsed),
    [`${entityNameLower}/Form${entityName}.svelte`]: genFormComponent(parsed),
    [`${entityNameLower}/[id]/+page.server.ts`]: genEditPageServer(parsed),
    [`${entityNameLower}/[id]/+page.svelte`]: genEditPageSvelte(parsed),
    [`${entityNameLower}/novo/+page.server.ts`]: genNewPageServer(parsed),
    [`${entityNameLower}/novo/+page.svelte`]: genNewPageSvelte(parsed),
  };

  const zip = new JSZip();
  for (const [path, content] of Object.entries(files)) {
    zip.file(path, content);
  }

  const buffer = await zip.generateAsync({ type: "nodebuffer" });

  return new Response(buffer, {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${entityNameLower}.zip"`,
    },
  });
};

import type { ParsedSchema, ColumnDef } from "./schemaParser";

// ─── Helpers ─────────────────────────────────────────────────────────────────

function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function isActiveCol(schema: ParsedSchema) {
  return schema.columns.some((c) => c.name === "active");
}

/** Human-readable label from camelCase field name */
function fieldLabel(name: string) {
  return cap(name.replace(/([A-Z])/g, " $1").trim());
}

/** The TS type for a form field (used in validity form) */
function colFormValue(col: ColumnDef): string {
  if (col.type === "integer" && col.mode === "boolean") return "boolean";
  if (col.type === "integer") return "string"; // will parseInt later
  return "string";
}

// ─── 1. Validity Form ─────────────────────────────────────────────────────────

export function genValidityForm(schema: ParsedSchema): string {
  const { entityName, entityNameLower, formColumns } = schema;

  const extractLines = formColumns
    .map((col) => {
      if (col.type === "integer" && col.mode === "boolean") {
        return `  const ${col.name} = formData.get("${col.name}") === "true";`;
      }
      return `  const ${col.name} = formData.get("${col.name}")?.toString() ?? "";`;
    })
    .join("\n");

  const validationLines = formColumns
    .map((col) => {
      if (col.type === "text" && col.isNotNull && !col.hasDefault) {
        return `  if (!${col.name} || ${col.name}.length < 1) errors.${col.name} = "${fieldLabel(col.name)} é obrigatório";`;
      }
      if (col.isForeignKey && col.isNotNull) {
        return `  if (!${col.name}) errors.${col.name} = "${fieldLabel(col.name)} é obrigatório";`;
      }
      return null;
    })
    .filter(Boolean)
    .join("\n");

  const dataFields = formColumns
    .map((col) => {
      if (col.type === "integer" && col.mode === "boolean") {
        return `      ${col.name},`;
      }
      if (col.type === "integer") {
        return `      ${col.name}: parseInt(${col.name}),`;
      }
      return `      ${col.name},`;
    })
    .join("\n");

  return `import type { ${entityName}Type } from '$lib/server/schema';

type FormResult =
  | { success: false; errors: Record<string, string> }
  | { success: true; data: ${entityName}Type };

export async function process${entityName}Form(request: Request): Promise<FormResult> {
  const formData = await request.formData();
${extractLines}

  const errors: Record<string, string> = {};

${validationLines}

  if (Object.keys(errors).length > 0) {
    return { success: false, errors };
  }

  return {
    success: true,
    data: {
${dataFields}
    } as ${entityName}Type,
  };
}
`;
}

// ─── 2. List Page Server ──────────────────────────────────────────────────────

export function genListPageServer(schema: ParsedSchema): string {
  const { variableName, entityName, entityNameLower } = schema;
  const hasActive = isActiveCol(schema);
  const plural = `${entityNameLower}s`;

  const activeFilterParam = hasActive
    ? `\n  const activeString = url.searchParams.get('active')
  const active = activeString === 'true' ? true : activeString === 'false' ? false : undefined\n`
    : "";

  const whereClause = hasActive
    ? `      .where(active !== undefined ? eq(${variableName}.active, active) : undefined),`
    : `      .where(undefined),`;

  const whereClauseCount = hasActive
    ? `      .where(active !== undefined ? eq(${variableName}.active, active) : undefined),`
    : `      .where(undefined),`;

  return `import type { PageServerLoad } from './$types';
import { db } from '$lib/server/db';
import { eq, count } from 'drizzle-orm';
import { ${variableName} } from '$lib/server/schema';

export const load = (async ({ depends, url }) => {
  depends('get${cap(plural)}');

  let page = parseInt(url.searchParams.get("page") ?? "1");
  let pageSize = parseInt(url.searchParams.get("pageSize") ?? "30");
  if (pageSize > 100) pageSize = 100;
  if (page < 1) page = 1;
  const offset = (page - 1) * pageSize;
${activeFilterParam}
  const [${plural}, [count${entityName}]] = await db.batch([
    db
      .select()
      .from(${variableName})
      .limit(pageSize)
      .offset(offset)
${whereClause}

    db
      .select({ count: count(${variableName}.id) })
      .from(${variableName})
${whereClauseCount}
  ]);

  const total = count${entityName}.count;
  return {
    ${plural},
    total,
  };
}) satisfies PageServerLoad;
`;
}

// ─── 3. List Page Svelte ──────────────────────────────────────────────────────

export function genListPageSvelte(schema: ParsedSchema): string {
  const { entityName, entityNameLower, displayColumns } = schema;
  const plural = `${entityNameLower}s`;
  const hasActive = isActiveCol(schema);

  const thCols = displayColumns
    .map((c) => `          <th>${fieldLabel(c.name)}</th>`)
    .join("\n");

  const tdCols = displayColumns
    .map((c) => {
      if (c.mode === "boolean") {
        return `              <td>{item.${c.name} ? 'Sim' : 'Não'}</td>`;
      }
      return `              <td>{item.${c.name}}</td>`;
    })
    .join("\n");

  const activeRowClass = hasActive ? `class={item.active ? "" : "line-through"}` : "";

  const localStorageBlock = hasActive
    ? `  const LOCALSTORAGE_KEY = "${entityNameLower}_filters";
  let isLoading = $state(true);

  onMount(async () => {
    const activeParam = url.searchParams.get("active");
    if (activeParam) {
      saveToLocalStorage(LOCALSTORAGE_KEY, { active: activeParam });
      isLoading = false;
      return;
    }
    const saved = loadFromLocalStorage(LOCALSTORAGE_KEY) as { active: string } | null;
    if (saved) {
      if (!activeParam) url.searchParams.set("active", saved.active);
    } else {
      if (!activeParam) url.searchParams.set("active", "false");
      saveToLocalStorage(LOCALSTORAGE_KEY, { active: url.searchParams.get("active")! });
    }
    await goto(\`\${url.pathname}?\${url.searchParams.toString()}\`);
    isLoading = false;
  });

  $effect(() => {
    const active = url.searchParams.get("active");
    if (active) saveToLocalStorage(LOCALSTORAGE_KEY, { active });
  });`
    : `  let isLoading = $state(false);`;

  const localStorageImports = hasActive
    ? `  import { loadFromLocalStorage, saveToLocalStorage } from "$lib/utils/localStorageLogic";
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { SvelteURL } from "svelte/reactivity";
  import { page } from "$app/state";`
    : "";

  const urlDecl = hasActive ? `  let url = new SvelteURL(page.url);` : "";

  return `<script lang="ts">
  import type { PageProps } from "./$types";
  import Breadcrumbs from "$lib/components/Breadcrumbs.svelte";
  import Actions from "$lib/components/Actions.svelte";
  import UpdatePage from "$lib/components/buttons/UpdatePage.svelte";
${localStorageImports}

  let { data }: PageProps = $props();
  let { ${plural}, total } = $derived(data);
${urlDecl}
${localStorageBlock}
</script>

<Breadcrumbs items={[
  { href: '/home', label: 'Home' },
  { href: '/home/${entityNameLower}', label: '${entityName}' }
]} />

<Actions actions={[
  { href: '/home/${entityNameLower}/novo', label: 'Adicionar', class: 'btn-success' }
]} />

<div class="w-full mt-5">
  <div class="overflow-x-auto overflow-y-auto max-h-125 rounded-xl border border-base-content">
    <table class="table w-full">
      <thead class="sticky top-0 bg-base-100 z-10 shadow-sm">
        <tr>
${thCols}
          <th>Ações</th>
        </tr>
      </thead>
      <tbody>
        {#if isLoading}
          <tr>
            <td colspan="${displayColumns.length + 1}" class="text-center">
              <span class="loading loading-dots loading-sm"></span>
            </td>
          </tr>
        {:else if ${plural}.length === 0}
          <tr>
            <td colspan="${displayColumns.length + 1}" class="text-center">
              Nenhum registro encontrado
            </td>
          </tr>
        {:else}
          {#each ${plural} as item}
            <tr ${activeRowClass}>
${tdCols}
              <td>
                <div class="dropdown dropdown-left">
                  <div tabindex="0" role="button" class="btn m-1">...</div>
                  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
                  <ul tabindex="0" class="dropdown-content menu bg-base-100 rounded-box z-1 w-52 p-2 shadow-sm">
                    <li>
                      <a class="btn btn-success" href="/home/${entityNameLower}/{item.id}">Editar</a>
                    </li>
                  </ul>
                </div>
              </td>
            </tr>
          {/each}
        {/if}
      </tbody>
    </table>
  </div>
  <UpdatePage
    entityName="${entityNameLower}"
    displayItems={${plural}.length}
    totalItems={total}
    pluralName="${plural}"
  />
</div>
`;
}

// ─── 4. Edit Page Server ─────────────────────────────────────────────────────

export function genEditPageServer(schema: ParsedSchema): string {
  const { variableName, entityName, entityNameLower } = schema;

  return `import type { Actions, PageServerLoad } from "./$types";
import { db } from "$lib/server/db";
import { ${variableName}, type ${entityName}Type } from "$lib/server/schema";
import { eq } from "drizzle-orm";
import { fail } from "@sveltejs/kit";
import { process${entityName}Form } from "../validity${entityName}Form";

export const load = (async ({ params }) => {
  if (!params.id) {
    return fail(400, { success: false, message: "${entityName} não encontrado" });
  }

  const id = parseInt(params.id);
  const [${entityNameLower}] = await db.select().from(${variableName}).where(eq(${variableName}.id, id));

  return { ${entityNameLower} };
}) satisfies PageServerLoad;

export const actions = {
  default: async ({ request, params }) => {
    const result = await process${entityName}Form(request);
    const id = parseInt(params.id);

    if (!result.success) {
      return fail(422, { success: false, errors: result.errors });
    }

    if (!id) {
      return fail(400, { success: false, message: "${entityName} não encontrado" });
    }

    try {
      const edited: ${entityName}Type = { ...result.data, id };
      await db.update(${variableName}).set(edited).where(eq(${variableName}.id, id));
      return { success: true };
    } catch (e) {
      console.error(e);
      return fail(400, { success: false, exception: "Ocorreu uma exceção não tratada, favor contatar o suporte." });
    }
  },
};
`;
}

// ─── 5. Form Component ───────────────────────────────────────────────────────

function genFormFields(formColumns: ColumnDef[]): string {
  return formColumns
    .map((col) => {
      const label = fieldLabel(col.name);
      const required = col.isNotNull && !col.hasDefault ? ` <span class="text-red-500">*</span>` : "";
      const errClass = `{errors?.${col.name} ? 'input-error' : ''}`;
      const errSpan = `    {#if errors?.${col.name}}\n      <span class="text-error text-sm">{errors.${col.name}}</span>\n    {/if}`;

      if (col.type === "integer" && col.mode === "boolean") {
        return `  <div class="w-full md:w-3/12 pr-5 mt-3">
    <label for="${col.name}" class="label">
      <span class="label-text">${label}${required}</span>
    </label>
    <select id="${col.name}" name="${col.name}" value={String(entidade?.${col.name} ?? true)} class="select select-bordered w-full ${errClass}">
      <option value="true">Sim</option>
      <option value="false">Não</option>
    </select>
${errSpan}
  </div>`;
      }

      if (col.isForeignKey) {
        return `  <div class="w-full md:w-3/12 pr-5 mt-3">
    <label for="${col.name}" class="label">
      <span class="label-text">${label}${required}</span>
    </label>
    <!-- TODO: populate this select with the related entity's options -->
    <select id="${col.name}" name="${col.name}" value={String(entidade?.${col.name} ?? '')} class="select select-bordered w-full ${errClass}">
    </select>
${errSpan}
  </div>`;
      }

      if (col.type === "integer") {
        return `  <div class="w-full md:w-3/12 pr-5 mt-3">
    <label for="${col.name}" class="label">
      <span class="label-text">${label}${required}</span>
    </label>
    <input type="number" id="${col.name}" name="${col.name}" value={entidade?.${col.name} ?? ''} class="input input-bordered w-full ${errClass}" />
${errSpan}
  </div>`;
      }

      // text
      return `  <div class="w-full md:w-3/12 pr-5 mt-3">
    <label for="${col.name}" class="label">
      <span class="label-text">${label}${required}</span>
    </label>
    <input type="text" id="${col.name}" name="${col.name}" placeholder="${label}" value={entidade?.${col.name} ?? ''} class="input input-bordered w-full ${errClass}" />
${errSpan}
  </div>`;
    })
    .join("\n");
}

export function genFormComponent(schema: ParsedSchema): string {
  const { entityName, entityNameLower, formColumns } = schema;

  return `<script lang="ts">
  import { applyAction, enhance } from '$app/forms';
  import { showToast } from '$lib/components/toast/toastStore';
  import type { ${entityName}Type } from '$lib/server/schema';
  import { goto } from '$app/navigation';

  type FormErrors = Partial<Record<keyof ${entityName}Type, string>>;

  let {
    entidade = null,
    errors = $bindable({})
  }: {
    entidade: ${entityName}Type | null;
    errors?: FormErrors;
  } = $props();

  let isNew = entidade === null;
  let isLoading = $state(false);
</script>

<form
  method="POST"
  class="w-full flex flex-wrap p-6 rounded-xl shadow-md mb-10"
  use:enhance={({ cancel }) => {
    if (isLoading) { cancel(); return; }
    isLoading = true;
    return async ({ result }) => {
      if (result.status === 200) {
        showToast(\`\${isNew ? '${entityName} cadastrado' : '${entityName} atualizado'} com sucesso!\`, 'success');
        goto('/home/${entityNameLower}');
      } else {
        await applyAction(result);
        if (result.type === 'failure') {
          if (result.data?.errors) errors = result.data.errors as FormErrors;
          showToast(result.data?.exception as string ?? 'Ocorreu um erro!', 'error');
        }
        isLoading = false;
      }
    };
  }}
>
  <div class="w-full flex justify-between">
    <h1 class="text-2xl font-bold mb-1">{isNew ? 'Novo' : 'Editar'} ${entityName}</h1>
  </div>
  <div class="w-full divider"></div>
  <input type="hidden" name="id" value={entidade?.id ?? ''} />

  <div class="w-full flex flex-wrap">
${genFormFields(formColumns)}
  </div>

  <div class="w-full flex justify-end gap-2 mt-6">
    <a href="/home/${entityNameLower}" class="btn">Cancelar</a>
    <button type="submit" class="btn btn-primary" disabled={isLoading}>
      {isLoading ? 'Salvando...' : 'Salvar'}
    </button>
  </div>
</form>
`;
}

// ─── 6. Edit Page Svelte ─────────────────────────────────────────────────────

export function genEditPageSvelte(schema: ParsedSchema): string {
  const { entityName, entityNameLower } = schema;

  return `<script lang="ts">
  import Form${entityName} from '../Form${entityName}.svelte';
  import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';

  let { data } = $props();
  let entidade = $derived(data.${entityNameLower});
</script>

<Breadcrumbs items={[
  { href: '/home', label: 'Home' },
  { href: '/home/${entityNameLower}', label: '${entityName}' },
  { href: \`/home/${entityNameLower}/\${entidade?.id}\`, label: entidade?.id?.toString() ?? '' }
]} />

<Form${entityName} entidade={entidade ?? null} />
`;
}

// ─── 6. New Page Server ───────────────────────────────────────────────────────

export function genNewPageServer(schema: ParsedSchema): string {
  const { variableName, entityName, entityNameLower } = schema;
  const hasCols = schema.columns;

  const systemFields = schema.columns
    .filter((c) => c.name === "createdAt" || c.name === "idUser")
    .map((c) => {
      if (c.name === "createdAt") return "        createdAt: new Date(),";
      if (c.name === "idUser") return "        idUser: 1,";
      return null;
    })
    .filter(Boolean)
    .join("\n");

  return `import { db } from '$lib/server/db';
import { ${variableName}, type New${entityName}Type } from '$lib/server/schema';
import type { PageServerLoad } from './$types';
import { fail } from '@sveltejs/kit';
import { process${entityName}Form } from '../validity${entityName}Form';

export const load = (() => {
  return {};
}) satisfies PageServerLoad;

export const actions = {
  default: async ({ request }) => {
    const result = await process${entityName}Form(request);

    if (!result.success) {
      return fail(422, { success: false, errors: result.errors });
    }

    try {
      const novo: New${entityName}Type = {
        ...result.data,
${systemFields}
      };
      await db.insert(${variableName}).values(novo);
      return { success: true };
    } catch (e) {
      console.error(e);
      return fail(400, { success: false, exception: 'Ocorreu uma exceção não tratada, favor contatar o suporte.' });
    }
  },
};
`;
}

// ─── 8. New Page Svelte ───────────────────────────────────────────────────────

export function genNewPageSvelte(schema: ParsedSchema): string {
  const { entityName, entityNameLower } = schema;

  return `<script lang="ts">
  import Form${entityName} from '../Form${entityName}.svelte';
  import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';

  let { form } = $props();
</script>

<Breadcrumbs items={[
  { href: '/home', label: 'Home' },
  { href: '/home/${entityNameLower}', label: '${entityName}' },
  { href: '/home/${entityNameLower}/novo', label: 'Novo' }
]} />

<Form${entityName} entidade={null} />
`;
}

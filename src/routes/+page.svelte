<script lang="ts">
  let isLoading = $state(false);
  let errorMsg = $state('');

  async function handleSubmit(e: SubmitEvent) {
    e.preventDefault();
    const form = e.currentTarget as HTMLFormElement;
    const formData = new FormData(form);

    const schema = formData.get('schema')?.toString().trim() ?? '';
    if (!schema) {
      errorMsg = 'Cole o schema antes de gerar.';
      return;
    }

    errorMsg = '';
    isLoading = true;

    try {
      const res = await fetch('/api/generate', { method: 'POST', body: formData });

      if (!res.ok) {
        const body = await res.json().catch(() => ({ error: 'Erro desconhecido.' }));
        errorMsg = body.error ?? 'Erro ao gerar os arquivos.';
        return;
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const disposition = res.headers.get('Content-Disposition') ?? '';
      const nameMatch = disposition.match(/filename="([^"]+)"/);
      a.download = nameMatch?.[1] ?? 'gerado.zip';
      a.href = url;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      isLoading = false;
    }
  }
</script>

<form method="POST" onsubmit={handleSubmit}>
  <div class="flex flex-col justify-center md:px-56 md:py-20">
    <div class="w-full self-center md:w-6/12 pr-5">
      <label for="formatoSchema">
        <span class="label-text">Formato schema <span class="text-red-500">*</span></span>
        <select
          name="formatoSchema"
          id="formatoSchema"
          class="select select-bordered w-full">
          <option value="1">Drizzle Orm</option>
        </select>
      </label>
    </div>

    <div class="w-full self-center md:w-6/12 pr-5 mt-3">
      <label for="schema" class="label">
        <span class="label-text">Cole o seu schema aqui <span class="text-red-500">*</span></span>
      </label>
      <textarea
        placeholder="schema"
        id="schema"
        name="schema"
        class="input input-bordered w-full h-64"></textarea>  
    </div>

    <div class="w-full self-center md:w-6/12 pr-5 mt-3">
      <label for="framework">
        <span class="label-text">Framework <span class="text-red-500">*</span></span>
        <select
          name="framework"
          id="framework"
          class="select select-bordered w-full">
          <option value="1">Svelte / Svelte kit</option>
        </select>
      </label>
    </div>
    <div class="w-full self-center flex justify-end md:w-6/12 pr-5 mt-3">
      {#if errorMsg}
        <p class="text-error text-sm w-full text-right mb-1">{errorMsg}</p>
      {/if}
      <button class="btn btn-primary" disabled={isLoading}>
        {isLoading ? 'Gerando...' : 'Gerar'}
      </button>
    </div>
  </div>
</form>



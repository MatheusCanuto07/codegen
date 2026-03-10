<script lang="ts">
  import Formsveltetemplate from '$lib/components/form/Formsveltetemplate.svelte';
  import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';

  let { data } = $props();
</script>

<Breadcrumbs items={[
  { href: '/home', label: 'Home' },
  { href: '/home/categoria', label: 'Categoria' },
  { href: `/home/categoria/${data.category?.id}`, label: data.category?.name ?? '' }
]} />

<Formsveltetemplate themes={data.themes ?? []} entidade={data.category ?? null}/>
<script lang="ts">
  import Formsveltetemplate from '$lib/components/form/Formsveltetemplate.svelte';
  import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';

  let { form, data } = $props();
</script>

<Breadcrumbs items={[
  { href: '/home', label: 'Home' },
  { href: '/home/categoria', label: 'Categoria' },
  { href: '/home/categoria/novo', label: 'Adicionar' }
]} />

<Formsveltetemplate entidade={null} themes={data.themes}/>
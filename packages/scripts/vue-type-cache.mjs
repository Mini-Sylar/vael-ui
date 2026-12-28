// Under `tsdown --watch`, a prop added to a types file never reached the build: unplugin-vue clears
// Vue's type cache only under Vite, and an unchanged SFC reuses its compiled script. Pass the same
// compiler to unplugin-vue.
export function clearVueTypeCache(compiler) {
  return {
    name: 'vael-ui:clear-vue-type-cache',
    watchChange(id) {
      compiler.invalidateTypeCache(id)
      // A fresh descriptor makes every SFC compile its script again, with the new types.
      if (!id.endsWith('.vue')) compiler.parseCache.clear()
    },
  }
}

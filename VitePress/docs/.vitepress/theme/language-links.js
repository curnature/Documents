import { useData } from 'vitepress'
import { useLangs as useDefaultLangs } from 'vitepress/dist/client/theme-default/composables/langs.js'
import { computed } from 'vue'

export function useLangs(options) {
  const defaults = useDefaultLangs(options)
  if (!options?.correspondingLink) return defaults

  const { frontmatter } = useData()
  const homepages = useDefaultLangs().localeLinks

  return {
    currentLang: defaults.currentLang,
    localeLinks: computed(() => frontmatter.value.hasLocaleCounterpart
      ? defaults.localeLinks.value
      : homepages.value.map(({ link, text }) => ({ link: link.split('#', 1)[0], text })))
  }
}

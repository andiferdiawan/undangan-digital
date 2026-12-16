type MetaPixel = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void
  queue?: unknown[][]
  loaded?: boolean
  version?: string
}

export default defineNuxtPlugin(() => {
  const id = useRuntimeConfig().public.metaPixelId
  if (!/^\d+$/.test(id)) return

  const router = useRouter()
  const browser = window as Window & { fbq?: MetaPixel, _fbq?: MetaPixel }
  const trackPage = (path: string) => {
    if (path !== '/' && !/^\/(katalog|tema|pratinjau|checkout)(\/|$)/.test(path)) return

    if (!browser.fbq) {
      const fbq: MetaPixel = (...args) => {
        if (fbq.callMethod) fbq.callMethod(...args)
        else fbq.queue?.push(args)
      }
      fbq.queue = []
      fbq.loaded = true
      fbq.version = '2.0'
      browser.fbq = browser._fbq = fbq

      const script = document.createElement('script')
      script.async = true
      script.src = 'https://connect.facebook.net/en_US/fbevents.js'
      document.head.appendChild(script)
      fbq('init', id)
    }

    browser.fbq('trackSingle', id, 'PageView')
  }

  onNuxtReady(() => {
    trackPage(router.currentRoute.value.path)
    router.afterEach((to, from, failure) => {
      if (!failure && to.path !== from.path) trackPage(to.path)
    })
  })
})

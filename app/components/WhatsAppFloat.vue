<script setup lang="ts">
/**
 * Tombol WhatsApp melayang di semua halaman situs (dipasang di layout default; undangan tamu & pratinjau layar
 * penuh tidak memakai layout itu). Pengunjung dari link reseller diarahkan ke WhatsApp reseller tersebut,
 * selain itu ke admin (NUXT_PUBLIC_ADMIN_WHATSAPP).
 */
const route = useRoute()
const origin = useSiteOrigin()
const { reseller, whatsapp } = await useReferral()

const hidden = computed(() => route.path === '/admin' || route.path.startsWith('/admin/'))
// Halaman kirim undangan ke tamu punya bilah aksi tetap di bawah layar: tombol dinaikkan agar tidak menutupinya
const lifted = computed(() => /^\/dashboard\/[^/]+\/tamu\/?$/.test(route.path))
const who = computed(() => reseller.value?.business_name || 'Admin')
const href = computed(() => waLink(whatsapp.value, route.path.startsWith('/tema/')
  ? `Assalamu'alaikum, saya ingin dibantu membuat/edit undangan dengan tema ini: ${origin}${route.path}`
  : 'Assalamu\'alaikum, saya ingin bertanya tentang Undangan Virtual.'))
</script>

<template>
  <a
    v-if="!hidden" :href="href" target="_blank" rel="noopener" :aria-label="`Chat WhatsApp ${who}`"
    class="fixed right-4 z-40 flex h-14 w-14 items-center justify-center gap-2 rounded-full bg-[#25D366] text-white shadow-[0_10px_28px_-8px_rgba(18,140,74,0.65)] transition hover:bg-[#1ebe5b] active:scale-95 print:hidden md:right-6 md:w-auto md:px-5"
    :style="{ bottom: lifted ? 'calc(6.5rem + env(safe-area-inset-bottom))' : 'calc(1rem + env(safe-area-inset-bottom))' }"
  >
    <WhatsAppIcon class="h-7 w-7 shrink-0" />
    <span class="hidden text-sm font-semibold md:inline">Chat {{ who }}</span>
  </a>
</template>

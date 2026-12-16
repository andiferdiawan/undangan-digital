import { isIP } from 'node:net'
import type { H3Event } from 'h3'

const metaCookie = /^fb\.\d+\.\d{13}\.[A-Za-z0-9_-]{1,512}$/

interface MetaPurchase {
  fbp: string | null
  fbc: string | null
  client_user_agent?: string | null
  client_ip?: string | null
  paid_at: string
  value: number
}

/**
 * Browser pembeli saat checkout. Meta mewajibkan client_user_agent untuk event website (dan menganjurkan
 * client_ip_address); callback Tripay datang dari server Tripay, jadi nilainya harus diambil di sini.
 */
function buyerBrowser(event: H3Event) {
  const ua = String(getHeader(event, 'user-agent') ?? '').trim().slice(0, 1000)
  const ip = String(getRequestIP(event, { xForwardedFor: true }) ?? '').trim()
  return { userAgent: ua || null, ip: isIP(ip) ? ip : null }
}

export async function saveMetaAttribution(event: H3Event, orderId: string) {
  if (!useRuntimeConfig(event).public.metaPixelId) return
  const fbp = getCookie(event, '_fbp') || ''
  const fbc = getCookie(event, '_fbc') || ''
  if (!metaCookie.test(fbp) && !metaCookie.test(fbc)) return

  const browser = buyerBrowser(event)
  await serverRpc(event, 'server_save_meta_attribution', {
    p_order_id: orderId,
    p_fbp: metaCookie.test(fbp) ? fbp : null,
    p_fbc: metaCookie.test(fbc) ? fbc : null,
    p_user_agent: browser.userAgent,
    p_ip: browser.ip,
  }).catch(() => console.warn('[meta] checkout attribution could not be saved'))
}

export async function sendMetaPurchase(event: H3Event, orderId: string) {
  const config = useRuntimeConfig(event)
  const id = config.public.metaPixelId
  const { accessToken, apiVersion, testEventCode } = config.metaConversions
  if (!/^\d+$/.test(id) || !accessToken || !/^v\d+\.\d+$/.test(apiVersion)) return
  if (tripayConfig(event).mode !== 'production' && !testEventCode) return

  const purchase = await serverRpc<MetaPurchase | null>(event, 'server_get_meta_purchase', { p_order_id: orderId })
  if (!purchase) return

  const response = await $fetch<{ events_received: number }>(`https://graph.facebook.com/${apiVersion}/${id}/events`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
    timeout: 4000,
    retry: 0,
    body: {
      ...(testEventCode ? { test_event_code: testEventCode } : {}),
      data: [{
        event_name: 'Purchase',
        event_id: `purchase_${orderId}`,
        event_time: Math.floor(Date.parse(purchase.paid_at) / 1000),
        action_source: 'website',
        event_source_url: `${siteOrigin(event)}/`,
        user_data: {
          ...(purchase.fbp ? { fbp: purchase.fbp } : {}),
          ...(purchase.fbc ? { fbc: purchase.fbc } : {}),
          ...(purchase.client_user_agent ? { client_user_agent: purchase.client_user_agent } : {}),
          ...(purchase.client_ip ? { client_ip_address: purchase.client_ip } : {}),
        },
        custom_data: { currency: 'IDR', value: purchase.value },
      }],
    },
  })

  if (response.events_received !== 1) throw new Error('Meta did not accept Purchase')
  if (!testEventCode) {
    await serverRpc(event, 'server_finish_meta_purchase', { p_order_id: orderId })
  }
}

'use client'
import { createClient } from '@/lib/supabase/client'
import { VAPID_PUBLIC_KEY } from './config'

export type PushSupport =
  /** Le navigateur ne sait pas recevoir de push. */
  | 'unsupported'
  /** iPhone ou iPad dans Safari : le push n'existe que dans l'appli ajoutée à l'écran d'accueil. */
  | 'ios-install'
  | 'available'

export function isIos(): boolean {
  if (typeof navigator === 'undefined') return false
  // iPadOS se présente comme un Mac : on le reconnaît à son écran tactile.
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
}

export function pushSupport(): PushSupport {
  if (typeof window === 'undefined') return 'unsupported'
  const capable = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  if (isIos() && !isStandalone()) return 'ios-install'
  return capable ? 'available' : 'unsupported'
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const padded = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(padded)
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

async function registration(): Promise<ServiceWorkerRegistration> {
  return (await navigator.serviceWorker.getRegistration('/')) ?? navigator.serviceWorker.register('/sw.js', { scope: '/' })
}

/** L'abonnement actuel de cet appareil, s'il en a un et que la permission tient toujours. */
export async function currentSubscription(): Promise<PushSubscription | null> {
  if (pushSupport() !== 'available' || Notification.permission !== 'granted') return null
  const reg = await navigator.serviceWorker.getRegistration('/')
  return (await reg?.pushManager.getSubscription()) ?? null
}

/**
 * Demande la permission (au geste, jamais à l'ouverture d'un écran), abonne l'appareil et
 * l'enregistre. Rend la permission obtenue.
 */
export async function enablePush(): Promise<NotificationPermission> {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return permission
  const reg = await registration()
  await navigator.serviceWorker.ready
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) }))
  const json = sub.toJSON()
  const { error } = await createClient().rpc('register_push_subscription', {
    p_endpoint: sub.endpoint,
    p_p256dh: json.keys?.p256dh ?? '',
    p_auth: json.keys?.auth ?? '',
  })
  if (error) {
    await sub.unsubscribe().catch(() => {})
    // PGRST202 : la fonction n'existe pas, la migration des notifications manque en base.
    throw new Error(error.code === 'PGRST202' ? 'les notifications ne sont pas encore activées sur le serveur' : error.message)
  }
  return permission
}

/**
 * Retire l'abonnement de cet appareil : de la base d'abord (tant que la session existe), puis
 * du navigateur. Appelée aussi à la déconnexion — un téléphone prêté ne doit pas recevoir les
 * nouvelles du compte précédent. Ne lève jamais.
 */
export async function disablePush(): Promise<void> {
  try {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
    const reg = await navigator.serviceWorker.getRegistration('/')
    const sub = await reg?.pushManager.getSubscription()
    if (!sub) return
    await createClient().from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
    await sub.unsubscribe()
  } catch {
    // Hors ligne : le navigateur se désabonnera au prochain essai, et un endpoint mort répond
    // 410 au premier envoi, ce qui l'efface côté serveur.
  }
}

let timer: ReturnType<typeof setTimeout> | null = null

/**
 * Demande au serveur d'envoyer ce qu'on vient de causer. Regroupe les appels rapprochés (un
 * glisser qui réassigne plusieurs tickets) en un seul. `keepalive` : la requête part même si la
 * page se ferme juste après.
 */
export function requestPushFlush(delayMs = 400): void {
  if (typeof window === 'undefined') return
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => {
    timer = null
    fetch('/api/push/flush', { method: 'POST', keepalive: true, credentials: 'same-origin' }).catch(() => {})
  }, delayMs)
}

// Alerts for phones with the Braaicast app (Android, later iPhone): sent through Firebase Cloud
// Messaging with the service account that's already set up, instead of Web Push.
// Needs firebase-admin initialised first.
export const APP_GONE = new Set(['messaging/registration-token-not-registered', 'messaging/invalid-registration-token']);

export async function sendApp(token, m, ttlSeconds, appUrl) {
  const { getMessaging } = await import('firebase-admin/messaging');
  await getMessaging().send({
    token,
    notification: { title: m.title, body: m.body },
    data: { url: m.url || appUrl },
    android: {
      ttl: ttlSeconds * 1000, priority: 'high',
      notification: { tag: m.tag, icon: 'ic_stat_braai', color: '#e5533c', channelId: 'braai' },
    },
  });
}

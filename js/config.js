// Public VAPID key for Web Push. Safe to commit. The matching private key goes
// into the GitHub secret VAPID_PRIVATE_KEY (see README). Regenerate with:
//   python3 scripts/vapid_keys.py
export const VAPID_PUBLIC_KEY = 'BJVPb6qcPdLuKjpHcaa-68y6o6RYsZzp5uZgh3RlrW1Zhmpk9lveIGLIkCONlbaQSRKw1GIIHDKfH2HqXr8Sxb8';

export const DEFAULT_LOCATION = {
  id: 'observatory-ct', name: 'Observatory', region: 'Cape Town, Western Cape',
  lat: -33.938, lon: 18.472,
};

// Shown in the privacy note so people can ask about their data. Leave empty to hide the line.
export const CONTACT_EMAIL = '';

// The app owner's account ID (Firebase → Authentication → Users). Only this account can open the players list.
export const OWNER_UID = 'D5DasYTVw0VJUXq0SJI4W2mk9Rk1';

// Android app test: the sign-up screen shows Android phones and computers (not iPhones or the app itself) how to join.
// Set both to '' to hide it, e.g. once the app is public on Google Play.
export const ANDROID_TEST_GROUP = 'https://groups.google.com/g/braaicast-testers';
export const ANDROID_TEST_JOIN = 'https://play.google.com/apps/testing/za.co.braaicast.app';

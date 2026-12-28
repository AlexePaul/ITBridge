import { createECDH, hkdfSync } from 'crypto';
import { jwtConstants } from 'src/constants/jwtConstants';

export interface VapidKeys {
    publicKey: string;
    privateKey: string;
}

/**
 * The key pair the push services recognise this server by (RFC 8292), derived from a secret the
 * platform already has.
 *
 * Derived rather than configured: a key pair of its own would be one more secret to create, store
 * and copy to the server before the first notification could be sent, and a missing one would look
 * like a phone that stays quiet. HKDF with its own label keeps the result independent of the
 * tokens the secret signs. Rotating the secret changes the pair; the browser compares the key it
 * subscribed with against the one it is given and subscribes again.
 */
export function vapidKeysFrom(secret: string): VapidKeys {
    // A P-256 private key is any number from 1 to n-1. 32 derived bytes fall outside that about once
    // in four billion; the counter then gives the next candidate instead of an exception.
    for (let attempt = 0; ; attempt += 1) {
        const candidate = Buffer.from(hkdfSync('sha256', secret, '', `itbridge web push ${attempt}`, 32));
        const curve = createECDH('prime256v1');
        try {
            curve.setPrivateKey(candidate);
        } catch {
            continue;
        }
        return { publicKey: curve.getPublicKey().toString('base64url'), privateKey: candidate.toString('base64url') };
    }
}

let cached: VapidKeys | null = null;

export function vapidKeys(): VapidKeys {
    cached ??= vapidKeysFrom(jwtConstants.accessTokenSecret);
    return cached;
}

import { createECDH } from 'crypto';
import { vapidKeysFrom } from './vapid';

describe('the key pair notifications are signed with', () => {
    it('is the same on every start, or every phone would have to subscribe again', () => {
        expect(vapidKeysFrom('a secret long enough')).toEqual(vapidKeysFrom('a secret long enough'));
    });

    it('changes with the secret', () => {
        expect(vapidKeysFrom('one secret').publicKey).not.toBe(vapidKeysFrom('another secret').publicKey);
    });

    it('is a P-256 pair in the shape the push services take', () => {
        const { publicKey, privateKey } = vapidKeysFrom('a secret long enough');
        const curve = createECDH('prime256v1');
        curve.setPrivateKey(Buffer.from(privateKey, 'base64url'));

        expect(Buffer.from(publicKey, 'base64url')).toHaveLength(65);
        expect(curve.getPublicKey().toString('base64url')).toBe(publicKey);
    });
});

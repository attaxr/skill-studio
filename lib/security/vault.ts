import { ConvexError } from 'convex/values';

const KEY_VARIABLE = 'SKILL_STUDIO_ENCRYPTION_KEY';
const KEY_BYTES = 32;
const IV_BYTES = 12;

export interface SealedSecret {
  ciphertext: string;
  iv: string;
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(encoded: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0));
}

async function encryptionKey(): Promise<CryptoKey> {
  const encoded = process.env[KEY_VARIABLE];
  if (!encoded) throw new ConvexError('Credential encryption is not configured for this deployment.');
  const raw = fromBase64(encoded);
  if (raw.length !== KEY_BYTES) throw new ConvexError('The credential encryption key must decode to 32 bytes.');
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

export async function sealSecret(plaintext: string): Promise<SealedSecret> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    await encryptionKey(),
    new TextEncoder().encode(plaintext),
  );
  return { ciphertext: toBase64(new Uint8Array(encrypted)), iv: toBase64(iv) };
}

export async function openSecret({ ciphertext, iv }: SealedSecret): Promise<string> {
  try {
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(iv) },
      await encryptionKey(),
      fromBase64(ciphertext),
    );
    return new TextDecoder().decode(decrypted);
  } catch {
    throw new ConvexError('Saved credentials could not be decrypted. Save the key or token again.');
  }
}

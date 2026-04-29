// Generate a valid NextAuth JWT session token for puppeteer
import { SignJWT } from 'jose';
import { createHash } from 'crypto';

const NEXTAUTH_SECRET = process.env.NEXTAUTH_SECRET;
if (!NEXTAUTH_SECRET) {
  console.error('NEXTAUTH_SECRET not set');
  process.exit(1);
}

// NextAuth derives the encryption key from the secret
function getDerivedEncryptionKey(secret) {
  return createHash('sha256')
    .update(`${secret}`)
    .digest();
}

const userId = process.argv[2] || '';
const email = process.argv[3] || 'tales.pioli@gmail.com';
const name = process.argv[4] || 'Tales';

async function generateToken() {
  const key = getDerivedEncryptionKey(NEXTAUTH_SECRET);

  const token = await new SignJWT({
    id: userId,
    email: email,
    name: name,
    sub: userId,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 86400,
  })
    .setProtectedHeader({ alg: 'dir', enc: 'A256CBC-HS512' })
    .setIssuedAt()
    .setExpirationTime('24h')
    .encrypt(key);

  console.log(token);
}

generateToken().catch(console.error);

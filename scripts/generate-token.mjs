// Generate a valid NextAuth v5 session token using @auth/core/jwt encode
import { encode } from '@auth/core/jwt';

const secret = process.env.NEXTAUTH_SECRET;
const salt = 'authjs.session-token';

const token = await encode({
  token: {
    id: 'cmltbxi63001use2le5h9dozq',
    email: 'tales.pioli@gmail.com',
    name: 'Talao ADM',
    sub: 'cmltbxi63001use2le5h9dozq',
  },
  secret,
  salt,
});

console.log(token);

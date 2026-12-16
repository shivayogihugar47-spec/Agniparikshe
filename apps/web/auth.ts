import NextAuth, { type DefaultSession } from 'next-auth';
import 'next-auth/jwt';
import GitHub from 'next-auth/providers/github';

declare module 'next-auth' {
  interface Session {
    name: string;
    username: string;
    avatarUrl?: string;
    user: DefaultSession['user'];
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    username?: string;
    avatarUrl?: string;
  }
}

export function isAuthConfigured(): boolean {
  return Boolean(
    process.env.AUTH_GITHUB_ID &&
      process.env.AUTH_GITHUB_SECRET &&
      process.env.AUTH_SECRET,
  );
}

const SEVEN_DAYS_IN_SECONDS = 7 * 24 * 60 * 60;

export const { handlers, auth, signIn, signOut } = NextAuth({
  secret: process.env.AUTH_SECRET,
  providers: [
    GitHub({
      clientId: process.env.AUTH_GITHUB_ID,
      clientSecret: process.env.AUTH_GITHUB_SECRET,
      authorization: {
        params: {
          scope: 'read:user user:email',
        },
      },
    }),
  ],
  session: {
    strategy: 'jwt',
    maxAge: SEVEN_DAYS_IN_SECONDS,
  },
  pages: {
    signIn: '/login',
    error: '/login',
  },
  callbacks: {
    jwt({ token, profile }) {
      if (profile) {
        if (typeof profile.login === 'string') {
          token.username = profile.login;
        }
        if (typeof profile.avatar_url === 'string') {
          token.avatarUrl = profile.avatar_url;
        }
        if (typeof profile.name === 'string' && profile.name.length > 0) {
          token.name = profile.name;
        } else if (typeof profile.login === 'string') {
          token.name = profile.login;
        }
      }
      return token;
    },
    session({ session, token }) {
      const username = token.username ?? '';
      const name =
        typeof token.name === 'string' && token.name.length > 0
          ? token.name
          : username;
      const avatarUrl = token.avatarUrl;

      session.name = name;
      session.username = username;
      session.avatarUrl = avatarUrl;

      if (session.user) {
        session.user.name = name;
        session.user.image = avatarUrl ?? null;
      }

      return session;
    },
  },
});

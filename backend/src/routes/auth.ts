import { Router, Request, Response } from 'express';
import { adminAuth, canAdminister, signSession } from '../middleware/adminAuth';
import { OAuth2Client } from 'google-auth-library';

const router = Router();

const DEFAULT_GOOGLE_CLIENT_ID = '1052384919677-1ns5sa8sn2oc9q0f1ri4h9ci4oos833u.apps.googleusercontent.com';
const GOOGLE_CLIENT_ID = (process.env.GOOGLE_CLIENT_ID || DEFAULT_GOOGLE_CLIENT_ID).trim();

const googleClient = new OAuth2Client(GOOGLE_CLIENT_ID);

// ─── POST /api/auth/google/callback — Google OAuth login ────────
// Receives the Google ID token from the frontend, verifies it,
// and issues a JWT session cookie.

router.post('/google/callback', async (req: Request, res: Response) => {
  const credential = req.body?.credential;

  if (!credential) {
    res.status(400).json({ error: 'Missing credential' });
    return;
  }

  try {
    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();
    if (!payload) {
      res.status(401).json({ error: 'Invalid token payload' });
      return;
    }

    const { sub, email, name, picture } = payload;

    if (!payload.email_verified || !email || !canAdminister(email)) {
      res.status(403).json({ error: 'A verified administrator account is required' });
      return;
    }
    const token = signSession({ sub, email, name, picture });

    // Set httpOnly cookie (sameSite: 'none' required for cross-domain on Render)
    res.cookie('agentguard_token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
      maxAge: 24 * 60 * 60 * 1000, // 24 hours
    });

    res.json({ user: { email, name, picture }, token });
  } catch (err) {
    console.error('[Auth] Google credential verification failed');
    res.status(401).json({ error: 'Invalid Google credential' });
  }
});

// ─── GET /api/auth/me — Get current user from JWT ───────────────

router.get('/me', adminAuth, (_req, res) => {
  res.json({ user: res.locals.user });
});

// ─── POST /api/auth/logout ──────────────────────────────────────

router.post('/logout', (_req: Request, res: Response) => {
  res.clearCookie('agentguard_token', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  });
  res.json({ message: 'Logged out' });
});

export default router;

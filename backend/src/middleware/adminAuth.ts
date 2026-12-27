import { randomBytes } from 'crypto';
import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

const production = process.env.NODE_ENV === 'production';
const configured = process.env.JWT_SECRET?.trim() || '';
const admins = new Set((process.env.ADMIN_EMAILS || '').split(',')
  .map(email => email.trim().toLowerCase()).filter(Boolean));
const strongSecret = configured.length >= 32 && !/change[-_ ]?me|example/i.test(configured);

if (production && (!strongSecret || !admins.size)) {
  throw new Error('Production requires a random JWT_SECRET (32+ characters) and ADMIN_EMAILS.');
}

// Never sign sessions with the public development placeholder.
const secret = strongSecret ? configured : randomBytes(32).toString('hex');

export function canAdminister(email?: string): boolean {
  if (!email) return false;
  return admins.size ? admins.has(email.toLowerCase()) : !production;
}

export function signSession(user: { sub: string; email: string; name?: string; picture?: string }) {
  return jwt.sign(user, secret, { algorithm: 'HS256', expiresIn: '24h' });
}

export function verifySession(token: string) {
  const payload = jwt.verify(token, secret, { algorithms: ['HS256'] });
  if (typeof payload === 'string' || !payload.sub || !payload.exp || typeof payload.email !== 'string'
      || !canAdminister(payload.email)) {
    throw new Error('Administrator access required');
  }
  return payload;
}

export function adminAuth(req: Request, res: Response, next: NextFunction): void {
  const bearer = req.header('Authorization')?.match(/^Bearer (.+)$/i);
  const token = bearer?.[1] || req.cookies?.agentguard_token;
  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  try {
    res.locals.user = verifySession(token);
  } catch {
    res.status(401).json({ error: 'Invalid or expired session' });
    return;
  }
  next();
}

import jwt from 'jsonwebtoken';
import User from '../../database/user.model.js';
import { env } from '../config/env.js';

export const signToken = (userId) =>
  jwt.sign({ sub: String(userId) }, env.jwtSecret, { algorithm: 'HS256', expiresIn: env.jwtExpiresIn });

export const requireAuth = async (req, res, next) => {
  try {
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }
    let payload;
    try {
      payload = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
    } catch {
      return res.status(401).json({ success: false, message: 'Invalid or expired session. Please sign in again.' });
    }
    const user = await User.findById(payload.sub).select('_id username');
    if (!user) return res.status(401).json({ success: false, message: 'Account no longer exists' });
    req.user = { id: String(user._id), username: user.username };
    return next();
  } catch (err) {
    return next(err);
  }
};

import bcrypt from 'bcryptjs';
import { body, validationResult } from 'express-validator';
import User from '../../database/user.model.js';
import asyncHandler from '../utils/asyncHandler.js';
import { env } from '../config/env.js';
import { signToken } from '../middleware/auth.middleware.js';

export const registerValidation = [
  body('username').trim().toLowerCase().matches(/^[a-z0-9_]{3,30}$/).withMessage('Username must be 3-30 characters: letters, numbers, underscore'),
  body('fullName').trim().isLength({ min: 2, max: 100 }).withMessage('Full name is required'),
  body('email').optional({ values: 'falsy' }).trim().toLowerCase().isEmail().withMessage('Invalid email'),
  body('password').isString().isLength({ min: 8, max: 128 }).withMessage('Password must be 8-128 characters'),
];

export const loginValidation = [
  body('username').trim().toLowerCase().notEmpty().withMessage('Username or email is required'),
  body('password').isString().notEmpty().withMessage('Password is required'),
];

export const publicUser = (u) => {
  const o = u.toObject ? u.toObject() : { ...u };
  delete o.passwordHash;
  return o;
};

const failValidation = (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400);
    throw new Error(errors.array().map((e) => e.msg).join(', '));
  }
};

export const register = asyncHandler(async (req, res) => {
  failValidation(req, res);
  const { username, fullName, email, password } = req.body;

  if (await User.exists({ username })) {
    res.status(409);
    throw new Error('Username is already taken');
  }
  if (email && (await User.exists({ email }))) {
    res.status(409);
    throw new Error('Email is already registered');
  }

  const passwordHash = await bcrypt.hash(password, env.bcryptRounds);
  const user = await User.create({ username, fullName, email: email || undefined, passwordHash });
  res.status(201).json({ success: true, token: signToken(user._id), data: publicUser(user) });
});

// Compare against a dummy hash when the user doesn't exist so timing does not reveal valid usernames.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 4);

export const login = asyncHandler(async (req, res) => {
  failValidation(req, res);
  const id = req.body.username;
  const user = await User.findOne({ $or: [{ username: id }, { email: id }] }).select('+passwordHash');
  const ok = await bcrypt.compare(req.body.password, user?.passwordHash || DUMMY_HASH);
  if (!user || !user.passwordHash || !ok) {
    res.status(401);
    throw new Error('Invalid username or password');
  }
  res.json({ success: true, token: signToken(user._id), data: publicUser(user) });
});

export const me = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id);
  res.json({ success: true, data: publicUser(user) });
});

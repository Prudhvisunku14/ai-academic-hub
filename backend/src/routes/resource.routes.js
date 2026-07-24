import { Router } from 'express';
import { body } from 'express-validator';
import {
  createResource,
  deleteResource,
  getResourceById,
  getResources,
  searchResources,
  updateResource,
  getProfile,
  updateProfile,
} from '../controllers/resource.controller.js';
import { RESOURCE_CATEGORIES } from '../../database/resource.model.js';

const router = Router();

const resourceValidation = [
  body('title').trim().notEmpty().withMessage('Title is required').isLength({ min: 2, max: 140 }),
  body('link').trim().notEmpty().withMessage('Link is required').isURL({
    protocols: ['http', 'https'],
    require_protocol: true,
    require_tld: false, // allow localhost, LAN IPs, and non-TLD URLs
  }).withMessage('Please enter a valid URL'),
  body('category')
    .trim()
    .notEmpty()
    .withMessage('Category is required')
    .isIn(RESOURCE_CATEGORIES)
    .withMessage('Please select a valid category'),
  body('description').optional({ values: 'falsy' }).isLength({ max: 500 }).withMessage('Description must not exceed 500 characters'),
  body('tags').optional(),
];

router.get('/profile', getProfile);
router.post('/profile', updateProfile);
router.get('/search', searchResources);
router.get('/', getResources);
router.get('/:id', getResourceById);
router.post('/', resourceValidation, createResource);
router.put('/:id', resourceValidation, updateResource);
router.delete('/:id', deleteResource);

export default router;

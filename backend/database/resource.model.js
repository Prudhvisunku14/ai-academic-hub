import mongoose from 'mongoose';

export const RESOURCE_CATEGORIES = [
  'GitHub',
  'LinkedIn',
  'GeeksforGeeks',
  'LeetCode',
  'Codeforces',
  'YouTube',
  'Documentation',
  'Blog/Article',
  'Notes',
  'Other',
];

export const RESOURCE_PLATFORMS = [
  'GitHub',
  'LinkedIn',
  'Instagram',
  'GeeksforGeeks',
  'YouTube',
  'Medium',
  'PDF Notes',
  'Local PDF Upload',
  'DOCX Notes',
  'Markdown Files',
  'Google Drive Links',
  'Notion Pages',
  'Research Papers (PDF)',
  'LeetCode',
  'Codeforces',
  'HackerRank',
  'Documentation',
  'Blog/Article',
  'Notes',
  'Other',
];

export const RESOURCE_TYPES = ['link', 'pdf', 'note', 'video', 'article'];

const resourceSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    fileId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'File',
      default: null,
    },
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      minlength: [2, 'Title must be at least 2 characters long'],
      maxlength: [250, 'Title must not exceed 250 characters'],
    },
    link: {
      type: String,
      required: [true, 'Link is required'],
      trim: true,
    },
    originalUrl: {
      type: String,
      trim: true,
      default: '',
    },
    fileUrl: {
      type: String,
      trim: true,
      default: '',
    },
    fileName: {
      type: String,
      trim: true,
      default: '',
    },
    fileType: {
      type: String,
      trim: true,
      default: '',
    },
    fileSize: {
      type: String,
      trim: true,
      default: '',
    },
    category: {
      type: String,
      enum: RESOURCE_CATEGORIES,
      required: [true, 'Category is required'],
    },
    platform: {
      type: String,
      default: 'Other',
    },
    resourceType: {
      type: String,
      enum: RESOURCE_TYPES,
      default: 'link',
    },
    description: {
      type: String,
      trim: true,
      maxlength: [2000, 'Description must not exceed 2000 characters'],
      default: '',
    },
    tags: {
      type: [String],
      default: [],
      set: (tags) =>
        Array.isArray(tags)
          ? tags.map((t) => String(t).trim().toLowerCase()).filter(Boolean)
          : String(tags || '')
              .split(',')
              .map((t) => t.trim().toLowerCase())
              .filter(Boolean),
    },
    thumbnail: {
      type: String,
      default: '',
    },
    uiCategory: {
      type: String,
      default: '',
    },
    extractedText: {
      type: String,
      default: '',
    },
    aiSummary: {
      type: String,
      default: '',
    },
    readingTime: {
      type: String,
      default: '1 min read',
    },
    isFavorite: {
      type: Boolean,
      default: false,
    },
    isBookmarked: {
      type: Boolean,
      default: false,
    },
    lastViewed: {
      type: Date,
      default: null,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

resourceSchema.index({ title: 'text', description: 'text', tags: 'text' });
resourceSchema.index({ owner: 1, createdAt: -1 });
resourceSchema.index({ category: 1, createdAt: -1 });
resourceSchema.index({ platform: 1 });
resourceSchema.index({ tags: 1 });
resourceSchema.index({ resourceType: 1 });

const Resource = mongoose.model('Resource', resourceSchema);

export default Resource;

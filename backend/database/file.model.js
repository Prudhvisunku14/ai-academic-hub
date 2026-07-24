import mongoose from 'mongoose';

const fileSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    resourceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Resource',
      default: null,
    },
    fileName: {
      type: String,
      required: [true, 'File name is required'],
      trim: true,
    },
    originalName: {
      type: String,
      trim: true,
      default: '',
    },
    fileUrl: {
      type: String,
      required: [true, 'File URL is required'],
      trim: true,
    },
    storageProvider: {
      type: String,
      enum: ['local', 'supabase', 's3', 'cloudinary'],
      default: 'supabase',
    },
    mimeType: {
      type: String,
      default: 'application/pdf',
    },
    extension: {
      type: String,
      default: 'pdf',
    },
    fileSize: {
      type: String,
      default: '0 MB',
    },
    extractedText: {
      type: String,
      default: '',
    },
    uploadDate: {
      type: Date,
      default: Date.now,
    },
    checksum: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

fileSchema.index({ owner: 1 });
fileSchema.index({ resourceId: 1 });
fileSchema.index({ fileUrl: 1 });

const File = mongoose.model('File', fileSchema);

export default File;

import mongoose from 'mongoose';

const fileSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    storagePath: { type: String, required: true },
    sha256: { type: String, default: '' },
    kind: { type: String, enum: ['pdf', 'docx', 'text'], default: 'pdf' },
    ragStatus: { type: String, enum: ['none', 'ready', 'failed'], default: 'none' },
    ragError: { type: String, default: '' },
    pageCount: { type: Number, default: 0 },
    chunkCount: { type: Number, default: 0 },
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
    storageProvider: {
      type: String,
      enum: ['local', 'supabase', 'memory'],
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

const File = mongoose.model('File', fileSchema);

export default File;

import mongoose from 'mongoose';

const collectionSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      index: true,
      default: null,
    },
    collectionName: {
      type: String,
      required: [true, 'Collection name is required'],
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    color: {
      type: String,
      default: 'blue',
    },
    icon: {
      type: String,
      default: 'Folder',
    },
    resourceIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Resource',
      },
    ],
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

collectionSchema.index({ owner: 1, collectionName: 1 });

const Collection = mongoose.model('Collection', collectionSchema);

export default Collection;

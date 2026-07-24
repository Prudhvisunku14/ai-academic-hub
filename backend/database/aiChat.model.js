import mongoose from 'mongoose';

const aiChatSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      index: true,
      default: null,
    },
    prompt: {
      type: String,
      required: [true, 'Prompt is required'],
      trim: true,
    },
    response: {
      type: String,
      required: [true, 'Response is required'],
      trim: true,
    },
    relatedResources: [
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

aiChatSchema.index({ owner: 1, createdAt: -1 });

const AIChat = mongoose.model('AIChat', aiChatSchema);

export default AIChat;

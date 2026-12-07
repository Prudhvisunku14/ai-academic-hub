import mongoose from 'mongoose';

const flashcardSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    resourceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Resource',
      required: true,
      index: true,
    },
    question: {
      type: String,
      required: true,
      trim: true,
    },
    answer: {
      type: String,
      required: true,
      trim: true,
    },
    topic: {
      type: String,
      trim: true,
      default: '',
    },
    source: { type: mongoose.Schema.Types.Mixed, default: null },
    difficulty: {
      type: String,
      enum: ['Easy', 'Medium', 'Hard'],
      default: 'Medium',
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

flashcardSchema.index({ resourceId: 1, createdAt: -1 });

const Flashcard = mongoose.model('Flashcard', flashcardSchema);

export default Flashcard;

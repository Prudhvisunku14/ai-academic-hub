import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: [true, 'Username is required'],
      unique: true,
      trim: true,
      lowercase: true,
    },
    fullName: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      sparse: true,
      default: null,
    },
    passwordHash: {
      type: String,
      default: '',
      select: false,
    },
    fieldOfStudy: {
      type: String,
      default: 'Computer Science',
      trim: true,
    },
    college: {
      type: String,
      default: '',
      trim: true,
    },
    academicYear: {
      type: String,
      default: '3rd Year',
      trim: true,
    },
    interests: {
      type: [String],
      default: ['DSA', 'Web Development'],
    },
    isProfileComplete: {
      type: Boolean,
      default: false,
    },
    learningGoals: {
      type: [String],
      default: [],
    },
    favoritePlatforms: {
      type: [String],
      default: [],
    },
    aiPreferences: {
      type: [String],
      default: [],
    },
    profileImage: {
      type: String,
      default: '',
    },
    settings: {
      darkMode: { type: Boolean, default: false },
      notifications: { type: Boolean, default: true },
      aiEnabled: { type: Boolean, default: true },
    },
    statistics: {
      totalResources: { type: Number, default: 0 },
      totalPDFs: { type: Number, default: 0 },
      totalNotes: { type: Number, default: 0 },
      totalBookmarks: { type: Number, default: 0 },
      studyStreak: { type: Number, default: 1 },
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

userSchema.index({ fieldOfStudy: 1 });

const User = mongoose.model('User', userSchema);

export default User;

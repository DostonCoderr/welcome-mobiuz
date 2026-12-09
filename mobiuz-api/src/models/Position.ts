
import mongoose from 'mongoose';

const positionSchema = new mongoose.Schema(
  {
    name_uz: {
      type: String,
      required: true,
      trim: true,
    },

    name_ru: {
      type: String,
      required: true,
      trim: true,
    },

    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    is_active: {
      type: Boolean,
      default: true,
    },

    // Rahbar lavozimi ekanligini belgilaydi
    is_manager: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  { timestamps: true }
);

export const Position = mongoose.model('Position', positionSchema);

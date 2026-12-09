
import mongoose, { Document, Schema } from 'mongoose';

export interface IAdaptationSurveyVersion extends Document {
  survey: mongoose.Types.ObjectId;
  version: number;
  snapshot: Record<string, any>;
  changed_by: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const adaptationSurveyVersionSchema =
  new Schema<IAdaptationSurveyVersion>(
    {
      survey: {
        type: Schema.Types.ObjectId,
        ref: 'AdaptationSurvey',
        required: true,
        index: true,
      },

      version: {
        type: Number,
        required: true,
        min: 1,
      },

      snapshot: {
        type: Schema.Types.Mixed,
        required: true,
      },

      changed_by: {
        type: Schema.Types.ObjectId,
        ref: 'User',
        required: true,
      },
    },
    { timestamps: true }
  );

adaptationSurveyVersionSchema.index(
  { survey: 1, version: 1 },
  { unique: true }
);

export const AdaptationSurveyVersion =
  mongoose.model<IAdaptationSurveyVersion>(
    'AdaptationSurveyVersion',
    adaptationSurveyVersionSchema
  );

import mongoose, { Document, Schema } from 'mongoose';

export type SurveyStatus =
  | 'draft'
  | 'active'
  | 'completed'
  | 'archived';

export type SurveyAudience =
  | 'new_employees'
  | 'all_employees'
  | 'managers';

export type QuestionType =
  | 'text'
  | 'rating'
  | 'single'
  | 'multiple';

export interface ISurveyOption {
  value: string;
  label_uz: string;
  label_ru: string;
}

export interface IAdaptationQuestion {
  question_id: string;
  order: number;
  block?: string;
  type: QuestionType;
  title_uz: string;
  title_ru: string;
  description_uz?: string;
  description_ru?: string;
  required: boolean;
  min_rating?: number;
  max_rating?: number;
  options?: ISurveyOption[];
}

// TZ: shkala izohlari (1 = mutlaqo rozi emasman ... 7 = to'liq roziman)
export interface IScaleLabel {
  value: number;
  uz: string;
  ru: string;
}

// TZ: HR sozlaydigan avtomatik taklif va eslatmalar
export interface IInvitation {
  enabled: boolean;
  days_after_hire: number;
  reminder_after_days: number[];
  max_reminders: number;
}

export interface IAdaptationSurvey extends Document {
  title_uz: string;
  title_ru: string;
  description_uz?: string;
  description_ru?: string;

  // TZ: boshlashdan oldin ko'rsatma va "nima uchun / kim ko'radi"
  instruction_uz?: string;
  instruction_ru?: string;
  purpose_uz?: string;
  purpose_ru?: string;
  scale_labels: IScaleLabel[];

  status: SurveyStatus;
  audience: SurveyAudience;

  questions: IAdaptationQuestion[];
  target_days: number[];

  start_date?: Date;
  deadline?: Date;

  allow_edit: boolean;
  allow_anonymous: boolean;

  invitation: IInvitation;

  // TZ: takroriy topshirish (eski natija ustiga yozilmaydi)
  repeat_allowed: boolean;
  repeat_after_days: number;

  created_by: mongoose.Types.ObjectId;
  updated_by?: mongoose.Types.ObjectId;

  version: number;

  createdAt: Date;
  updatedAt: Date;
}

const optionSchema = new Schema<ISurveyOption>(
  {
    value: { type: String, required: true, trim: true },
    label_uz: { type: String, required: true, trim: true },
    label_ru: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const questionSchema = new Schema<IAdaptationQuestion>(
  {
    question_id: { type: String, required: true, trim: true },
    order: { type: Number, default: 0 },
    block: { type: String, default: '' },

    type: {
      type: String,
      enum: ['text', 'rating', 'single', 'multiple'],
      required: true,
    },

    title_uz: { type: String, required: true, trim: true },
    title_ru: { type: String, required: true, trim: true },

    description_uz: { type: String, default: '' },
    description_ru: { type: String, default: '' },

    required: { type: Boolean, default: false },

    min_rating: { type: Number, min: 1, max: 7, default: 1 },
    max_rating: { type: Number, min: 1, max: 7, default: 7 },

    options: { type: [optionSchema], default: [] },
  },
  { _id: false }
);

const scaleLabelSchema = new Schema<IScaleLabel>(
  {
    value: { type: Number, min: 1, max: 7, required: true },
    uz: { type: String, default: '' },
    ru: { type: String, default: '' },
  },
  { _id: false }
);

const invitationSchema = new Schema<IInvitation>(
  {
    enabled: { type: Boolean, default: false },
    days_after_hire: { type: Number, default: 30, min: 0, max: 730 },
    reminder_after_days: { type: [Number], default: [3, 7] },
    max_reminders: { type: Number, default: 2, min: 0, max: 5 },
  },
  { _id: false }
);

const adaptationSurveySchema = new Schema<IAdaptationSurvey>(
  {
    title_uz: {
      type: String,
      required: true,
      trim: true,
    },
    title_ru: {
      type: String,
      required: true,
      trim: true,
    },

    description_uz: { type: String, default: '' },
    description_ru: { type: String, default: '' },

    instruction_uz: { type: String, default: '' },
    instruction_ru: { type: String, default: '' },
    purpose_uz: { type: String, default: '' },
    purpose_ru: { type: String, default: '' },
    scale_labels: { type: [scaleLabelSchema], default: [] },

    status: {
      type: String,
      enum: ['draft', 'active', 'completed', 'archived'],
      default: 'draft',
      index: true,
    },

    audience: {
      type: String,
      enum: ['new_employees', 'all_employees', 'managers'],
      required: true,
      index: true,
    },

    questions: {
      type: [questionSchema],
      default: [],
    },

    target_days: {
      type: [Number],
      default: [7, 30, 60, 90],
    },

    start_date: { type: Date, default: null },
    deadline: { type: Date, default: null },

    allow_edit: { type: Boolean, default: true },
    allow_anonymous: { type: Boolean, default: false },

    invitation: {
      type: invitationSchema,
      default: () => ({}),
    },

    repeat_allowed: { type: Boolean, default: false },
    repeat_after_days: { type: Number, default: 30, min: 1, max: 730 },

    created_by: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    updated_by: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },

    version: {
      type: Number,
      default: 1,
      min: 1,
    },
  },
  { timestamps: true }
);

adaptationSurveySchema.index({ status: 1, start_date: 1, deadline: 1 });
adaptationSurveySchema.index({ audience: 1, status: 1 });

export const AdaptationSurvey = mongoose.model<IAdaptationSurvey>(
  'AdaptationSurvey',
  adaptationSurveySchema
);
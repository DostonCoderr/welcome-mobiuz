import mongoose, { Document, Schema } from 'mongoose';

export type ResponseStatus = 'draft' | 'submitted';

export interface IAdaptationAnswer {
  question_id: string;
  text?: string;
  rating?: number; // javob berilmagan savol umuman yozilmaydi (hech qachon 0 emas)
  selected_options?: string[];
}

// TZ: topshirish paytidagi xodim ma'lumoti (keyin bo'lim/lavozim o'zgarsa ham tarix saqlanadi)
export interface IEmployeeSnapshot {
  full_name?: string;
  department?: string;
  position?: string;
  hire_date?: Date;
  language?: string;
}

export interface IAdaptationResponse extends Document {
  survey: mongoose.Types.ObjectId;
  employee: mongoose.Types.ObjectId;

  survey_version: number;

  // TZ: takroriy topshirish raqami (1, 2, 3 ...). Eski natija ustiga yozilmaydi.
  wave: number;

  status: ResponseStatus;

  answers: IAdaptationAnswer[];

  employee_snapshot?: IEmployeeSnapshot;

  started_at: Date;
  last_saved_at: Date;
  submitted_at?: Date;

  completion_percentage: number;

  total_score?: number;

  createdAt: Date;
  updatedAt: Date;
}

const answerSchema = new Schema<IAdaptationAnswer>(
  {
    question_id: {
      type: String,
      required: true,
    },

    text: {
      type: String,
      default: '',
    },

    rating: {
      type: Number,
      min: 1,
      max: 7,
    },

    selected_options: {
      type: [String],
      default: [],
    },
  },
  { _id: false }
);

const snapshotSchema = new Schema<IEmployeeSnapshot>(
  {
    full_name: String,
    department: String,
    position: String,
    hire_date: Date,
    language: String,
  },
  { _id: false }
);

const adaptationResponseSchema = new Schema<IAdaptationResponse>(
  {
    survey: {
      type: Schema.Types.ObjectId,
      ref: 'AdaptationSurvey',
      required: true,
      index: true,
    },

    employee: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
      index: true,
    },

    survey_version: {
      type: Number,
      required: true,
    },

    wave: {
      type: Number,
      default: 1,
      min: 1,
    },

    status: {
      type: String,
      enum: ['draft', 'submitted'],
      default: 'draft',
      index: true,
    },

    answers: {
      type: [answerSchema],
      default: [],
    },

    employee_snapshot: {
      type: snapshotSchema,
      default: undefined,
    },

    started_at: {
      type: Date,
      default: Date.now,
    },

    last_saved_at: {
      type: Date,
      default: Date.now,
    },

    submitted_at: Date,

    completion_percentage: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },

    total_score: {
      type: Number,
      min: 0,
    },
  },
  { timestamps: true }
);

// Bitta xodim + bitta so'rovnoma + bitta navbat (wave) = bitta javob.
// Takroriy topshirish yangi wave bilan yoziladi, eskisi saqlanib qoladi.
adaptationResponseSchema.index(
  { survey: 1, employee: 1, wave: 1 },
  { unique: true }
);

adaptationResponseSchema.index({ status: 1, submitted_at: -1 });
adaptationResponseSchema.index({ survey: 1, 'employee_snapshot.department': 1 });

export const AdaptationResponse = mongoose.model<IAdaptationResponse>(
  'AdaptationResponse',
  adaptationResponseSchema
);
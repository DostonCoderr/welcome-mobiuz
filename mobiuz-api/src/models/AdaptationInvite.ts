import mongoose, { Schema } from 'mongoose';

// TZ: avtomatik taklif va eslatmalar hisobi. (so'rovnoma, xodim, navbat) uchun bitta qator.
const adaptationInviteSchema = new Schema(
  {
    survey: { type: Schema.Types.ObjectId, ref: 'AdaptationSurvey', required: true },
    employee: { type: Schema.Types.ObjectId, ref: 'Employee', required: true },
    wave: { type: Number, default: 1 },
    invited_at: { type: Date, default: Date.now },
    reminders_sent: { type: Number, default: 0 },
    last_reminder_at: { type: Date, default: null },
  },
  { timestamps: true }
);

adaptationInviteSchema.index({ survey: 1, employee: 1, wave: 1 }, { unique: true });

export const AdaptationInvite = mongoose.model('AdaptationInvite', adaptationInviteSchema);
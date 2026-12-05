import mongoose, { Schema, Model, InferSchemaType } from 'mongoose';

const BannerSchema = new Schema(
  {
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      maxlength: 200,
    },
    imageUrl: {
      type: String,
      required: [true, 'Image URL is required'],
      trim: true,
    },
    link: { type: String, default: '', trim: true },
    order: { type: Number, default: 0 },
    enabled: { type: Boolean, default: true },

    // 👇 NEW: Exchange Offer specific
    offerType: {
      type: String,
      enum: ['banner', 'exchange-offer'],
      default: 'banner',
    },
    offerTitle: { type: String, default: '', trim: true },
    offerDescription: { type: String, default: '', trim: true },
    ctaLabel: { type: String, default: 'এখনই দেখুন', trim: true },
    ctaLink: { type: String, default: '', trim: true },
    startsAt: { type: Date, default: null },
    endsAt: { type: Date, default: null },
    badgeText: { type: String, default: '', trim: true },
    accentColor: { type: String, default: '#2563eb', trim: true },
  },
  { timestamps: true },
);

BannerSchema.index({ enabled: 1, order: 1 });
BannerSchema.index({ offerType: 1, enabled: 1, order: 1 });

export type IBanner = InferSchemaType<typeof BannerSchema> & {
  createdAt: Date;
  updatedAt: Date;
};

const Banner: Model<IBanner> =
  (mongoose.models.Banner as Model<IBanner>) ||
  mongoose.model<IBanner>('Banner', BannerSchema);

export default Banner;
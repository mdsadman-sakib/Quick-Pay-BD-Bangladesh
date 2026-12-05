import Banner, { IBanner } from "../models/Banner";

interface CreateBannerInput {
  title: string;
  imageUrl: string;
  link?: string;
  order?: number;
  enabled?: boolean;
  offerType?: 'banner' | 'exchange-offer';
  offerTitle?: string;
  offerDescription?: string;
  ctaLabel?: string;
  ctaLink?: string;
  startsAt?: string | Date | null;
  endsAt?: string | Date | null;
  badgeText?: string;
  accentColor?: string;
}

interface UpdateBannerInput extends Partial<CreateBannerInput> {}

/* ── PUBLIC (সব enabled + চলমান offer) ── */
export const getPublicBanners = async (): Promise<IBanner[]> => {
  return Banner.find({ enabled: true }).sort({ order: 1, createdAt: -1 }).lean();
};

/* ── PUBLIC — শুধু active offer (time window মেনে) ── */
export const getActiveOffers = async (): Promise<IBanner[]> => {
  const now = new Date();
  return Banner.find({
    enabled: true,
    offerType: 'exchange-offer',
    $and: [
      { $or: [{ startsAt: null }, { startsAt: { $lte: now } }] },
      { $or: [{ endsAt: null }, { endsAt: { $gte: now } }] },
    ],
  })
    .sort({ order: 1, createdAt: -1 })
    .lean();
};

/* ── ADMIN (আগের মতো) ── */
export const getAllBanners = async (): Promise<IBanner[]> => {
  return Banner.find().sort({ order: 1, createdAt: -1 });
};

export const getBannerById = async (id: string): Promise<IBanner | null> => {
  return Banner.findById(id);
};

export const createBanner = async (data: CreateBannerInput): Promise<IBanner> => {
  if (!data.title?.trim() || !data.imageUrl?.trim()) {
    throw new Error('Title and Image URL are required');
  }
  return Banner.create({
    title: data.title.trim(),
    imageUrl: data.imageUrl.trim(),
    link: data.link?.trim() ?? '',
    order: Number(data.order) || 0,
    enabled: data.enabled !== false,
    offerType: data.offerType ?? 'banner',
    offerTitle: data.offerTitle?.trim() ?? '',
    offerDescription: data.offerDescription?.trim() ?? '',
    ctaLabel: data.ctaLabel?.trim() || 'এখনই দেখুন',
    ctaLink: data.ctaLink?.trim() ?? '',
    startsAt: data.startsAt ? new Date(data.startsAt) : null,
    endsAt: data.endsAt ? new Date(data.endsAt) : null,
    badgeText: data.badgeText?.trim() ?? '',
    accentColor: data.accentColor?.trim() || '#2563eb',
  });
};

export const updateBanner = async (
  id: string,
  data: UpdateBannerInput,
): Promise<IBanner | null> => {
  return Banner.findByIdAndUpdate(
    id,
    {
      ...(data.title !== undefined && { title: data.title.trim() }),
      ...(data.imageUrl !== undefined && { imageUrl: data.imageUrl.trim() }),
      ...(data.link !== undefined && { link: data.link.trim() }),
      ...(data.order !== undefined && { order: Number(data.order) }),
      ...(data.enabled !== undefined && { enabled: !!data.enabled }),
      ...(data.offerType !== undefined && { offerType: data.offerType }),
      ...(data.offerTitle !== undefined && { offerTitle: data.offerTitle.trim() }),
      ...(data.offerDescription !== undefined && { offerDescription: data.offerDescription.trim() }),
      ...(data.ctaLabel !== undefined && { ctaLabel: data.ctaLabel.trim() }),
      ...(data.ctaLink !== undefined && { ctaLink: data.ctaLink.trim() }),
      ...(data.startsAt !== undefined && {
        startsAt: data.startsAt ? new Date(data.startsAt) : null,
      }),
      ...(data.endsAt !== undefined && {
        endsAt: data.endsAt ? new Date(data.endsAt) : null,
      }),
      ...(data.badgeText !== undefined && { badgeText: data.badgeText.trim() }),
      ...(data.accentColor !== undefined && { accentColor: data.accentColor.trim() }),
    },
    { new: true, runValidators: true },
  );
};

export const deleteBanner = async (id: string): Promise<IBanner | null> => {
  return Banner.findByIdAndDelete(id);
};

export const reorderBanners = async (
  orders: { id: string; order: number }[],
): Promise<void> => {
  if (!Array.isArray(orders) || orders.length === 0) {
    throw new Error('orders array required');
  }
  await Promise.all(
    orders.map((o) => Banner.findByIdAndUpdate(o.id, { order: Number(o.order) })),
  );
};
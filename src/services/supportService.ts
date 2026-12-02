import SupportTicket from '../models/SupportTicket';
import SupportMessage from '../models/SupportMessage';
import { AppError } from '../utils/AppError';

export const createTicket = async (userId: string, input: {
  subject: string; category: string; priority?: string; message: string; transactionRef?: string;
}) => {
  const t = await SupportTicket.create({
    userId, subject: input.subject, category: input.category,
    priority: (input.priority as any) || 'NORMAL', transactionRef: input.transactionRef,
  });
  await SupportMessage.create({ ticketId: t._id, senderType: 'USER', senderId: userId, body: input.message });
  return t;
};

export const myTickets = (userId: string) =>
  SupportTicket.find({ userId }).sort({ createdAt: -1 });

export const ticketMessages = async (ticketId: string, actor: { id: string; type: 'USER'|'ADMIN' }) => {
  const t = await SupportTicket.findById(ticketId);
  if (!t) throw new AppError('Ticket not found', 404);
  if (actor.type === 'USER' && String(t.userId) !== actor.id) throw new AppError('Forbidden', 403);
  return SupportMessage.find({ ticketId }).sort({ createdAt: 1 });
};

export const postMessage = async (ticketId: string, actor: { id: string; type: 'USER'|'ADMIN' }, body: string) => {
  const t = await SupportTicket.findById(ticketId);
  if (!t) throw new AppError('Ticket not found', 404);
  if (actor.type === 'USER' && String(t.userId) !== actor.id) throw new AppError('Forbidden', 403);
  const msg = await SupportMessage.create({ ticketId, senderType: actor.type, senderId: actor.id, body });
  if (actor.type === 'ADMIN') { t.status = 'IN_PROGRESS'; await t.save(); }
  return msg;
};

export const updateTicketStatus = async (ticketId: string, status: string) => {
  const t = await SupportTicket.findByIdAndUpdate(ticketId, { status }, { new: true });
  if (!t) throw new AppError('Ticket not found', 404);
  return t;
};

export const allTickets = (filter: any = {}) =>
  SupportTicket.find(filter).sort({ createdAt: -1 }).populate('userId', 'fullName phone');
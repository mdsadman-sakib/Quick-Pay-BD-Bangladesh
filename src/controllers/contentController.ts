// 📁 src/controllers/contentController.ts
import { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { ok } from '../utils/response';
import { AppError } from '../utils/AppError';
import Contact from '../models/Contact';

// ═══════════════════════════════════════════════════════
// GET /content/contacts
// ═══════════════════════════════════════════════════════
export const getContacts = asyncHandler(async (req: Request, res: Response) => {
  const contacts = await Contact.find().sort({ createdAt: -1 });
  return ok(res, contacts);
});

// ═══════════════════════════════════════════════════════
// POST /content/contacts
// ═══════════════════════════════════════════════════════
export const createContact = asyncHandler(async (req: Request, res: Response) => {
  const { name, serviceType, number } = req.body;

  if (!name || !number) {
    throw new AppError('Name and number required', 400);
  }

  if (!/^01\d{9}$/.test(String(number))) {
    throw new AppError('Invalid phone number', 400);
  }

  const existing = await Contact.findOne({ name: name.trim() });
  if (existing) {
    throw new AppError(`${name} already exists`, 409);
  }

  const contact = await Contact.create({
    name: name.trim(),
    serviceType: (serviceType || name).trim(),
    number: number.trim(),
    active: true,
  });

  return ok(res, contact, 'Contact created', 201);
});

// ═══════════════════════════════════════════════════════
// PUT /content/contacts/:id
// ═══════════════════════════════════════════════════════
export const updateContact = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { name, serviceType, number, active } = req.body;

  if (number && !/^01\d{9}$/.test(String(number))) {
    throw new AppError('Invalid phone number', 400);
  }

  const updateData: any = {};
  if (name) updateData.name = name.trim();
  if (serviceType) updateData.serviceType = serviceType.trim();
  if (number) updateData.number = number.trim();
  if (active !== undefined) updateData.active = active;

  const contact = await Contact.findByIdAndUpdate(
    id,
    { $set: updateData },
    { new: true, runValidators: true }
  );

  if (!contact) throw new AppError('Contact not found', 404);
  return ok(res, contact, 'Contact updated');
});

// ═══════════════════════════════════════════════════════
// DELETE /content/contacts/:id
// ═══════════════════════════════════════════════════════
export const deleteContact = asyncHandler(async (req: Request, res: Response) => {
  const contact = await Contact.findByIdAndDelete(req.params.id);
  if (!contact) throw new AppError('Contact not found', 404);
  return ok(res, null, 'Contact deleted');
});
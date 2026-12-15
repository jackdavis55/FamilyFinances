import { validGiftDate } from '../calculations/inheritance';
import type { DataState, InheritanceGift } from '../../types';

export function importInheritanceGifts(data: DataState, source: unknown, today: string) {
  if (!Array.isArray(source) || !source.length) throw new Error('Choose a JSON file containing gift records.');

  const existing = data.inheritanceGifts ?? [];
  const giftKey = ({ donorId, recipientId, date, amount }: InheritanceGift) =>
    JSON.stringify([donorId, recipientId, date, amount]);
  const counts = new Map<string, number>();
  for (const gift of existing) {
    const key = giftKey(gift);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const added: InheritanceGift[] = [];
  for (const [index, row] of source.entries()) {
    if (!row || typeof row.parent !== 'string' || typeof row.receiving_child !== 'string' ||
      typeof row.date !== 'string' || !validGiftDate(row.date) || row.date > today ||
      typeof row.amount !== 'number' || !Number.isFinite(row.amount) || row.amount <= 0 ||
      row.amount > 999999999999 || Number(row.amount.toFixed(2)) !== row.amount) {
      throw new Error(`Check the donor, recipient, date and amount on gift row ${index + 1}.`);
    }

    const match = (name: string, role: 'Parent' | 'Child') => {
      const matches = data.people.filter(person =>
        person.role === role && person.name.trim().toLowerCase() === name.trim().toLowerCase());
      if (matches.length !== 1) {
        throw new Error(`Gift row ${index + 1} needs one family member named ${name} with the ${role} category.`);
      }
      return matches[0].id;
    };
    const gift = {
      id: '',
      donorId: match(row.parent, 'Parent'),
      recipientId: match(row.receiving_child, 'Child'),
      date: row.date,
      amount: row.amount,
      exempt: 0,
    };
    const key = giftKey(gift);
    const remaining = counts.get(key) ?? 0;
    if (remaining) counts.set(key, remaining - 1);
    else added.push({ ...gift, id: crypto.randomUUID() });
  }

  return { added, skipped: source.length - added.length };
}

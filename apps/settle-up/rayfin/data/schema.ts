import { AppMarker } from './AppMarker.js';
import { Expense } from './Expense.js';
import { Kitty } from './Kitty.js';
import { Member } from './Member.js';
import { Payment } from './Payment.js';
import { Person } from './Person.js';
import { Share } from './Share.js';

export type AppSchema = {
  Person: Person;
  AppMarker: AppMarker;
  Kitty: Kitty;
  Member: Member;
  Expense: Expense;
  Share: Share;
  Payment: Payment;
};

export const schema = [Person, AppMarker, Kitty, Member, Expense, Share, Payment];

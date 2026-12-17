export const plans = {monthly: {months: 1, amount: 10000}, quarterly: {months: 3, amount: 24000}, half_yearly: {months: 6, amount: 42000}, yearly: {months: 12, amount: 72000}};
export function requireValue(ok, message) { if (!ok) throw Object.assign(new Error(message), {status: 400}); }
export function text(value, name, max = 2000) {
  requireValue(typeof value === 'string' && value.trim().length > 0 && value.length <= max, `Invalid ${name}`);
  return value.trim();
}
export function email(value) {
  value = text(value, 'email', 254);
  requireValue(/^[^\s@<>\r\n]+@[^\s@<>\r\n]+\.[^\s@<>\r\n]+$/.test(value), 'Invalid email');
  return value;
}
export function date(value) {
  requireValue(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value, 'Use a valid YYYY-MM-DD date');
  return value;
}
export function addMonths(value, count) {
  const d = new Date(`${date(value)}T00:00:00Z`), day = d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + count);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth()+1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last)); return d.toISOString().slice(0,10);
}
export function localDate(now = new Date()) { return new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Karachi', year:'numeric', month:'2-digit', day:'2-digit'}).format(now); }
export function member(input, roll) {
  const plan = plans[input.plan]; requireValue(plan, 'Choose monthly, quarterly, half_yearly or yearly');
  const joining = date(input.joiningDate);
  return {Name: text(input.name, 'name', 100), Phone: text(input.phone, 'phone', 30), Email: email(input.email), Goal: String(input.goal || '').slice(0,2000), SartDate: joining, NextPaymentDate: addMonths(joining,plan.months), PaymentStatus:'Pending', 'Preferred Time': text(input.preferredTime, 'preferredTime', 100), Fee: plan.amount, RollNumber: roll, Plan: input.plan, Notes: String(input.notes || '').slice(0,2000)};
}
export function transaction(input) {
  requireValue(['Income','Expense'].includes(input.type), 'Invalid transaction type');
  const amount = Number(input.Amount); requireValue(Number.isFinite(amount) && amount > 0 && amount <= 1000000000, 'Amount must be positive');
  const stamp = input.Date || new Date().toISOString(); requireValue(Number.isFinite(Date.parse(stamp)), 'Invalid transaction date');
  return {DATE:new Date(stamp).toISOString(), AMOUT:amount, TYPE:text(input.Category,'category',100), DESCRIPTION:String(input.Description || '').slice(0,2000)};
}
export function financials(income, expenses) {
  const sum = rows => rows.reduce((total,row) => {const n=Number(String(row.AMOUT ?? row.Amount ?? row.amount ?? 0).replace(/,/g,'')); return total+(Number.isFinite(n)?n:0);},0);
  const revenue=sum(income), cost=sum(expenses);
  return {income:revenue, expenses:cost, profit:revenue-cost, margin:revenue ? Math.round((revenue-cost)/revenue*10000)/100 : 0};
}

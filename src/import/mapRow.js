'use strict';

const REQUIRED = ['policy_number', 'firstname', 'category_name', 'company_name'];

// Empty cells are easier to handle consistently when represented as undefined.
function text(value) {
  if (value === null || value === undefined) return undefined;
  const s = String(value).trim();
  return s === '' ? undefined : s;
}

function date(value) {
  if (value === null || value === undefined || value === '') return undefined;
  const d = value instanceof Date ? value : new Date(String(value).trim());
  if (Number.isNaN(d.getTime())) throw new Error(`invalid date "${value}"`);
  // Store date-only fields at UTC midnight, independent of the server's timezone.
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

// The source sheet is flat, while the database stores these as separate entities.
function mapRow(row) {
  const missing = REQUIRED.filter((key) => !text(row[key]));
  if (missing.length) throw new Error(`missing ${missing.join(', ')}`);

  const email = text(row.email)?.toLowerCase();
  return {
    agentName: text(row.agent),
    accountName: text(row.account_name),
    categoryName: text(row.category_name),
    companyName: text(row.company_name),
    user: {
      firstName: text(row.firstname),
      dob: date(row.dob),
      address: text(row.address),
      phoneNumber: text(row.phone),
      state: text(row.state),
      zipCode: text(row.zip)?.replace(/-_+$/, ''),
      email,
      gender: text(row.gender),
      userType: text(row.userType),
    },
    policy: {
      policyNumber: text(row.policy_number),
      policyStartDate: date(row.policy_start_date),
      policyEndDate: date(row.policy_end_date),
    },
  };
}

module.exports = { mapRow, REQUIRED };

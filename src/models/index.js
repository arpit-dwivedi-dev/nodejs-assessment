'use strict';

const { Schema, model } = require('mongoose');

const { ObjectId } = Schema.Types;
const options = { timestamps: true, versionKey: false };

const Agent = model('Agent', new Schema({ agentName: { type: String, required: true, unique: true } }, options));

const userSchema = new Schema(
  {
    firstName: { type: String, required: true },
    dob: Date,
    address: String,
    phoneNumber: String,
    state: String,
    zipCode: String,
    email: String,
    gender: String,
    userType: String,
  },
  options
);
userSchema.index({ firstName: 1, email: 1 }, { unique: true });
const User = model('User', userSchema);

const accountSchema = new Schema(
  {
    accountName: { type: String, required: true },
    userId: { type: ObjectId, ref: 'User', required: true },
  },
  options
);
accountSchema.index({ accountName: 1, userId: 1 }, { unique: true });
const Account = model('Account', accountSchema);

const LOB = model('LOB', new Schema({ categoryName: { type: String, required: true, unique: true } }, options), 'lobs');

const Carrier = model('Carrier', new Schema({ companyName: { type: String, required: true, unique: true } }, options));

const Policy = model(
  'Policy',
  new Schema(
    {
      policyNumber: { type: String, required: true, unique: true },
      policyStartDate: Date,
      policyEndDate: Date,
      policyCategoryId: { type: ObjectId, ref: 'LOB', required: true },
      companyId: { type: ObjectId, ref: 'Carrier', required: true },
      userId: { type: ObjectId, ref: 'User', required: true, index: true },
      agentId: { type: ObjectId, ref: 'Agent' },
    },
    options
  )
);

const ScheduledMessage = model(
  'ScheduledMessage',
  new Schema(
    {
      message: { type: String, required: true },
      runAt: { type: Date, required: true },
      status: { type: String, enum: ['pending', 'done'], default: 'pending' },
    },
    options
  ).index({ status: 1, runAt: 1 })
);

const Message = model(
  'Message',
  new Schema(
    {
      message: { type: String, required: true },
      scheduledFor: { type: Date, required: true },
    },
    options
  )
);

module.exports = { Agent, User, Account, LOB, Carrier, Policy, ScheduledMessage, Message };

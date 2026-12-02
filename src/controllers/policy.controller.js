'use strict';

const { User, Policy } = require('../models');

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function paging(query) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 20));
  return { page, limit, skip: (page - 1) * limit };
}

const lookup = (from, localField, as) => ({ $lookup: { from, localField, foreignField: '_id', as } });

const POLICY_FIELDS = {
  _id: 0,
  policyNumber: 1,
  policyStartDate: 1,
  policyEndDate: 1,
  policyCategoryId: 1,
  companyId: 1,
  userId: 1,
};

async function searchByUsername(req, res) {
  const username = String(req.query.username ?? '').trim();
  if (!username) return res.status(400).json({ error: '"username" query parameter is required' });
  const { page, limit, skip } = paging(req.query);

  // There is no username column in the sheet; firstname contains the full name.
  const users = await User.find({ firstName: new RegExp(escapeRegex(username), 'i') }, { _id: 1 }).lean();
  const filter = { userId: { $in: users.map((u) => u._id) } };

  const [total, policies] = await Promise.all([
    Policy.countDocuments(filter),
    Policy.find(filter, POLICY_FIELDS).sort({ policyStartDate: -1 }).skip(skip).limit(limit).lean(),
  ]);

  res.json({ page, limit, total, policies });
}

const first = (array, field) => ({ $arrayElemAt: [`${array}.${field}`, 0] });

async function aggregateByUser(req, res) {
  const { page, limit, skip } = paging(req.query);

  const [result] = await Policy.aggregate([
    lookup('lobs', 'policyCategoryId', 'lob'),
    lookup('carriers', 'companyId', 'carrier'),
    lookup('agents', 'agentId', 'agent'),
    { $sort: { policyStartDate: 1 } },
    {
      $group: {
        _id: '$userId',
        policies: {
          $push: {
            policyNumber: '$policyNumber',
            policyStartDate: '$policyStartDate',
            policyEndDate: '$policyEndDate',
            policyCategoryId: '$policyCategoryId',
            categoryName: first('$lob', 'categoryName'),
            companyId: '$companyId',
            companyName: first('$carrier', 'companyName'),
            agentName: first('$agent', 'agentName'),
            userId: '$userId',
          },
        },
      },
    },
    { $sort: { _id: 1 } },
    {
      $facet: {
        total: [{ $count: 'users' }],
        users: [
          { $skip: skip },
          { $limit: limit },
          lookup('users', '_id', 'userDoc'),
          { $lookup: { from: 'accounts', localField: '_id', foreignField: 'userId', as: 'accountDoc' } },
          {
            $project: {
              _id: 0,
              user: {
                firstName: first('$userDoc', 'firstName'),
                dob: first('$userDoc', 'dob'),
                address: first('$userDoc', 'address'),
                phoneNumber: first('$userDoc', 'phoneNumber'),
                state: first('$userDoc', 'state'),
                zipCode: first('$userDoc', 'zipCode'),
                email: first('$userDoc', 'email'),
                gender: first('$userDoc', 'gender'),
                userType: first('$userDoc', 'userType'),
              },
              accountName: first('$accountDoc', 'accountName'),
              policies: '$policies',
            },
          },
        ],
      },
    },
  ]).allowDiskUse(true);

  res.json({ page, limit, totalUsers: result.total[0]?.users ?? 0, users: result.users });
}

module.exports = { searchByUsername, aggregateByUser };

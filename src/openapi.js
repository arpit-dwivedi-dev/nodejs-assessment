'use strict';

const page = { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } };
const limit = { name: 'limit', in: 'query', schema: { type: 'integer', default: 20, maximum: 100 } };
const ok = (description) => ({ description });

module.exports = {
  openapi: '3.0.3',
  info: { title: 'Insurance Policy API', version: '1.0.0' },
  servers: [{ url: '/api' }],
  paths: {
    '/upload': {
      post: {
        tags: ['Task 1'],
        summary: 'Import a CSV or XLSX file (runs in a worker thread)',
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: { type: 'object', required: ['file'], properties: { file: { type: 'string', format: 'binary' } } },
            },
          },
        },
        responses: { 200: ok('Import summary'), 400: ok('No file'), 415: ok('Not .csv/.xlsx'), 422: ok('Import failed') },
      },
    },
    '/policies/search': {
      get: {
        tags: ['Task 1'],
        summary: 'Find policies by username',
        parameters: [{ name: 'username', in: 'query', required: true, schema: { type: 'string', example: 'Lura' } }, page, limit],
        responses: { 200: ok('Matching policies'), 400: ok('username missing') },
      },
    },
    '/policies/aggregate': {
      get: {
        tags: ['Task 1'],
        summary: 'Policies aggregated per user',
        parameters: [page, limit],
        responses: { 200: ok('Users with their policies') },
      },
    },
    '/scheduled-messages': {
      post: {
        tags: ['Task 2'],
        summary: 'Insert a message into the DB at the given day and time',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['message', 'day', 'time'],
                properties: {
                  message: { type: 'string', example: 'Policy renewal reminder' },
                  day: { type: 'string', description: 'YYYY-MM-DD, weekday name, today or tomorrow', example: 'tomorrow' },
                  time: { type: 'string', description: 'HH:mm (24-hour)', example: '10:00' },
                  timezone: { type: 'string', description: 'Optional, defaults to the server time zone', example: 'Asia/Kolkata' },
                },
              },
            },
          },
        },
        responses: { 201: ok('Scheduled'), 400: ok('Invalid input') },
      },
      get: { tags: ['Task 2'], summary: 'List scheduled messages', responses: { 200: ok('Scheduled messages') } },
    },
    '/messages': {
      get: { tags: ['Task 2'], summary: 'Messages inserted at their scheduled time', responses: { 200: ok('Messages') } },
    },
    '/cpu': {
      get: { tags: ['Task 2'], summary: 'Current CPU usage of the server process', responses: { 200: ok('CPU usage') } },
    },
    '/cpu/load': {
      post: {
        tags: ['Task 2'],
        summary: 'Push CPU above the threshold to see the restart (needs ENABLE_LOAD_TEST=true)',
        requestBody: {
          content: { 'application/json': { schema: { type: 'object', properties: { seconds: { type: 'integer', example: 10 } } } } },
        },
        responses: { 202: ok('Load started'), 404: ok('Disabled') },
      },
    },
  },
};

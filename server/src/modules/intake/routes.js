'use strict';
const express = require('express');
const { asyncHandler, unauthorized } = require('../../shared/errors');
const { parseOrThrow } = require('../../shared/validate');
const { requireCoordinator, requireVolunteerToken } = require('../../shared/auth');
const { SubmitReport, PreviewRequest, ManualDepth, ListQuery, IdParam } = require('./validation');

/** Accepts either a volunteer link token or a coordinator session (used by the live preview). */
function requireVolunteerOrCoordinator(services) {
  const volunteerAuth = requireVolunteerToken(services);
  return (req, res, next) => {
    if (req.get('x-report-token')) return volunteerAuth(req, res, next);
    if (req.get('authorization')) return requireCoordinator(req, res, next);
    return next(unauthorized());
  };
}

function createIntakeRouter({ services }, intake) {
  const r = express.Router();
  const volunteerOnly = requireVolunteerToken(services);

  // ---- volunteer (personal link) --------------------------------------------------------
  r.post('/parse/preview', requireVolunteerOrCoordinator(services), (req, res) => {
    const { text } = parseOrThrow(PreviewRequest, req.body);
    res.json({ parsed: intake.preview(text) });
  });

  r.post(
    '/reports',
    volunteerOnly,
    asyncHandler(async (req, res) => {
      const body = parseOrThrow(SubmitReport, req.body);
      const { report, parsed } = intake.submit(req.volunteer, body);
      res.status(201).json({ report, parsed });
    }),
  );

  r.get('/reports/mine', volunteerOnly, (req, res) => {
    res.json({ reports: intake.listForVolunteer(req.volunteer.id) });
  });

  // ---- coordinator ----------------------------------------------------------------------
  r.get('/reports', requireCoordinator, (req, res) => {
    res.json(intake.list(parseOrThrow(ListQuery, req.query)));
  });

  r.get('/review/parsing', requireCoordinator, (req, res) => {
    const { page, pageSize } = parseOrThrow(ListQuery, req.query);
    res.json(intake.reviewQueue({ page, pageSize }));
  });

  r.get('/reports/:id', requireCoordinator, (req, res) => {
    res.json({ report: intake.get(parseOrThrow(IdParam, req.params.id)) });
  });

  r.patch('/reports/:id/depth', requireCoordinator, (req, res) => {
    const id = parseOrThrow(IdParam, req.params.id);
    const body = parseOrThrow(ManualDepth, req.body);
    res.json({ report: intake.correctDepth(id, body, req.user.id) });
  });

  r.delete('/reports/:id', requireCoordinator, (req, res) => {
    intake.remove(parseOrThrow(IdParam, req.params.id));
    res.status(204).end();
  });

  return r;
}

module.exports = { createIntakeRouter };

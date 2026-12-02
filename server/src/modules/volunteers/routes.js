'use strict';
const express = require('express');
const { asyncHandler, unauthorized, notFound } = require('../../shared/errors');
const { parseOrThrow } = require('../../shared/validate');
const { requireCoordinator, requireVolunteerToken, signCoordinatorToken } = require('../../shared/auth');
const { CreateVolunteer, UpdateVolunteer, Login, IdParam } = require('./validation');

/** What a coordinator sees about a volunteer (includes the personal link). */
const toAdminView = (v) => ({ ...v, reportLink: `/r/${v.reportToken}` });

function createVolunteerRouter({ services }, volunteers) {
  const r = express.Router();

  // ---- auth ---------------------------------------------------------------------------
  r.post(
    '/auth/login',
    asyncHandler(async (req, res) => {
      const { email, password } = parseOrThrow(Login, req.body);
      const coordinator = volunteers.authenticate(email, password);
      if (!coordinator) throw unauthorized('Wrong email or password');
      res.json({ token: signCoordinatorToken(coordinator), coordinator });
    }),
  );

  r.get('/auth/me', requireCoordinator, (req, res) => {
    const coordinator = volunteers.getCoordinator(req.user.id);
    if (!coordinator) throw unauthorized('Account no longer exists');
    res.json({ coordinator });
  });

  // ---- volunteer self (personal link) ----------------------------------------------------
  r.get('/volunteers/me', requireVolunteerToken(services), (req, res) => {
    const { id, name, homeAreaId } = req.volunteer;
    res.json({ volunteer: { id, name, homeAreaId } });
  });

  // ---- coordinator: volunteer management ---------------------------------------------------
  r.get('/volunteers', requireCoordinator, (req, res) => {
    const includeInactive = req.query.includeInactive !== 'false';
    res.json({ volunteers: volunteers.list({ includeInactive }).map(toAdminView) });
  });

  r.post('/volunteers', requireCoordinator, (req, res) => {
    const body = parseOrThrow(CreateVolunteer, req.body);
    res.status(201).json({ volunteer: toAdminView(volunteers.create(body)) });
  });

  r.get('/volunteers/:id', requireCoordinator, (req, res) => {
    const v = volunteers.get(parseOrThrow(IdParam, req.params.id));
    if (!v) throw notFound('Volunteer not found');
    res.json({ volunteer: toAdminView(v) });
  });

  r.patch('/volunteers/:id', requireCoordinator, (req, res) => {
    const id = parseOrThrow(IdParam, req.params.id);
    const patch = parseOrThrow(UpdateVolunteer, req.body);
    res.json({ volunteer: toAdminView(volunteers.update(id, patch)) });
  });

  r.post('/volunteers/:id/link', requireCoordinator, (req, res) => {
    const id = parseOrThrow(IdParam, req.params.id);
    res.json({ volunteer: toAdminView(volunteers.regenerateToken(id)) });
  });

  return r;
}

module.exports = { createVolunteerRouter };

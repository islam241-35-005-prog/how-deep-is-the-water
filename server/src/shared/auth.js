'use strict';
const jwt = require('jsonwebtoken');
const { unauthorized } = require('./errors');

const jwtSecret = () => process.env.JWT_SECRET || 'dev-only-secret-change-me';
const jwtExpiresIn = () => process.env.JWT_EXPIRES_IN || '12h';

function signCoordinatorToken(coordinator) {
  return jwt.sign({ sub: coordinator.id, role: 'coordinator', name: coordinator.name }, jwtSecret(), {
    expiresIn: jwtExpiresIn(),
  });
}

/** Middleware: requires `Authorization: Bearer <jwt>` of a coordinator. Sets req.user. */
function requireCoordinator(req, _res, next) {
  const header = req.get('authorization') || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return next(unauthorized());
  try {
    const payload = jwt.verify(token, jwtSecret());
    if (payload.role !== 'coordinator') return next(unauthorized('Coordinator access required'));
    req.user = { id: payload.sub, name: payload.name, role: 'coordinator' };
    return next();
  } catch {
    return next(unauthorized('Invalid or expired session'));
  }
}

/**
 * Middleware factory: requires header `X-Report-Token` of an ACTIVE volunteer. Sets req.volunteer.
 * Takes the service registry because volunteer lookup belongs to the volunteers module.
 */
function requireVolunteerToken(services) {
  return (req, _res, next) => {
    const token = req.get('x-report-token');
    if (!token) return next(unauthorized('Report link token missing'));
    const volunteer = services.require('volunteers').getByToken(token);
    if (!volunteer) return next(unauthorized('This report link is not valid'));
    if (!volunteer.active) return next(unauthorized('This report link has been deactivated'));
    req.volunteer = volunteer;
    return next();
  };
}

module.exports = { signCoordinatorToken, requireCoordinator, requireVolunteerToken };

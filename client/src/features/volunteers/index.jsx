/** Volunteers feature - Member 1. Registered automatically by src/featureRegistry.js. */
import LoginPage from './pages/LoginPage.jsx';
import VolunteersPage from './pages/VolunteersPage.jsx';

export default {
  routes: [
    { path: '/login', element: <LoginPage />, auth: 'public' },
    { path: '/volunteers', element: <VolunteersPage />, auth: 'coordinator' },
  ],
  nav: [{ label: 'Volunteers', path: '/volunteers', order: 60 }],
};

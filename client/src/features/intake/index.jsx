/** Intake feature - Member 1. Registered automatically by src/featureRegistry.js. */
import SubmitReportPage from './pages/SubmitReportPage.jsx';
import MyReportsPage from './pages/MyReportsPage.jsx';
import ReportsPage from './pages/ReportsPage.jsx';
import ParseReviewPage from './pages/ParseReviewPage.jsx';

export default {
  routes: [
    { path: '/r/:token', element: <SubmitReportPage />, auth: 'public', layout: 'bare' },
    { path: '/r/:token/mine', element: <MyReportsPage />, auth: 'public', layout: 'bare' },
    { path: '/reports', element: <ReportsPage />, auth: 'coordinator' },
    { path: '/review/parsing', element: <ParseReviewPage />, auth: 'coordinator' },
  ],
  nav: [
    { label: 'Reports', path: '/reports', order: 20 },
    { label: 'Reports to read', path: '/review/parsing', order: 30 },
  ],
};

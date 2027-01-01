import React from 'react';
import ReactDOM from 'react-dom/client';
import { Navigate, RouterProvider, createBrowserRouter } from 'react-router-dom';
import 'bootstrap/dist/css/bootstrap.min.css';
import App from './App';
import './index.css';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { registerServiceWorker } from './utils/notifications';
import ProtectedRoute from './components/ProtectedRoute';
import Login from './pages/Login';
import AdminDashboard from './pages/AdminDashboard';
import DriverDashboard from './pages/DriverDashboard';
import { StudentPanel, DriverPanel, AdminReports, AdminFeedback } from './pages/Extras';
import ManageBuses from './pages/ManageBuses';
import ManageDrivers from './pages/ManageDrivers';
import ManageRoutes from './pages/ManageRoutes';
import ManageStops from './pages/ManageStops';
import AssignStudents from './pages/AssignStudents';
import ManageStudents from './pages/ManageStudents';
import DriverSimulator from './pages/DriverSimulator';
import Profile from './pages/Profile';
import { Occupancy, AdminContacts, StudentContacts } from './pages/More';
import InstallButton from './components/InstallButton';
import { UpdateBanner, AdminUpdates } from './components/Update';
import NotFound from './pages/NotFound';
import PublicTracking from './pages/PublicTracking';
import TrackSelector from './pages/TrackSelector';

const router = createBrowserRouter(
  [
    {
      path: '/',
      element: (
        <ThemeProvider>
          <AuthProvider>
            <App />
          </AuthProvider>
        </ThemeProvider>
      ),
      children: [
        { index: true, element: <Navigate to="/login" replace /> },
        { path: 'login', element: <Login /> },
        {
          path: 'admin',
          element: (
            <ProtectedRoute roles={['admin']}>
              <AdminDashboard />
            </ProtectedRoute>
          )
        },
        {
          path: 'admin/buses',
          element: (
            <ProtectedRoute roles={['admin']}>
              <ManageBuses />
            </ProtectedRoute>
          )
        },
        {
          path: 'admin/drivers',
          element: (
            <ProtectedRoute roles={['admin']}>
              <ManageDrivers />
            </ProtectedRoute>
          )
        },
        {
          path: 'admin/routes',
          element: (
            <ProtectedRoute roles={['admin']}>
              <ManageRoutes />
            </ProtectedRoute>
          )
        },
        {
          path: 'admin/stops',
          element: (
            <ProtectedRoute roles={['admin']}>
              <ManageStops />
            </ProtectedRoute>
          )
        },
        {
          path: 'admin/assignments',
          element: (
            <ProtectedRoute roles={['admin']}>
              <AssignStudents />
            </ProtectedRoute>
          )
        },
        {
          path: 'admin/students',
          element: (
            <ProtectedRoute roles={['admin']}>
              <ManageStudents />
            </ProtectedRoute>
          )
        },
        {
          path: 'admin/feedback',
          element: (
            <ProtectedRoute roles={['admin']}>
              <AdminFeedback />
            </ProtectedRoute>
          )
        },
        {
          path: 'admin/reports',
          element: (
            <ProtectedRoute roles={['admin']}>
              <AdminReports />
            </ProtectedRoute>
          )
        },
        {
          path: 'admin/occupancy',
          element: (
            <ProtectedRoute roles={['admin']}>
              <Occupancy />
            </ProtectedRoute>
          )
        },
        {
          path: 'admin/contacts',
          element: (
            <ProtectedRoute roles={['admin']}>
              <AdminContacts />
            </ProtectedRoute>
          )
        },
        { path: 'admin/updates', element: <ProtectedRoute roles={['admin']}><AdminUpdates /></ProtectedRoute> },
        {
          path: 'driver',
          element: (
            <ProtectedRoute roles={['driver']}>
              <><DriverDashboard /><DriverPanel /></>
            </ProtectedRoute>
          )
        },
        {
          path: 'driver-sim',
          element: (
            <ProtectedRoute roles={['driver', 'admin']}>
              <DriverSimulator />
            </ProtectedRoute>
          )
        },
        {
          path: 'student',
          element: (
            <ProtectedRoute roles={['student']}>
              <><StudentPanel /><StudentContacts /></>
            </ProtectedRoute>
          )
        },
        {
          path: 'profile',
          element: (
            <ProtectedRoute roles={['admin', 'driver', 'student']}>
              <Profile />
            </ProtectedRoute>
          )
        },
        { path: 'track', element: <TrackSelector /> },
        { path: 'track/:busName', element: <PublicTracking /> },
        { path: '*', element: <NotFound /> }
      ]
    }
  ],
  {
    future: {
      v7_startTransition: true,
      v7_relativeSplatPath: true
    }
  }
);

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <UpdateBanner />
    <InstallButton />
    <RouterProvider
      router={router}
      future={{
        v7_startTransition: true,
        v7_relativeSplatPath: true
      }}
    />
  </React.StrictMode>
);

if ('serviceWorker' in navigator) {
  if (import.meta.env.PROD) {
    registerServiceWorker();
  } else {
    // In development a cached service worker keeps serving old code, so remove it.
    navigator.serviceWorker.getRegistrations().then((list) => list.forEach((r) => r.unregister()));
    window.caches?.keys().then((keys) => keys.forEach((k) => caches.delete(k)));
  }
}

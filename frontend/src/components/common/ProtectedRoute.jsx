import { Navigate } from 'react-router-dom';

export default function ProtectedRoute({ children, allowedRoles = [] }) {
  let token = localStorage.getItem('token');
  let user = {};

  try {
    user = JSON.parse(localStorage.getItem('user') || '{}');
  } catch {
    localStorage.removeItem('user');
    localStorage.removeItem('token');
    token = null;
  }

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    const destination = user.role === 'OWNER'
      ? '/owner'
      : user.role === 'KASIR'
        ? '/kasir'
        : '/login';
    return <Navigate to={destination} replace />;
  }

  return children;
}
import React, { useState, useEffect, useContext } from 'react';
import '../styles/profile.css';
import UserContext from '../userContext.js';
import { useNavigate } from 'react-router-dom';

const API_BASE_URL = process.env.REACT_APP_API_BASE_URL;

function Profile() {
  const { user, setUser } = useContext(UserContext);
  const navigate = useNavigate();

  // Form state
  const [formData, setFormData] = useState({ email: '', password: '', confirmPassword: '' });
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  // Redirect if not authed
  useEffect(() => {
    if (!user?.isAuthenticated) navigate('/login');
  }, [user, navigate]);

  // Form handlers
  const handleChange = (e) => setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const handleUpdate = async () => {
    const { email, password, confirmPassword } = formData;

    if (password && password !== confirmPassword) {
      setErrorMessage('Passwords do not match.');
      setSuccessMessage('');
      return;
    }

    try {
      let anySuccess = false;

      if (email) {
        const resp = await fetch(`${API_BASE_URL}/api/profile/update-email`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${localStorage.getItem('token')}`,
          },
          body: JSON.stringify({ email }),
        });
        if (!resp.ok) {
          const err = await resp.json().catch(() => ({}));
          throw new Error(err.error || 'Failed to update email.');
        }
        const data = await resp.json();
        setUser((prev) => ({ ...prev, email: data.email }));
        anySuccess = true;
      }

      if (password) {
        const resp = await fetch(`${API_BASE_URL}/api/profile/update-password`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${localStorage.getItem('token')}`,
          },
          // Adjust keys to what your server expects
          body: JSON.stringify({ newPassword: password }),
        });
        if (!resp.ok) {
          const err = await resp.json().catch(() => ({}));
          throw new Error(err.error || 'Failed to update password.');
        }
        anySuccess = true;
      }

      if (anySuccess) {
        setSuccessMessage('Profile updated successfully!');
        setErrorMessage('');
        setFormData({ email: '', password: '', confirmPassword: '' });
      }
    } catch (e) {
      setErrorMessage(e.message || 'An unexpected error occurred.');
      setSuccessMessage('');
    }
  };

  return (
  <div className="profile-container">
    <h1>Welcome, {user.firstName}!</h1>
    <p className="profile-greeting">
      Update your email or password below.
    </p>

    {/* Profile Update Form */}
    <div className="profile-form-card">
    <div className="profile-form">
        <label>
        Update Email:
        <input
            type="email"
            name="email"
            value={formData.email}
            onChange={handleChange}
            placeholder="Enter your new email"
        />
        </label>
        <label>
        Update Password:
        <input
            type="password"
            name="password"
            value={formData.password}
            onChange={handleChange}
            placeholder="Enter your new password"
        />
        </label>
        <label>
        Confirm Password:
        <input
            type="password"
            name="confirmPassword"
            value={formData.confirmPassword}
            onChange={handleChange}
            placeholder="Confirm your new password"
        />
        </label>

        <button className="profile-update-btn" onClick={handleUpdate}>
        Update Profile
        </button>

        {successMessage && <p className="success-message">{successMessage}</p>}
        {errorMessage && <p className="error-message">{errorMessage}</p>}
    </div>
    </div>
    </div>
    );
    }

export default Profile;
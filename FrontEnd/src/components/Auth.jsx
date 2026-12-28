import { useState } from 'react';
import { api } from '../api';
import Icon from './Icon';

export default function Auth({ mode, onModeChange, onLoginSuccess }) {
  const isLogin = mode === 'login';
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const switchMode = () => {
    onModeChange(isLogin ? 'register' : 'login');
    setError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setIsSubmitting(true);
    try {
      // Both answer with { token, user }: a new account is signed in right away.
      const data = isLogin
        ? await api('/api/auth/login', { method: 'POST', body: { email, password } })
        : await api('/api/auth/register', { method: 'POST', body: { name, email, password } });
      onLoginSuccess(data.token, data.user, !isLogin);
    } catch (failure) {
      setError(failure.message);
      setIsSubmitting(false);
    }
  };

  return (
    <div className="auth-content">
      <h2>{isLogin ? 'Welcome back.' : 'Create an account'}</h2>
      <p className="auth-subtitle">{isLogin ? 'Sign in to order and follow your orders.' : 'Join Crave Club to place and follow your orders.'}</p>
      <form onSubmit={handleSubmit} className="auth-form">
        {!isLogin && (
          <label>
            Your name
            <input
              type="text"
              autoComplete="name"
              placeholder="Your full name"
              maxLength={80}
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
            />
          </label>
        )}
        <label>
          Email address
          <input
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </label>
        <div className="password-field">
          <label htmlFor="auth-password">Password</label>
          <input
            id="auth-password"
            type={showPassword ? 'text' : 'password'}
            autoComplete={isLogin ? 'current-password' : 'new-password'}
            placeholder={isLogin ? 'Your password' : 'At least 6 characters'}
            minLength={isLogin ? undefined : 6}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
          <button type="button" onClick={() => setShowPassword((shown) => !shown)} aria-pressed={showPassword} aria-label="Show password">
            <Icon name="eye" size={20} />
          </button>
        </div>
        {error && <p className="auth-message is-error" role="alert">{error}</p>}
        <button className="primary-button auth-submit" type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'One moment...' : isLogin ? 'Sign in to Crave Club' : 'Create my account'}
        </button>
      </form>
      <p className="auth-switch">
        {isLogin ? 'New to Crave Club? ' : 'Already have an account? '}
        <button type="button" onClick={switchMode}>{isLogin ? 'Create an account' : 'Sign in'}</button>
      </p>
    </div>
  );
}

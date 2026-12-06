
import React, { useState, useEffect, useRef } from 'react';
import UserDashboard from './Userdashboard';
import './landingpage.css';

// API URL: Localhost for development, Render for production
const API_BASE_URL =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV
    ? 'http://localhost:8000'
    : 'https://heyjob.onrender.com');

export default function LandingPage() {
  const [currentUser, setCurrentUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [showSplash, setShowSplash] = useState(false);
  const [splashText, setSplashText] = useState('Signing you in...');
  const [activeTab, setActiveTab] = useState('home');
  const [modalMode, setModalMode] = useState('none');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navRef = useRef(null);

  // Auth Toggles & Forms
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [signupName, setSignupName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupConfirmPassword, setSignupConfirmPassword] = useState('');
  const [forgotEmail, setForgotEmail] = useState('');

  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // Dashboard Splash
  const launchDashboardWithSplash = (user) => {
    const firstName = (
      user?.full_name ||
      user?.name ||
      'Member'
    ).split(' ')[0];

    setModalMode('none');
    setMobileMenuOpen(false);
    setSplashText(
      `Welcome back, ${firstName}! Preparing your workspace...`
    );
    setShowSplash(true);

    setTimeout(() => {
      setCurrentUser(user);
      setShowSplash(false);
    }, 1600);
  };

  // Close mobile navigation when clicking outside or pressing Escape
  useEffect(() => {
    if (!mobileMenuOpen) return;

    const handleClickOutside = (e) => {
      if (navRef.current && !navRef.current.contains(e.target)) {
        setMobileMenuOpen(false);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen]);

  // Check existing login session and social authentication
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const authStatus = params.get('auth');
    const rawUser = params.get('user');

    if (authStatus === 'success' && rawUser) {
      try {
        const parsedUser = JSON.parse(decodeURIComponent(rawUser));

        window.history.replaceState(
          {},
          document.title,
          window.location.pathname
        );

        setCheckingSession(false);
        launchDashboardWithSplash(parsedUser);
        return;
      } catch {
        // Invalid social login data; continue checking server session.
      }
    } else if (authStatus === 'failed') {
      setError('Social sign-in failed. Please try again.');
      setModalMode('login');

      window.history.replaceState(
        {},
        document.title,
        window.location.pathname
      );
    }

    fetch(`${API_BASE_URL}/api/auth/me`, {
      credentials: 'include',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.user) {
          setCurrentUser(data.user);
        }
      })
      .catch(() => {
        // Session check failed; user can still log in manually.
      })
      .finally(() => {
        setCheckingSession(false);
      });
  }, []);

  // Open authentication modal
  const openModal = (mode) => {
    setMobileMenuOpen(false);
    setModalMode(mode);
    setError('');
    setSuccessMsg('');
  };

  // Close authentication modal
  const closeModal = () => {
    setModalMode('none');
    setError('');
    setSuccessMsg('');
  };

  // Navigation
  const handleTabSelect = (tab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  // Logout
  const handleLogout = async () => {
    try {
      await fetch(`${API_BASE_URL}/api/logout`, {
        method: 'POST',
        credentials: 'include',
      });
    } catch {
      // Clear client session even if server is unavailable.
    }

    setCurrentUser(null);
    setShowSplash(false);
    setActiveTab('home');
  };

  // Google and Facebook Authentication
  const handleSocialLogin = (provider) => {
    window.location.href = `${API_BASE_URL}/api/auth/${provider}`;
  };

  // Login
  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setIsLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/api/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          email: loginEmail,
          password: loginPassword,
        }),
      });

      const data = await response.json();

      if (response.ok && data.user) {
        launchDashboardWithSplash(data.user);
      } else {
        setError(data.message || 'Login failed');
      }
    } catch (err) {
      setError(
        'Cannot connect to server. Please check your internet connection and try again.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  // Registration
  const handleSignUp = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (signupPassword !== signupConfirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/api/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          full_name: signupName,
          email: signupEmail,
          password: signupPassword,
          role: 'applicant',
        }),
      });

      const data = await response.json();

      if (response.ok) {
        setLoginEmail(signupEmail);
        setSuccessMsg(
          'Account created! Redirecting to login...'
        );

        setTimeout(() => {
          openModal('login');
        }, 1200);
      } else {
        setError(data.message || 'Registration failed');
      }
    } catch (err) {
      setError(
        'Cannot connect to server. Please check your internet connection and try again.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  // Forgot Password
  const handleForgotPassword = (e) => {
    e.preventDefault();
    setError('');

    if (!forgotEmail.trim()) {
      setError('Please enter your email address.');
      return;
    }

    setSuccessMsg(
      `If an account exists for ${forgotEmail.trim()}, a reset link has been sent.`
    );

    setForgotEmail('');
  };

  // Initial Session Loading Screen
  if (checkingSession) {
    return (
      <div className="hj-splash-screen">
        <div className="hj-splash-card">
          <div className="hj-splash-logo">H</div>
          <h2 className="hj-splash-brand">HeyJob</h2>

          <div className="hj-splash-bar">
            <div className="hj-splash-bar-fill" />
          </div>

          <p className="hj-splash-text">Checking session...</p>
        </div>
      </div>
    );
  }

  // Login Splash Screen
  if (showSplash) {
    return (
      <div className="hj-splash-screen">
        <div className="hj-splash-card">
          <div className="hj-splash-logo">H</div>
          <h2 className="hj-splash-brand">HeyJob</h2>

          <div className="hj-splash-bar">
            <div className="hj-splash-bar-fill" />
          </div>

          <p className="hj-splash-text">{splashText}</p>
        </div>
      </div>
    );
  }

  // Show Dashboard
  if (currentUser) {
    return (
      <UserDashboard
        currentUser={currentUser}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <div className="landing-container">
      {/* Navbar */}
      <nav className="navbar" ref={navRef}>
        <div
          className="nav-brand"
          onClick={() => handleTabSelect('home')}
        >
          <div className="brand-logo">H</div>
          <span className="brand-name">HeyJob</span>
        </div>

        <button
          type="button"
          className="nav-toggle"
          aria-label="Toggle navigation menu"
          aria-expanded={mobileMenuOpen}
          aria-controls="primary-nav-menu"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
        >
          {mobileMenuOpen ? '✕' : '☰'}
        </button>

        <div
          id="primary-nav-menu"
          className={`nav-menu ${mobileMenuOpen ? 'open' : ''}`}
        >
          <ul className="nav-links">
            {['home', 'jobs', 'employers', 'candidates', 'blog'].map(
              (tab) => (
                <li key={tab}>
                  <button
                    type="button"
                    className={`nav-btn ${
                      activeTab === tab ? 'active' : ''
                    }`}
                    onClick={() => handleTabSelect(tab)}
                  >
                    {tab === 'home'
                      ? 'Home'
                      : tab === 'jobs'
                      ? 'Find Jobs'
                      : tab.charAt(0).toUpperCase() + tab.slice(1)}
                  </button>
                </li>
              )
            )}
          </ul>

          <div className="nav-auth-buttons">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => openModal('login')}
            >
              Log In
            </button>

            <button
              type="button"
              className="btn-primary"
              onClick={() => openModal('signup')}
            >
              Sign Up
            </button>
          </div>
        </div>
      </nav>

      {/* Main Content Sections */}
      <main className="content-area">
        {activeTab === 'home' && (
          <section className="hero-section fade-in">
            <div className="hero-left">
              <div className="hero-badge">
                <span className="dot"></span> HEYJOB PLATFORM
              </div>

              <h1 className="hero-title">
                Best Job Seeking <br />
                <span className="highlight-text">
                  & Recruitment Platform
                </span>{' '}
                <br />
                You Can Use
              </h1>

              <p className="hero-subtitle">
                Streamline candidate recruitment, manage job posts, and
                land top tech roles with real-time tracking.
              </p>

              <div className="hero-cta-group">
                <button
                  className="btn-hero-primary"
                  onClick={() => openModal('signup')}
                >
                  Get Started
                </button>

                <button
                  className="btn-hero-secondary"
                  onClick={() => setActiveTab('jobs')}
                >
                  Find Jobs
                </button>
              </div>
            </div>

            <div className="hero-right">
              <div className="shape-circle-teal"></div>
              <div className="shape-circle-purple"></div>

              <div className="profile-frame">
                <img
                  src="https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?q=80&w=800&auto=format&fit=crop"
                  alt="Job Applicant"
                  className="profile-img"
                />
              </div>

              <div className="floating-status-card">
                <div className="status-date-chip">22-08-2026</div>

                <div className="status-item completed">
                  <div className="status-icon green">✓</div>
                  <div className="status-details">
                    <span className="status-title text-green">
                      Application Submitted
                    </span>
                    <span className="status-time">
                      Today, 09:15 AM
                    </span>
                  </div>
                </div>

                <div className="status-item completed">
                  <div className="status-icon gray">✓</div>
                  <div className="status-details">
                    <span className="status-title">
                      Profile Reviewed
                    </span>
                    <span className="status-time">
                      Today, 10:37 AM
                    </span>
                  </div>
                </div>

                <div className="status-item active">
                  <div className="status-icon blue">✓</div>
                  <div className="status-details">
                    <span className="status-title text-white">
                      Interview Scheduled
                    </span>
                    <span className="status-time">
                      Today, 02:00 PM
                    </span>
                  </div>
                </div>

                <div className="status-item">
                  <div className="status-icon red">⏳</div>
                  <div className="status-details">
                    <span className="status-title text-red">
                      Offer Letter Pending
                    </span>
                    <span className="status-time">Pending</span>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {activeTab === 'jobs' && (
          <section className="tab-view fade-in">
            <h2 className="section-title">
              Explore Open Opportunities
            </h2>

            <p className="section-subtitle">
              Filter by domain, tech stack, remote options, and salary expectations.
            </p>

            <div className="grid-cards">
              <div className="content-card">
                <div className="card-info">
                  <h3>Frontend Developer</h3>
                  <p>React.js / Vite • Remote • $80,000/yr</p>
                </div>

                <button
                  className="btn-card"
                  onClick={() => openModal('login')}
                >
                  Apply Now
                </button>
              </div>

              <div className="content-card">
                <div className="card-info">
                  <h3>Backend Software Engineer</h3>
                  <p>Node.js / Express • Hybrid • $95,000/yr</p>
                </div>

                <button
                  className="btn-card"
                  onClick={() => openModal('login')}
                >
                  Apply Now
                </button>
              </div>

              <div className="content-card">
                <div className="card-info">
                  <h3>Full Stack Engineer</h3>
                  <p>React / Node.js • Remote • $110,000/yr</p>
                </div>

                <button
                  className="btn-card"
                  onClick={() => openModal('login')}
                >
                  Apply Now
                </button>
              </div>
            </div>
          </section>
        )}

        {activeTab === 'employers' && (
          <section className="tab-view fade-in">
            <h2 className="section-title">
              Hire Top Quality Candidates
            </h2>
            <p className="section-subtitle">
              Reach verified tech professionals active on our network daily.
            </p>
          </section>
        )}

        {activeTab === 'candidates' && (
          <section className="tab-view fade-in">
            <h2 className="section-title">
              Candidate Talent Pool
            </h2>
            <p className="section-subtitle">
              Discover skilled professionals looking for their next career milestone.
            </p>
          </section>
        )}

        {activeTab === 'blog' && (
          <section className="tab-view fade-in">
            <h2 className="section-title">
              HeyJob Insights & Career Tips
            </h2>
            <p className="section-subtitle">
              Industry trends, interview guides, and tech salary benchmarks.
            </p>
          </section>
        )}
      </main>

      {/* Authentication Modal */}
      {modalMode !== 'none' && (
        <div className="modal-overlay" onClick={closeModal}>
          <div
            className="modal-card"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="modal-close-btn"
              onClick={closeModal}
            >
              &times;
            </button>

            <div className="card-left">
              <div className="profile-frame">
                <img
                  src="https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?q=80&w=800&auto=format&fit=crop"
                  alt="Candidate Profile"
                  className="profile-img"
                />
              </div>

              <div className="floating-status-card">
                <div className="status-date-chip">22-08-2026</div>

                <div className="status-item completed">
                  <div className="status-icon green">✓</div>
                  <div className="status-details">
                    <span className="status-title text-green">
                      Application Submitted
                    </span>
                    <span className="status-time">
                      Today, 09:15 AM
                    </span>
                  </div>
                </div>

                <div className="status-item completed">
                  <div className="status-icon gray">✓</div>
                  <div className="status-details">
                    <span className="status-title">
                      Profile Reviewed
                    </span>
                    <span className="status-time">
                      Today, 10:37 AM
                    </span>
                  </div>
                </div>

                <div className="status-item active">
                  <div className="status-icon blue">✓</div>
                  <div className="status-details">
                    <span className="status-title text-white">
                      Interview Scheduled
                    </span>
                    <span className="status-time">
                      Today, 02:00 PM
                    </span>
                  </div>
                </div>

                <div className="status-item">
                  <div className="status-icon red">⏳</div>
                  <div className="status-details">
                    <span className="status-title text-red">
                      Offer Letter Pending
                    </span>
                    <span className="status-time">Pending</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="card-right">
              <div className="company-logo">HeyJob</div>

              {error && (
                <div className="error-msg">{error}</div>
              )}

              {successMsg && (
                <div className="success-msg">{successMsg}</div>
              )}

              {/* LOGIN */}
              {modalMode === 'login' && (
                <>
                  <h2 className="title">Sign In</h2>

                  <div className="social-auth-group">
                    <button
                      type="button"
                      className="btn-social google"
                      onClick={() => handleSocialLogin('google')}
                    >
                      <svg width="18" height="18" viewBox="0 0 18 18">
                        <path fill="#4285F4" d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.616z"/>
                        <path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z"/>
                        <path fill="#FBBC05" d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 .957 13.042l3.007-2.332z"/>
                        <path fill="#EA4335" d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z"/>
                      </svg>
                      Continue with Google
                    </button>

                    <button
                      type="button"
                      className="btn-social facebook"
                      onClick={() => handleSocialLogin('facebook')}
                    >
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="#1877F2">
                        <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
                      </svg>
                      Continue with Facebook
                    </button>
                  </div>

                  <div className="divider">
                    <span>OR</span>
                  </div>

                  <form onSubmit={handleLogin}>
                    <div className="form-group">
                      <label htmlFor="loginEmail">
                        Email address
                      </label>
                      <input
                        id="loginEmail"
                        type="email"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="Email"
                        required
                      />
                    </div>

                    <div className="form-group">
                      <div className="label-row">
                        <label htmlFor="loginPassword">
                          Password
                        </label>

                        <button
                          type="button"
                          className="forgot-link-btn"
                          onClick={() => openModal('forgot')}
                        >
                          Forgot your password?
                        </button>
                      </div>

                      <div className="password-input-wrapper">
                        <input
                          id="loginPassword"
                          type={
                            showLoginPassword ? 'text' : 'password'
                          }
                          value={loginPassword}
                          onChange={(e) =>
                            setLoginPassword(e.target.value)
                          }
                          placeholder="•••••"
                          required
                        />

                        <button
                          type="button"
                          className="toggle-password-btn"
                          onClick={() =>
                            setShowLoginPassword(!showLoginPassword)
                          }
                        >
                          {showLoginPassword ? 'Hide' : 'Show'}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="btn-primary full-width"
                      disabled={isLoading}
                    >
                      {isLoading ? 'Signing In...' : 'Log In'}
                    </button>
                  </form>

                  <div
                    className="footer-text"
                    onClick={() => openModal('signup')}
                  >
                    Create a new account
                  </div>
                </>
              )}

              {/* SIGN UP */}
              {modalMode === 'signup' && (
                <>
                  <h2 className="title">Create Account</h2>

                  <div className="social-auth-group">
                    <button
                      type="button"
                      className="btn-social google"
                      onClick={() => handleSocialLogin('google')}
                    >
                      <svg width="18" height="18" viewBox="0 0 18 18">
                        <path fill="#4285F4" d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.616z"/>
                        <path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z"/>
                        <path fill="#FBBC05" d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 .957 13.042l3.007-2.332z"/>
                        <path fill="#EA4335" d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z"/>
                      </svg>
                      Sign up with Google
                    </button>

                    <button
                      type="button"
                      className="btn-social facebook"
                      onClick={() => handleSocialLogin('facebook')}
                    >
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="#1877F2">
                        <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
                      </svg>
                      Sign up with Facebook
                    </button>
                  </div>

                  <div className="divider">
                    <span>OR</span>
                  </div>

                  <form onSubmit={handleSignUp}>
                    <div className="form-group">
                      <label htmlFor="signupName">Full Name</label>
                      <input
                        id="signupName"
                        type="text"
                        value={signupName}
                        onChange={(e) =>
                          setSignupName(e.target.value)
                        }
                        placeholder="Full Name"
                        required
                      />
                    </div>

                    <div className="form-group">
                      <label htmlFor="signupEmail">
                        Email address
                      </label>
                      <input
                        id="signupEmail"
                        type="email"
                        value={signupEmail}
                        onChange={(e) =>
                          setSignupEmail(e.target.value)
                        }
                        placeholder="Email"
                        required
                      />
                    </div>

                    <div className="form-group">
                      <label htmlFor="signupPassword">
                        Password
                      </label>

                      <div className="password-input-wrapper">
                        <input
                          id="signupPassword"
                          type={
                            showSignupPassword ? 'text' : 'password'
                          }
                          value={signupPassword}
                          onChange={(e) =>
                            setSignupPassword(e.target.value)
                          }
                          placeholder="Password"
                          required
                        />

                        <button
                          type="button"
                          className="toggle-password-btn"
                          onClick={() =>
                            setShowSignupPassword(!showSignupPassword)
                          }
                        >
                          {showSignupPassword ? 'Hide' : 'Show'}
                        </button>
                      </div>
                    </div>

                    <div className="form-group">
                      <label htmlFor="signupConfirmPassword">
                        Confirm Password
                      </label>

                      <div className="password-input-wrapper">
                        <input
                          id="signupConfirmPassword"
                          type={
                            showConfirmPassword ? 'text' : 'password'
                          }
                          value={signupConfirmPassword}
                          onChange={(e) =>
                            setSignupConfirmPassword(e.target.value)
                          }
                          placeholder="Confirm Password"
                          required
                        />

                        <button
                          type="button"
                          className="toggle-password-btn"
                          onClick={() =>
                            setShowConfirmPassword(!showConfirmPassword)
                          }
                        >
                          {showConfirmPassword ? 'Hide' : 'Show'}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="btn-primary full-width"
                      disabled={isLoading}
                    >
                      {isLoading
                        ? 'Creating Account...'
                        : 'Register Now'}
                    </button>
                  </form>

                  <div
                    className="footer-text"
                    onClick={() => openModal('login')}
                  >
                    Already have an account? Sign In
                  </div>
                </>
              )}

              {/* FORGOT PASSWORD */}
              {modalMode === 'forgot' && (
                <>
                  <h2 className="title">Reset Password</h2>

                  <form onSubmit={handleForgotPassword}>
                    <div className="form-group">
                      <label htmlFor="forgotEmail">
                        Email address
                      </label>

                      <input
                        id="forgotEmail"
                        type="email"
                        value={forgotEmail}
                        onChange={(e) =>
                          setForgotEmail(e.target.value)
                        }
                        placeholder="Email"
                        required
                      />
                    </div>

                    <button
                      type="submit"
                      className="btn-primary full-width"
                    >
                      Send Reset Link
                    </button>
                  </form>

                  <div
                    className="footer-text"
                    onClick={() => openModal('login')}
                  >
                    ← Back to Sign In
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="footer-trademark">
        <p>
          © 2026 HeyJob Inc. All rights reserved. HeyJob™ is a registered trademark.
        </p>
      </footer>
    </div>
  );
}

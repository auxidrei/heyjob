require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
const bcrypt = require('bcrypt');
const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const FacebookStrategy = require('passport-facebook').Strategy;
const session = require('express-session');

const app = express();

const PORT = process.env.PORT || 8000;
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';

// Middlewares (explicit origins + credentials required for cookies/sessions)
app.use(cors({
  origin: ['http://localhost:5173', 'http://localhost:3000'],
  credentials: true
}));
app.use(express.json());

// Express Session Middleware
app.use(session({
  secret: process.env.SESSION_SECRET || 'fallback_secret_key',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production'
  }
}));

// Initialize Passport Middleware
app.use(passport.initialize());
app.use(passport.session());

// PostgreSQL Connection Pool Configuration
const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: Number(process.env.DB_PORT) || 5432,
});

pool.connect((err, client, release) => {
  if (err) {
    console.error('Database connection error:', err.stack);
  } else {
    console.log('Connected to PostgreSQL Database (pgAdmin)');
    release();
  }
});

// Passport Serialization
passport.serializeUser((user, done) => done(null, user.user_id));
passport.deserializeUser(async (id, done) => {
  try {
    const result = await pool.query(
      'SELECT user_id, full_name, email, role FROM users WHERE user_id = $1',
      [id]
    );
    done(null, result.rows[0] || false);
  } catch (err) {
    done(err, null);
  }
});

// ==========================================
// PASSPORT OAUTH STRATEGIES
// ==========================================

if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
  passport.use(new GoogleStrategy({
      clientID: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      callbackURL: `http://localhost:${PORT}/api/auth/google/callback`
    },
    async (accessToken, refreshToken, profile, done) => {
      try {
        const rawEmail = profile.emails && profile.emails[0] && profile.emails[0].value;
        const email = rawEmail ? rawEmail.trim().toLowerCase() : null;
        const full_name = profile.displayName || 'Google User';

        if (!email) return done(new Error('No email found from Google profile'), null);

        const userCheck = await pool.query('SELECT * FROM users WHERE LOWER(email) = $1', [email]);
        if (userCheck.rows.length > 0) {
          return done(null, userCheck.rows[0]);
        }

        const newUser = await pool.query(
          `INSERT INTO users (full_name, email, password_hash, role)
           VALUES ($1, $2, $3, $4) RETURNING *`,
          [full_name, email, '', 'applicant']
        );
        return done(null, newUser.rows[0]);
      } catch (err) {
        return done(err, null);
      }
    }
  ));
}

if (process.env.FACEBOOK_APP_ID && process.env.FACEBOOK_APP_SECRET) {
  passport.use(new FacebookStrategy({
      clientID: process.env.FACEBOOK_APP_ID,
      clientSecret: process.env.FACEBOOK_APP_SECRET,
      callbackURL: `http://localhost:${PORT}/api/auth/facebook/callback`,
      profileFields: ['id', 'displayName', 'emails']
    },
    async (accessToken, refreshToken, profile, done) => {
      try {
        const rawEmail = profile.emails && profile.emails[0] && profile.emails[0].value;
        const email = rawEmail ? rawEmail.trim().toLowerCase() : `${profile.id}@facebook.com`;
        const full_name = profile.displayName || 'Facebook User';

        const userCheck = await pool.query('SELECT * FROM users WHERE LOWER(email) = $1', [email]);
        if (userCheck.rows.length > 0) {
          return done(null, userCheck.rows[0]);
        }

        const newUser = await pool.query(
          `INSERT INTO users (full_name, email, password_hash, role)
           VALUES ($1, $2, $3, $4) RETURNING *`,
          [full_name, email, '', 'applicant']
        );
        return done(null, newUser.rows[0]);
      } catch (err) {
        return done(err, null);
      }
    }
  ));
}

function redirectWithUser(res, req) {
  if (req.user) {
    const payload = encodeURIComponent(JSON.stringify({
      id: req.user.user_id,
      name: req.user.full_name,
      full_name: req.user.full_name,
      email: req.user.email,
      role: req.user.role
    }));
    return res.redirect(`${FRONTEND_URL}?auth=success&user=${payload}`);
  }
  return res.redirect(FRONTEND_URL);
}

// ==========================================
// AUTHENTICATION ENDPOINTS
// ==========================================

app.get('/api/auth/me', (req, res) => {
  if (req.isAuthenticated && req.isAuthenticated() && req.user) {
    return res.status(200).json({ user: req.user });
  }
  return res.status(401).json({ message: 'Not authenticated' });
});

app.get('/api/auth/google', (req, res, next) => {
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    return res.status(500).json({ message: 'Google OAuth is not configured in .env' });
  }
  passport.authenticate('google', { scope: ['profile', 'email'] })(req, res, next);
});

app.get('/api/auth/google/callback',
  passport.authenticate('google', { failureRedirect: `${FRONTEND_URL}?auth=failed` }),
  (req, res) => redirectWithUser(res, req)
);

app.get('/api/auth/facebook', (req, res, next) => {
  if (!process.env.FACEBOOK_APP_ID || !process.env.FACEBOOK_APP_SECRET) {
    return res.status(500).json({ message: 'Facebook OAuth is not configured in .env' });
  }
  passport.authenticate('facebook', { scope: ['email'] })(req, res, next);
});

app.get('/api/auth/facebook/callback',
  passport.authenticate('facebook', { failureRedirect: `${FRONTEND_URL}?auth=failed` }),
  (req, res) => redirectWithUser(res, req)
);

// Register Endpoint
app.post('/api/register', async (req, res) => {
  const nameInput = req.body.full_name || req.body.fullName || req.body.name;
  const { email, role } = req.body;
  const password = typeof req.body.password === 'string' ? req.body.password.trim() : req.body.password;

  if (!nameInput || !email || !password) {
    return res.status(400).json({ message: 'Please fill in all required fields.' });
  }

  const normalizedEmail = email.trim().toLowerCase();

  try {
    const userCheck = await pool.query('SELECT user_id FROM users WHERE LOWER(email) = $1', [normalizedEmail]);
    if (userCheck.rows.length > 0) {
      return res.status(400).json({ message: 'An account with this email already exists.' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const userRole = role || 'applicant';

    const newUser = await pool.query(
      `INSERT INTO users (full_name, email, password_hash, role)
       VALUES ($1, $2, $3, $4) RETURNING user_id, full_name, email, role`,
      [String(nameInput).trim(), normalizedEmail, hashedPassword, userRole]
    );

    res.status(201).json({
      message: 'Registration successful!',
      user: newUser.rows[0]
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error during registration.' });
  }
});

// Login Endpoint
app.post('/api/login', async (req, res) => {
  const { email } = req.body;
  const password = typeof req.body.password === 'string' ? req.body.password.trim() : req.body.password;

  if (!email || !password) {
    return res.status(400).json({ message: 'Email and password are required.' });
  }

  const normalizedEmail = email.trim().toLowerCase();

  try {
    const result = await pool.query(
      'SELECT user_id, full_name, email, password_hash, role FROM users WHERE LOWER(email) = $1',
      [normalizedEmail]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const user = result.rows[0];
    if (!user.password_hash) {
      return res.status(401).json({
        message: 'This account uses social login. Please sign in with Google or Facebook.'
      });
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    req.login(user, (loginErr) => {
      if (loginErr) {
        console.error(loginErr);
        return res.status(500).json({ message: 'Session initialization error.' });
      }

      return res.status(200).json({
        message: 'Login successful',
        user: {
          id: user.user_id,
          name: user.full_name,
          full_name: user.full_name,
          email: user.email,
          role: user.role
        }
      });
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error during login.' });
  }
});

// Logout Endpoint
app.post('/api/logout', (req, res) => {
  req.logout((err) => {
    if (err) return res.status(500).json({ message: 'Error logging out' });
    if (req.session) {
      req.session.destroy(() => {
        res.status(200).json({ message: 'Logged out successfully' });
      });
    } else {
      res.status(200).json({ message: 'Logged out successfully' });
    }
  });
});

// ==========================================
// PROFILE OPTIONS ENDPOINT (FOR DROPDOWNS)
// ==========================================

app.get('/api/profile-options', async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT category, group_label, label
       FROM profile_options
       WHERE is_active = TRUE
       ORDER BY sort_order ASC, label ASC`
    );

    const degrees = [];
    const locations = [];
    const roleMap = new Map();

    for (const row of rows) {
      if (row.category === 'degree') {
        degrees.push(row.label);
      } else if (row.category === 'location') {
        locations.push(row.label);
      } else if (row.category === 'role') {
        const groupName = row.group_label || 'Other Roles';
        if (!roleMap.has(groupName)) roleMap.set(groupName, []);
        roleMap.get(groupName).push(row.label);
      }
    }

    const roleGroups = Array.from(roleMap.entries()).map(([label, options]) => ({
      label,
      options,
    }));

    res.status(200).json({ degrees, locations, roleGroups });
  } catch (err) {
    console.error('Error fetching profile options:', err);
    res.status(500).json({ message: 'Failed to load profile options' });
  }
});

// ==========================================
// JOBS ENDPOINTS
// ==========================================

app.get('/api/jobs', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM jobs ORDER BY created_at DESC');
    res.status(200).json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Error fetching jobs' });
  }
});

app.post('/api/jobs', async (req, res) => {
  const { employer_id, title, company_name, location, job_type, salary_range, description } = req.body;

  try {
    const result = await pool.query(
      `INSERT INTO jobs (employer_id, title, company_name, location, job_type, salary_range, description)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [employer_id, title, company_name, location, job_type, salary_range, description]
    );

    res.status(201).json({
      message: 'Job posted successfully!',
      job: result.rows[0]
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Error posting job' });
  }
});

// ==========================================
// APPLICATIONS ENDPOINTS
// ==========================================

app.post('/api/applications', async (req, res) => {
  const { job_id, applicant_id, resume_url } = req.body;

  try {
    const result = await pool.query(
      `INSERT INTO applications (job_id, applicant_id, resume_url)
       VALUES ($1, $2, $3) RETURNING *`,
      [job_id, applicant_id, resume_url]
    );

    res.status(201).json({
      message: 'Application submitted successfully!',
      application: result.rows[0]
    });
  } catch (err) {
    console.error(err);
    if (err.code === '23505') {
      return res.status(400).json({ message: 'You have already applied to this job.' });
    }
    res.status(500).json({ message: 'Error submitting application' });
  }
});

app.get('/api/applications/user/:userId', async (req, res) => {
  const { userId } = req.params;

  try {
    const result = await pool.query(
      `SELECT a.application_id, a.status, a.applied_at, j.title, j.company_name, j.location
       FROM applications a
       JOIN jobs j ON a.job_id = j.job_id
       WHERE a.applicant_id = $1 ORDER BY a.applied_at DESC`,
      [userId]
    );

    res.status(200).json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Error fetching applications' });
  }
});

app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));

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

// ==========================================
// SERVER CONFIGURATION
// ==========================================

const PORT = process.env.PORT || 8000;

const FRONTEND_URL = (
  process.env.FRONTEND_URL || 'http://localhost:5173'
).replace(/\/$/, '');

const BACKEND_URL = (
  process.env.BACKEND_URL || `http://localhost:${PORT}`
).replace(/\/$/, '');

const isProduction = process.env.NODE_ENV === 'production';

app.set('trust proxy', 1);

// ==========================================
// MIDDLEWARES
// ==========================================

const allowedOrigins = [
  FRONTEND_URL,
  'http://localhost:5173',
  'http://localhost:3000'
];

app.use(cors({
  origin: function (origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    return callback(new Error('Not allowed by CORS'));
  },
  credentials: true
}));

app.use(express.json());

app.use(session({
  secret: process.env.SESSION_SECRET || 'change_this_secret',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? 'none' : 'lax',
    maxAge: 24 * 60 * 60 * 1000
  }
}));

app.use(passport.initialize());
app.use(passport.session());

// ==========================================
// DATABASE CONNECTION
// ==========================================

const pool = new Pool(
  process.env.DATABASE_URL
    ? {
        connectionString: process.env.DATABASE_URL,
        ssl: {
          rejectUnauthorized: false
        }
      }
    : {
        user: process.env.DB_USER,
        host: process.env.DB_HOST,
        database: process.env.DB_NAME,
        password: process.env.DB_PASSWORD,
        port: Number(process.env.DB_PORT) || 5432
      }
);

pool.on('connect', () => {
  console.log('Connected to PostgreSQL database.');
});

pool.on('error', (err) => {
  console.error('Unexpected database error:', err);
});

pool.query('SELECT NOW()')
  .then(() => console.log('Database connection successful.'))
  .catch(err => console.error('Database connection error:', err));

// ==========================================
// HEALTH CHECK
// ==========================================

app.get('/', (req, res) => {
  res.status(200).json({
    message: 'HeyJob API is running!',
    status: 'online'
  });
});

// ==========================================
// PASSPORT SERIALIZATION
// ==========================================

passport.serializeUser((user, done) => {
  done(null, user.user_id);
});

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
// GOOGLE OAUTH
// ==========================================

if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
  passport.use(new GoogleStrategy({
    clientID: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackURL: `${BACKEND_URL}/api/auth/google/callback`
  },
  async (accessToken, refreshToken, profile, done) => {
    try {
      const rawEmail = profile.emails?.[0]?.value;
      const email = rawEmail ? rawEmail.trim().toLowerCase() : null;
      const full_name = profile.displayName || 'Google User';

      if (!email) {
        return done(new Error('No email found from Google profile'), null);
      }

      const userCheck = await pool.query(
        'SELECT * FROM users WHERE LOWER(email) = $1',
        [email]
      );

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
  }));
}

// ==========================================
// FACEBOOK OAUTH
// ==========================================

if (process.env.FACEBOOK_APP_ID && process.env.FACEBOOK_APP_SECRET) {
  passport.use(new FacebookStrategy({
    clientID: process.env.FACEBOOK_APP_ID,
    clientSecret: process.env.FACEBOOK_APP_SECRET,
    callbackURL: `${BACKEND_URL}/api/auth/facebook/callback`,
    profileFields: ['id', 'displayName', 'emails']
  },
  async (accessToken, refreshToken, profile, done) => {
    try {
      const rawEmail = profile.emails?.[0]?.value;

      const email = rawEmail
        ? rawEmail.trim().toLowerCase()
        : `${profile.id}@facebook.com`;

      const full_name = profile.displayName || 'Facebook User';

      const userCheck = await pool.query(
        'SELECT * FROM users WHERE LOWER(email) = $1',
        [email]
      );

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
  }));
}

// ==========================================
// AUTH REDIRECT
// ==========================================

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

  return res.status(401).json({
    message: 'Not authenticated'
  });
});

app.get('/api/auth/google', (req, res, next) => {
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    return res.status(500).json({
      message: 'Google OAuth is not configured.'
    });
  }

  passport.authenticate('google', {
    scope: ['profile', 'email']
  })(req, res, next);
});

app.get(
  '/api/auth/google/callback',
  passport.authenticate('google', {
    failureRedirect: `${FRONTEND_URL}?auth=failed`
  }),
  (req, res) => redirectWithUser(res, req)
);

app.get('/api/auth/facebook', (req, res, next) => {
  if (!process.env.FACEBOOK_APP_ID || !process.env.FACEBOOK_APP_SECRET) {
    return res.status(500).json({
      message: 'Facebook OAuth is not configured.'
    });
  }

  passport.authenticate('facebook', {
    scope: ['email']
  })(req, res, next);
});

app.get(
  '/api/auth/facebook/callback',
  passport.authenticate('facebook', {
    failureRedirect: `${FRONTEND_URL}?auth=failed`
  }),
  (req, res) => redirectWithUser(res, req)
);

// ==========================================
// REGISTER
// ==========================================

app.post('/api/register', async (req, res) => {
  const nameInput = req.body.full_name || req.body.fullName || req.body.name;
  const { email, role } = req.body;

  const password = typeof req.body.password === 'string'
    ? req.body.password.trim()
    : req.body.password;

  if (!nameInput || !email || !password) {
    return res.status(400).json({
      message: 'Please fill in all required fields.'
    });
  }

  const normalizedEmail = email.trim().toLowerCase();

  try {
    const userCheck = await pool.query(
      'SELECT user_id FROM users WHERE LOWER(email) = $1',
      [normalizedEmail]
    );

    if (userCheck.rows.length > 0) {
      return res.status(400).json({
        message: 'An account with this email already exists.'
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const userRole = role || 'applicant';

    const newUser = await pool.query(
      `INSERT INTO users (full_name, email, password_hash, role)
       VALUES ($1, $2, $3, $4)
       RETURNING user_id, full_name, email, role`,
      [
        String(nameInput).trim(),
        normalizedEmail,
        hashedPassword,
        userRole
      ]
    );

    res.status(201).json({
      message: 'Registration successful!',
      user: newUser.rows[0]
    });

  } catch (err) {
    console.error('Registration error:', err);

    res.status(500).json({
      message: 'Server error during registration.'
    });
  }
});

// ==========================================
// LOGIN
// ==========================================

app.post('/api/login', async (req, res) => {
  const { email } = req.body;

  const password = typeof req.body.password === 'string'
    ? req.body.password.trim()
    : req.body.password;

  if (!email || !password) {
    return res.status(400).json({
      message: 'Email and password are required.'
    });
  }

  const normalizedEmail = email.trim().toLowerCase();

  try {
    const result = await pool.query(
      `SELECT user_id, full_name, email, password_hash, role
       FROM users
       WHERE LOWER(email) = $1`,
      [normalizedEmail]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({
        message: 'Invalid email or password.'
      });
    }

    const user = result.rows[0];

    if (!user.password_hash) {
      return res.status(401).json({
        message: 'This account uses social login. Please sign in with Google or Facebook.'
      });
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);

    if (!isMatch) {
      return res.status(401).json({
        message: 'Invalid email or password.'
      });
    }

    req.login(user, (loginErr) => {
      if (loginErr) {
        console.error('Session error:', loginErr);

        return res.status(500).json({
          message: 'Session initialization error.'
        });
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
    console.error('Login error:', err);

    res.status(500).json({
      message: 'Server error during login.'
    });
  }
});

// ==========================================
// LOGOUT
// ==========================================

app.post('/api/logout', (req, res) => {
  req.logout((err) => {
    if (err) {
      return res.status(500).json({
        message: 'Error logging out'
      });
    }

    if (req.session) {
      req.session.destroy(() => {
        res.clearCookie('connect.sid');

        res.status(200).json({
          message: 'Logged out successfully'
        });
      });
    } else {
      res.status(200).json({
        message: 'Logged out successfully'
      });
    }
  });
});

// ==========================================
// PROFILE OPTIONS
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

        if (!roleMap.has(groupName)) {
          roleMap.set(groupName, []);
        }

        roleMap.get(groupName).push(row.label);
      }
    }

    const roleGroups = Array.from(roleMap.entries()).map(
      ([label, options]) => ({
        label,
        options
      })
    );

    res.status(200).json({
      degrees,
      locations,
      roleGroups
    });

  } catch (err) {
    console.error('Error fetching profile options:', err);

    res.status(500).json({
      message: 'Failed to load profile options'
    });
  }
});

// ==========================================
// JOBS
// ==========================================

app.get('/api/jobs', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM jobs ORDER BY created_at DESC'
    );

    res.status(200).json(result.rows);

  } catch (err) {
    console.error('Error fetching jobs:', err);

    res.status(500).json({
      message: 'Error fetching jobs'
    });
  }
});

app.post('/api/jobs', async (req, res) => {
  const {
    employer_id,
    title,
    company_name,
    location,
    job_type,
    salary_range,
    description
  } = req.body;

  try {
    const result = await pool.query(
      `INSERT INTO jobs
       (employer_id, title, company_name, location, job_type, salary_range, description)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        employer_id,
        title,
        company_name,
        location,
        job_type,
        salary_range,
        description
      ]
    );

    res.status(201).json({
      message: 'Job posted successfully!',
      job: result.rows[0]
    });

  } catch (err) {
    console.error('Error posting job:', err);

    res.status(500).json({
      message: 'Error posting job'
    });
  }
});

// ==========================================
// APPLICATIONS
// ==========================================

app.post('/api/applications', async (req, res) => {
  const { job_id, applicant_id, resume_url } = req.body;

  try {
    const result = await pool.query(
      `INSERT INTO applications (job_id, applicant_id, resume_url)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [job_id, applicant_id, resume_url]
    );

    res.status(201).json({
      message: 'Application submitted successfully!',
      application: result.rows[0]
    });

  } catch (err) {
    console.error('Error submitting application:', err);

    if (err.code === '23505') {
      return res.status(400).json({
        message: 'You have already applied to this job.'
      });
    }

    res.status(500).json({
      message: 'Error submitting application'
    });
  }
});

app.get('/api/applications/user/:userId', async (req, res) => {
  const { userId } = req.params;

  try {
    const result = await pool.query(
      `SELECT
         a.application_id,
         a.status,
         a.applied_at,
         j.title,
         j.company_name,
         j.location
       FROM applications a
       JOIN jobs j ON a.job_id = j.job_id
       WHERE a.applicant_id = $1
       ORDER BY a.applied_at DESC`,
      [userId]
    );

    res.status(200).json(result.rows);

  } catch (err) {
    console.error('Error fetching applications:', err);

    res.status(500).json({
      message: 'Error fetching applications'
    });
  }
});

// ==========================================
// START SERVER
// ==========================================

app.listen(PORT, '0.0.0.0', () => {
  console.log(`HeyJob server running on port ${PORT}`);
});

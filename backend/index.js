const path = require('path');

require('dotenv').config({
  path: path.resolve(__dirname, '.env'),
});

require('dotenv').config({
  path: path.resolve(__dirname, '../.env.local'),
});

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
  process.env.FRONTEND_URL || 'https://heyjob-core.vercel.app'
).replace(/\/$/, '');

const BACKEND_URL = (
  process.env.BACKEND_URL || `http://localhost:${PORT}`
).replace(/\/$/, '');

const isProduction = process.env.NODE_ENV === 'production';

const allowedOrigins = Array.from(
  new Set([
    'http://localhost:5173',
    'http://localhost:3000',
    'https://heyjob-core.vercel.app',
    FRONTEND_URL,
  ])
);

app.set('trust proxy', 1);

// ==========================================
// MIDDLEWARES
// ==========================================

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      console.error('Blocked CORS origin:', origin);
      return callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

app.use(express.json());

app.use(
  session({
    secret: process.env.SESSION_SECRET || 'fallback_secret_key',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: isProduction ? 'none' : 'lax',
      secure: isProduction,
      maxAge: 24 * 60 * 60 * 1000,
    },
  })
);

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
          rejectUnauthorized: false,
        },
      }
    : {
        user: process.env.DB_USER,
        host: process.env.DB_HOST,
        database: process.env.DB_NAME,
        password: process.env.DB_PASSWORD,
        port: Number(process.env.DB_PORT) || 5432,
      }
);

pool.on('connect', () => {
  console.log('Connected to PostgreSQL database');
});

pool.on('error', (err) => {
  console.error('Unexpected database error:', err);
});

const USER_FIELDS =
  'user_id, full_name, email, role, headline, location, target_role, work_setup, skills, bio';

function formatUser(row) {
  if (!row) return null;

  return {
    id: row.user_id,
    user_id: row.user_id,
    name: row.full_name,
    full_name: row.full_name,
    email: row.email,
    role: row.role,
    headline: row.headline || '',
    location: row.location || '',
    target_role: row.target_role || '',
    work_setup: row.work_setup || '',
    skills: row.skills || '',
    bio: row.bio || '',
  };
}

// ==========================================
// DATABASE INITIALIZATION
// ==========================================

async function initDatabase() {
  const client = await pool.connect();

  try {
    console.log('Connected to PostgreSQL database');

    try {
      await client.query(`
        ALTER TABLE users
        ADD COLUMN IF NOT EXISTS headline VARCHAR(150),
        ADD COLUMN IF NOT EXISTS location VARCHAR(150),
        ADD COLUMN IF NOT EXISTS target_role VARCHAR(150),
        ADD COLUMN IF NOT EXISTS work_setup VARCHAR(50),
        ADD COLUMN IF NOT EXISTS skills TEXT,
        ADD COLUMN IF NOT EXISTS bio TEXT
      `);
    } catch (alterErr) {
      console.warn(
        'Could not alter users table (skipping):',
        alterErr.message
      );
    }

    await client.query(`
      CREATE TABLE IF NOT EXISTS profile_options (
        id SERIAL PRIMARY KEY,
        category VARCHAR(20) NOT NULL,
        group_label VARCHAR(100),
        label VARCHAR(150) NOT NULL,
        sort_order INT NOT NULL DEFAULT 0,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        UNIQUE (category, label)
      )
    `);

    try {
      await client.query(`
        ALTER TABLE profile_options
        DROP CONSTRAINT IF EXISTS profile_options_category_check
      `);

      await client.query(`
        ALTER TABLE profile_options
        ADD CONSTRAINT profile_options_category_check
        CHECK (category IN ('degree', 'location', 'role', 'work_setup'))
      `);
    } catch (constraintErr) {
      console.warn(
        'Constraint check update skipped:',
        constraintErr.message
      );
    }
  } finally {
    client.release();
  }
}

// ==========================================
// PASSPORT SERIALIZATION
// ==========================================

passport.serializeUser((user, done) => {
  done(null, user.user_id);
});

passport.deserializeUser(async (id, done) => {
  try {
    const result = await pool.query(
      `SELECT ${USER_FIELDS} FROM users WHERE user_id = $1`,
      [id]
    );

    done(null, formatUser(result.rows[0]) || false);
  } catch (err) {
    done(err, null);
  }
});

// ==========================================
// GOOGLE OAUTH
// ==========================================

if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        callbackURL: `${BACKEND_URL}/api/auth/google/callback`,
      },
      async (accessToken, refreshToken, profile, done) => {
        try {
          const rawEmail =
            profile.emails && profile.emails[0] && profile.emails[0].value;

          const email = rawEmail
            ? rawEmail.trim().toLowerCase()
            : null;

          const full_name = profile.displayName || 'Google User';

          if (!email) {
            return done(
              new Error('No email found from Google profile'),
              null
            );
          }

          const userCheck = await pool.query(
            `SELECT ${USER_FIELDS}
             FROM users
             WHERE LOWER(email) = $1`,
            [email]
          );

          if (userCheck.rows.length > 0) {
            return done(null, userCheck.rows[0]);
          }

          const newUser = await pool.query(
            `INSERT INTO users (full_name, email, password_hash, role)
             VALUES ($1, $2, $3, $4)
             RETURNING ${USER_FIELDS}`,
            [full_name, email, '', 'applicant']
          );

          return done(null, newUser.rows[0]);
        } catch (err) {
          return done(err, null);
        }
      }
    )
  );
}

// ==========================================
// FACEBOOK OAUTH
// ==========================================

if (process.env.FACEBOOK_APP_ID && process.env.FACEBOOK_APP_SECRET) {
  passport.use(
    new FacebookStrategy(
      {
        clientID: process.env.FACEBOOK_APP_ID,
        clientSecret: process.env.FACEBOOK_APP_SECRET,
        callbackURL: `${BACKEND_URL}/api/auth/facebook/callback`,
        profileFields: ['id', 'displayName', 'emails'],
      },
      async (accessToken, refreshToken, profile, done) => {
        try {
          const rawEmail =
            profile.emails && profile.emails[0] && profile.emails[0].value;

          const email = rawEmail
            ? rawEmail.trim().toLowerCase()
            : `${profile.id}@facebook.com`;

          const full_name = profile.displayName || 'Facebook User';

          const userCheck = await pool.query(
            `SELECT ${USER_FIELDS}
             FROM users
             WHERE LOWER(email) = $1`,
            [email]
          );

          if (userCheck.rows.length > 0) {
            return done(null, userCheck.rows[0]);
          }

          const newUser = await pool.query(
            `INSERT INTO users (full_name, email, password_hash, role)
             VALUES ($1, $2, $3, $4)
             RETURNING ${USER_FIELDS}`,
            [full_name, email, '', 'applicant']
          );

          return done(null, newUser.rows[0]);
        } catch (err) {
          return done(err, null);
        }
      }
    )
  );
}

// ==========================================
// OAUTH REDIRECT
// ==========================================

function redirectWithUser(res, req) {
  if (req.user) {
    const payload = encodeURIComponent(
      JSON.stringify(formatUser(req.user))
    );

    return res.redirect(
      `${FRONTEND_URL}?auth=success&user=${payload}`
    );
  }

  return res.redirect(FRONTEND_URL);
}

// ==========================================
// AUTHENTICATION ENDPOINTS
// ==========================================

app.get('/api/auth/me', (req, res) => {
  if (req.isAuthenticated && req.isAuthenticated() && req.user) {
    return res.status(200).json({
      user: req.user,
    });
  }

  return res.status(401).json({
    message: 'Not authenticated',
  });
});

app.get('/api/auth/google', (req, res, next) => {
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    return res.status(500).json({
      message: 'Google OAuth is not configured in environment variables.',
    });
  }

  passport.authenticate('google', {
    scope: ['profile', 'email'],
  })(req, res, next);
});

app.get(
  '/api/auth/google/callback',
  passport.authenticate('google', {
    failureRedirect: `${FRONTEND_URL}?auth=failed`,
  }),
  (req, res) => redirectWithUser(res, req)
);

app.get('/api/auth/facebook', (req, res, next) => {
  if (!process.env.FACEBOOK_APP_ID || !process.env.FACEBOOK_APP_SECRET) {
    return res.status(500).json({
      message: 'Facebook OAuth is not configured in environment variables.',
    });
  }

  passport.authenticate('facebook', {
    scope: ['email'],
  })(req, res, next);
});

app.get(
  '/api/auth/facebook/callback',
  passport.authenticate('facebook', {
    failureRedirect: `${FRONTEND_URL}?auth=failed`,
  }),
  (req, res) => redirectWithUser(res, req)
);

// ==========================================
// REGISTER
// ==========================================

app.post('/api/register', async (req, res) => {
  const nameInput =
    req.body.full_name || req.body.fullName || req.body.name;

  const { email, role } = req.body;

  const password =
    typeof req.body.password === 'string'
      ? req.body.password.trim()
      : req.body.password;

  if (!nameInput || !email || !password) {
    return res.status(400).json({
      message: 'Please fill in all required fields.',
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
        message: 'An account with this email already exists.',
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const userRole = role || 'applicant';

    const newUser = await pool.query(
      `INSERT INTO users (full_name, email, password_hash, role)
       VALUES ($1, $2, $3, $4)
       RETURNING ${USER_FIELDS}`,
      [
        String(nameInput).trim(),
        normalizedEmail,
        hashedPassword,
        userRole,
      ]
    );

    res.status(201).json({
      message: 'Registration successful!',
      user: formatUser(newUser.rows[0]),
    });
  } catch (err) {
    console.error('Registration error:', err);

    res.status(500).json({
      message: 'Server error during registration.',
    });
  }
});

// ==========================================
// LOGIN
// ==========================================

app.post('/api/login', async (req, res) => {
  const { email } = req.body;

  const password =
    typeof req.body.password === 'string'
      ? req.body.password.trim()
      : req.body.password;

  if (!email || !password) {
    return res.status(400).json({
      message: 'Email and password are required.',
    });
  }

  const normalizedEmail = email.trim().toLowerCase();

  try {
    const result = await pool.query(
      `SELECT ${USER_FIELDS}, password_hash
       FROM users
       WHERE LOWER(email) = $1`,
      [normalizedEmail]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({
        message: 'Invalid email or password.',
      });
    }

    const user = result.rows[0];

    if (!user.password_hash) {
      return res.status(401).json({
        message:
          'This account uses social login. Please sign in with Google or Facebook.',
      });
    }

    const isPasswordMatch = await bcrypt.compare(
      password,
      user.password_hash
    );

    if (!isPasswordMatch) {
      return res.status(401).json({
        message: 'Invalid email or password.',
      });
    }

    req.login(user, (loginErr) => {
      if (loginErr) {
        console.error('Session error:', loginErr);

        return res.status(500).json({
          message: 'Session initialization error.',
        });
      }

      return res.status(200).json({
        message: 'Login successful',
        user: formatUser(user),
      });
    });
  } catch (err) {
    console.error('Login error:', err);

    res.status(500).json({
      message: 'Server error during login.',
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
        message: 'Error logging out',
      });
    }

    if (req.session) {
      req.session.destroy(() => {
        res.clearCookie('connect.sid');

        res.status(200).json({
          message: 'Logged out successfully',
        });
      });
    } else {
      res.clearCookie('connect.sid');

      res.status(200).json({
        message: 'Logged out successfully',
      });
    }
  });
});

// ==========================================
// PROFILE OPTIONS
// ==========================================

app.get('/api/profile-options', async (req, res) => {
  try {
    const includeInactive = req.query.all === 'true';

    const { rows } = await pool.query(
      `SELECT id, category, group_label, label, sort_order, is_active
       FROM profile_options
       ${includeInactive ? '' : 'WHERE is_active = TRUE'}
       ORDER BY sort_order ASC, label ASC`
    );

    const degrees = [];
    const locations = [];
    const workSetups = [];
    const roleMap = new Map();

    for (const row of rows) {
      if (row.category === 'degree') {
        degrees.push(row.label);
      } else if (row.category === 'location') {
        locations.push(row.label);
      } else if (row.category === 'work_setup') {
        workSetups.push(row.label);
      } else if (row.category === 'role') {
        const groupName = row.group_label || 'Other Roles';

        if (!roleMap.has(groupName)) {
          roleMap.set(groupName, []);
        }

        roleMap.get(groupName).push(row.label);
      }
    }

    const roleGroups = Array.from(
      roleMap.entries()
    ).map(([label, options]) => ({
      label,
      options,
    }));

    res.status(200).json({
      degrees,
      locations,
      roleGroups,
      workSetups,
      items: rows,
    });
  } catch (err) {
    console.error('Error fetching profile options:', err);

    res.status(500).json({
      message: 'Failed to load profile options',
    });
  }
});

app.post('/api/profile-options', async (req, res) => {
  const {
    category,
    group_label,
    label,
    sort_order,
    is_active,
  } = req.body;

  const allowed = ['degree', 'location', 'role', 'work_setup'];

  if (!allowed.includes(category) || !label?.trim()) {
    return res.status(400).json({
      message:
        'Valid category (degree, location, role, work_setup) and label are required.',
    });
  }

  try {
    const result = await pool.query(
      `INSERT INTO profile_options
       (category, group_label, label, sort_order, is_active)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [
        category,
        group_label?.trim() || null,
        label.trim(),
        Number(sort_order) || 0,
        is_active !== undefined ? Boolean(is_active) : true,
      ]
    );

    res.status(201).json({
      option: result.rows[0],
    });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(400).json({
        message: 'This option already exists in that category.',
      });
    }

    console.error('Error creating profile option:', err);

    res.status(500).json({
      message: 'Failed to create option',
    });
  }
});

app.put('/api/profile-options/:id', async (req, res) => {
  const { id } = req.params;

  const {
    category,
    group_label,
    label,
    sort_order,
    is_active,
  } = req.body;

  const hasGroupLabel = Object.prototype.hasOwnProperty.call(
    req.body,
    'group_label'
  );

  try {
    const result = await pool.query(
      `UPDATE profile_options
       SET category = COALESCE($1, category),
           group_label = CASE WHEN $2::boolean THEN $3 ELSE group_label END,
           label = COALESCE($4, label),
           sort_order = COALESCE($5, sort_order),
           is_active = COALESCE($6, is_active)
       WHERE id = $7
       RETURNING *`,
      [
        category || null,
        hasGroupLabel,
        group_label?.trim() || null,
        label?.trim() || null,
        sort_order !== undefined ? Number(sort_order) : null,
        is_active !== undefined ? Boolean(is_active) : null,
        id,
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: 'Option not found',
      });
    }

    res.status(200).json({
      option: result.rows[0],
    });
  } catch (err) {
    console.error('Error updating profile option:', err);

    res.status(500).json({
      message: 'Failed to update option',
    });
  }
});

app.delete('/api/profile-options/:id', async (req, res) => {
  try {
    const result = await pool.query(
      'DELETE FROM profile_options WHERE id = $1 RETURNING *',
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: 'Option not found',
      });
    }

    res.status(200).json({
      message: 'Option deleted',
    });
  } catch (err) {
    console.error('Error deleting profile option:', err);

    res.status(500).json({
      message: 'Failed to delete option',
    });
  }
});

// ==========================================
// PROFILE
// ==========================================

app.put('/api/profile', async (req, res) => {
  if (!req.isAuthenticated || !req.isAuthenticated() || !req.user) {
    return res.status(401).json({
      message: 'Not authenticated',
    });
  }

  const {
    full_name,
    headline,
    location,
    target_role,
    work_setup,
    skills,
    bio,
  } = req.body;

  if (
    !full_name?.trim() ||
    !headline?.trim() ||
    !location?.trim() ||
    !skills?.trim()
  ) {
    return res.status(400).json({
      message:
        'Full name, degree/headline, location, and skills are required.',
    });
  }

  try {
    const result = await pool.query(
      `UPDATE users
       SET full_name = $1,
           headline = $2,
           location = $3,
           target_role = $4,
           work_setup = $5,
           skills = $6,
           bio = $7
       WHERE user_id = $8
       RETURNING ${USER_FIELDS}`,
      [
        full_name.trim(),
        headline.trim(),
        location.trim(),
        (target_role || '').trim(),
        (work_setup || '').trim(),
        skills.trim(),
        (bio || '').trim(),
        req.user.user_id,
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: 'User not found',
      });
    }

    res.status(200).json({
      message: 'Profile updated successfully',
      user: formatUser(result.rows[0]),
    });
  } catch (err) {
    console.error('Error updating profile:', err);

    res.status(500).json({
      message: 'Failed to update profile',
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
      message: 'Error fetching jobs',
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
    description,
  } = req.body;

  if (!title?.trim() || !company_name?.trim()) {
    return res.status(400).json({
      message: 'Job title and company name are required.',
    });
  }

  try {
    const result = await pool.query(
      `INSERT INTO jobs
       (employer_id, title, company_name, location, job_type, salary_range, description)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        employer_id || req.user?.user_id || null,
        title.trim(),
        company_name.trim(),
        location || '',
        job_type || '',
        salary_range || '',
        description || '',
      ]
    );

    res.status(201).json({
      message: 'Job posted successfully!',
      job: result.rows[0],
    });
  } catch (err) {
    console.error('Error posting job:', err);

    res.status(500).json({
      message: 'Error posting job',
    });
  }
});

// ==========================================
// APPLICATIONS
// ==========================================

app.post('/api/applications', async (req, res) => {
  const { job_id, applicant_id, resume_url } = req.body;

  const resolvedApplicantId = req.user?.user_id || applicant_id;

  if (!job_id || !resolvedApplicantId) {
    return res.status(400).json({
      message: 'job_id and applicant_id are required.',
    });
  }

  try {
    const result = await pool.query(
      `INSERT INTO applications
       (job_id, applicant_id, resume_url)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [job_id, resolvedApplicantId, resume_url || '']
    );

    res.status(201).json({
      message: 'Application submitted successfully!',
      application: result.rows[0],
    });
  } catch (err) {
    console.error('Error submitting application:', err);

    if (err.code === '23505') {
      return res.status(400).json({
        message: 'You have already applied to this job.',
      });
    }

    res.status(500).json({
      message: 'Error submitting application',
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
      message: 'Error fetching applications',
    });
  }
});

// ==========================================
// HEALTH CHECK
// ==========================================

app.get('/', (req, res) => {
  res.status(200).json({
    message: 'HeyJob API is running!',
    status: 'online',
  });
});

// ==========================================
// START SERVER
// ==========================================

async function startServer() {
  try {
    await initDatabase();

    app.listen(PORT, '0.0.0.0', () => {
      console.log(`HeyJob server running on port ${PORT}`);
    });
  } catch (err) {
    console.error(
      'Failed to initialize database and start server:',
      err
    );

    process.exit(1);
  }
}

startServer();
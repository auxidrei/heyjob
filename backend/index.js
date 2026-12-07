
const path = require('path');

require('dotenv').config({ path: path.resolve(__dirname, '.env') });
require('dotenv').config({ path: path.resolve(__dirname, '../.env.local') });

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

const allowedOrigins = Array.from(new Set([
  'http://localhost:5173',
  'http://localhost:3000',
  'https://heyjob-core.vercel.app',
  FRONTEND_URL,
]));

app.set('trust proxy', 1);

// ==========================================
// MIDDLEWARE
// ==========================================

app.use(cors({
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
}));

app.use(express.json({ limit: '2mb' }));

app.use(session({
  name: 'connect.sid',
  secret: process.env.SESSION_SECRET || 'change_this_to_a_long_random_secret',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: isProduction ? 'none' : 'lax',
    secure: isProduction,
    maxAge: 24 * 60 * 60 * 1000,
  },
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
        ssl: { rejectUnauthorized: false },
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

const USER_FIELDS = `
  user_id,
  full_name,
  email,
  role,
  headline,
  location,
  target_role,
  work_setup,
  skills,
  bio
`;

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
// AUTHENTICATION HELPERS
// ==========================================

function requireAuth(req, res, next) {
  if (
    req.isAuthenticated &&
    req.isAuthenticated() &&
    req.user &&
    req.user.user_id
  ) {
    return next();
  }

  return res.status(401).json({
    success: false,
    message: 'Please log in to continue.',
  });
}

function getValidUserId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

// ==========================================
// DATABASE INITIALIZATION
// ==========================================

async function initDatabase() {
  const client = await pool.connect();

  try {
    console.log('Initializing database...');

    await client.query(`
      ALTER TABLE users
      ADD COLUMN IF NOT EXISTS headline VARCHAR(150),
      ADD COLUMN IF NOT EXISTS location VARCHAR(150),
      ADD COLUMN IF NOT EXISTS target_role VARCHAR(150),
      ADD COLUMN IF NOT EXISTS work_setup VARCHAR(50),
      ADD COLUMN IF NOT EXISTS skills TEXT,
      ADD COLUMN IF NOT EXISTS bio TEXT
    `);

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

    await client.query(`
      ALTER TABLE profile_options
      DROP CONSTRAINT IF EXISTS profile_options_category_check
    `);

    await client.query(`
      ALTER TABLE profile_options
      ADD CONSTRAINT profile_options_category_check
      CHECK (category IN ('degree', 'location', 'role', 'work_setup'))
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS connections (
        connection_id SERIAL PRIMARY KEY,
        user_a_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
        user_b_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CHECK (user_a_id < user_b_id),
        UNIQUE (user_a_id, user_b_id)
      )
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_connections_user_a
      ON connections(user_a_id)
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_connections_user_b
      ON connections(user_b_id)
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS messages (
        message_id SERIAL PRIMARY KEY,
        sender_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
        recipient_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
        text TEXT NOT NULL,
        is_read BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CHECK (sender_id <> recipient_id)
      )
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_messages_sender_recipient
      ON messages(sender_id, recipient_id, created_at)
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_messages_recipient_sender
      ON messages(recipient_id, sender_id, created_at)
    `);

    // COMMUNITY POSTS

    await client.query(`
      CREATE TABLE IF NOT EXISTS posts (
        post_id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
        content TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CHECK (LENGTH(TRIM(content)) > 0)
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS post_likes (
        like_id SERIAL PRIMARY KEY,
        post_id INTEGER NOT NULL REFERENCES posts(post_id) ON DELETE CASCADE,
        user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE (post_id, user_id)
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS post_comments (
        comment_id SERIAL PRIMARY KEY,
        post_id INTEGER NOT NULL REFERENCES posts(post_id) ON DELETE CASCADE,
        user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
        content TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CHECK (LENGTH(TRIM(content)) > 0)
      )
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_posts_created_at
      ON posts(created_at DESC)
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_posts_user_id
      ON posts(user_id)
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_post_likes_post_id
      ON post_likes(post_id)
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_post_comments_post_id
      ON post_comments(post_id)
    `);

    console.log('Database tables initialized successfully.');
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
  passport.use(new GoogleStrategy({
    clientID: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackURL: `${BACKEND_URL}/api/auth/google/callback`,
  }, async (accessToken, refreshToken, profile, done) => {
    try {
      const rawEmail = profile.emails?.[0]?.value;
      const email = rawEmail ? rawEmail.trim().toLowerCase() : null;
      const fullName = profile.displayName || 'Google User';

      if (!email) {
        return done(new Error('No email found from Google profile'), null);
      }

      const existing = await pool.query(
        `SELECT ${USER_FIELDS} FROM users WHERE LOWER(email) = $1`,
        [email]
      );

      if (existing.rows.length) {
        return done(null, existing.rows[0]);
      }

      const created = await pool.query(
        `INSERT INTO users
         (full_name, email, password_hash, role)
         VALUES ($1, $2, $3, $4)
         RETURNING ${USER_FIELDS}`,
        [fullName, email, '', 'applicant']
      );

      return done(null, created.rows[0]);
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
    profileFields: ['id', 'displayName', 'emails'],
  }, async (accessToken, refreshToken, profile, done) => {
    try {
      const rawEmail = profile.emails?.[0]?.value;
      const email = rawEmail
        ? rawEmail.trim().toLowerCase()
        : `${profile.id}@facebook.com`;

      const fullName = profile.displayName || 'Facebook User';

      const existing = await pool.query(
        `SELECT ${USER_FIELDS} FROM users WHERE LOWER(email) = $1`,
        [email]
      );

      if (existing.rows.length) {
        return done(null, existing.rows[0]);
      }

      const created = await pool.query(
        `INSERT INTO users
         (full_name, email, password_hash, role)
         VALUES ($1, $2, $3, $4)
         RETURNING ${USER_FIELDS}`,
        [fullName, email, '', 'applicant']
      );

      return done(null, created.rows[0]);
    } catch (err) {
      return done(err, null);
    }
  }));
}

// ==========================================
// OAUTH REDIRECT
// ==========================================

function redirectWithUser(res, req) {
  if (req.user) {
    return res.redirect(`${FRONTEND_URL}?auth=success`);
  }

  return res.redirect(`${FRONTEND_URL}?auth=failed`);
}

// ==========================================
// AUTHENTICATION ENDPOINTS
// ==========================================

app.get('/api/auth/me', (req, res) => {
  if (req.isAuthenticated?.() && req.user) {
    return res.status(200).json({ user: req.user });
  }

  return res.status(401).json({ message: 'Not authenticated' });
});

app.get('/api/auth/google', (req, res, next) => {
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    return res.status(500).json({ message: 'Google OAuth is not configured.' });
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
    return res.status(500).json({ message: 'Facebook OAuth is not configured.' });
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
  const nameInput = req.body.full_name || req.body.fullName || req.body.name;
  const { email, role, password } = req.body;

  if (!nameInput || !email || !password) {
    return res.status(400).json({ message: 'Please fill in all required fields.' });
  }

  if (
    typeof email !== 'string' ||
    typeof nameInput !== 'string' ||
    typeof password !== 'string'
  ) {
    return res.status(400).json({ message: 'Invalid registration details.' });
  }

  const normalizedEmail = email.trim().toLowerCase();

  if (password.length < 6) {
    return res.status(400).json({ message: 'Password must be at least 6 characters.' });
  }

  try {
    const existing = await pool.query(
      'SELECT user_id FROM users WHERE LOWER(email) = $1',
      [normalizedEmail]
    );

    if (existing.rows.length) {
      return res.status(400).json({ message: 'An account with this email already exists.' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const created = await pool.query(
      `INSERT INTO users (full_name, email, password_hash, role)
       VALUES ($1, $2, $3, $4)
       RETURNING ${USER_FIELDS}`,
      [nameInput.trim(), normalizedEmail, hashedPassword, role || 'applicant']
    );

    return res.status(201).json({
      message: 'Registration successful!',
      user: formatUser(created.rows[0]),
    });
  } catch (err) {
    console.error('Registration error:', err);

    if (err.code === '23505') {
      return res.status(400).json({ message: 'An account with this email already exists.' });
    }

    return res.status(500).json({ message: 'Server error during registration.' });
  }
});

// ==========================================
// LOGIN
// ==========================================

app.post('/api/login', async (req, res) => {
  const { email, password } = req.body;

  if (
    typeof email !== 'string' ||
    typeof password !== 'string' ||
    !email.trim() ||
    !password
  ) {
    return res.status(400).json({ message: 'Email and password are required.' });
  }

  try {
    const result = await pool.query(
      `SELECT ${USER_FIELDS}, password_hash
       FROM users WHERE LOWER(email) = $1`,
      [email.trim().toLowerCase()]
    );

    if (!result.rows.length) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const user = result.rows[0];

    if (!user.password_hash) {
      return res.status(401).json({
        message: 'This account uses social login. Please sign in with Google or Facebook.',
      });
    }

    const matches = await bcrypt.compare(password, user.password_hash);

    if (!matches) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    req.login(user, (loginErr) => {
      if (loginErr) {
        console.error('Session error:', loginErr);
        return res.status(500).json({ message: 'Session initialization error.' });
      }

      return res.status(200).json({
        message: 'Login successful',
        user: formatUser(user),
      });
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ message: 'Server error during login.' });
  }
});

// ==========================================
// LOGOUT
// ==========================================

app.post('/api/logout', (req, res) => {
  req.logout((err) => {
    if (err) {
      return res.status(500).json({ message: 'Error logging out' });
    }

    if (req.session) {
      req.session.destroy((sessionErr) => {
        if (sessionErr) {
          console.error('Session destruction error:', sessionErr);
        }

        res.clearCookie('connect.sid', {
          httpOnly: true,
          sameSite: isProduction ? 'none' : 'lax',
          secure: isProduction,
        });

        return res.status(200).json({ message: 'Logged out successfully' });
      });
    } else {
      res.clearCookie('connect.sid');
      return res.status(200).json({ message: 'Logged out successfully' });
    }
  });
});

// ==========================================
// PROFILE OPTIONS
// ==========================================

app.get('/api/profile-options', async (req, res) => {
  try {
    const includeInactive = req.query.all === 'true';

    const result = await pool.query(`
      SELECT id, category, group_label, label, sort_order, is_active
      FROM profile_options
      ${includeInactive ? '' : 'WHERE is_active = TRUE'}
      ORDER BY sort_order ASC, label ASC
    `);

    const degrees = [];
    const locations = [];
    const workSetups = [];
    const roleMap = new Map();

    for (const row of result.rows) {
      if (row.category === 'degree') degrees.push(row.label);
      else if (row.category === 'location') locations.push(row.label);
      else if (row.category === 'work_setup') workSetups.push(row.label);
      else if (row.category === 'role') {
        const groupName = row.group_label || 'Other Roles';
        if (!roleMap.has(groupName)) roleMap.set(groupName, []);
        roleMap.get(groupName).push(row.label);
      }
    }

    const roleGroups = Array.from(roleMap.entries()).map(([label, options]) => ({
      label,
      options,
    }));

    return res.status(200).json({
      degrees,
      locations,
      roleGroups,
      workSetups,
      items: result.rows,
    });
  } catch (err) {
    console.error('Error fetching profile options:', err);
    return res.status(500).json({ message: 'Failed to load profile options' });
  }
});

app.post('/api/profile-options', async (req, res) => {
  const { category, group_label, label, sort_order, is_active } = req.body;
  const allowed = ['degree', 'location', 'role', 'work_setup'];

  if (!allowed.includes(category) || typeof label !== 'string' || !label.trim()) {
    return res.status(400).json({ message: 'A valid category and label are required.' });
  }

  try {
    const result = await pool.query(
      `INSERT INTO profile_options
       (category, group_label, label, sort_order, is_active)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [
        category,
        typeof group_label === 'string' ? group_label.trim() || null : null,
        label.trim(),
        Number(sort_order) || 0,
        is_active !== undefined ? Boolean(is_active) : true,
      ]
    );

    return res.status(201).json({ option: result.rows[0] });
  } catch (err) {
    console.error('Error creating profile option:', err);

    if (err.code === '23505') {
      return res.status(400).json({ message: 'This option already exists in that category.' });
    }

    return res.status(500).json({ message: 'Failed to create option' });
  }
});

app.put('/api/profile-options/:id', async (req, res) => {
  const { category, group_label, label, sort_order, is_active } = req.body;
  const hasGroupLabel = Object.prototype.hasOwnProperty.call(req.body, 'group_label');
  const allowed = ['degree', 'location', 'role', 'work_setup'];

  if (category && !allowed.includes(category)) {
    return res.status(400).json({ message: 'Invalid category.' });
  }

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
        typeof group_label === 'string' ? group_label.trim() || null : null,
        typeof label === 'string' ? label.trim() || null : null,
        sort_order !== undefined ? Number(sort_order) : null,
        is_active !== undefined ? Boolean(is_active) : null,
        req.params.id,
      ]
    );

    if (!result.rows.length) {
      return res.status(404).json({ message: 'Option not found' });
    }

    return res.status(200).json({ option: result.rows[0] });
  } catch (err) {
    console.error('Error updating profile option:', err);
    return res.status(500).json({ message: 'Failed to update option' });
  }
});

app.delete('/api/profile-options/:id', async (req, res) => {
  try {
    const result = await pool.query(
      'DELETE FROM profile_options WHERE id = $1 RETURNING *',
      [req.params.id]
    );

    if (!result.rows.length) {
      return res.status(404).json({ message: 'Option not found' });
    }

    return res.status(200).json({ message: 'Option deleted' });
  } catch (err) {
    console.error('Error deleting profile option:', err);
    return res.status(500).json({ message: 'Failed to delete option' });
  }
});

// ==========================================
// UPDATE PROFILE
// ==========================================

app.put('/api/profile', requireAuth, async (req, res) => {
  const {
    full_name, headline, location, target_role,
    work_setup, skills, bio,
  } = req.body;

  if (
    typeof full_name !== 'string' ||
    typeof headline !== 'string' ||
    typeof location !== 'string' ||
    typeof skills !== 'string' ||
    !full_name.trim() ||
    !headline.trim() ||
    !location.trim() ||
    !skills.trim()
  ) {
    return res.status(400).json({
      message: 'Full name, degree/headline, location, and skills are required.',
    });
  }

  try {
    const result = await pool.query(
      `UPDATE users
       SET full_name = $1, headline = $2, location = $3,
           target_role = $4, work_setup = $5, skills = $6, bio = $7
       WHERE user_id = $8
       RETURNING ${USER_FIELDS}`,
      [
        full_name.trim(),
        headline.trim(),
        location.trim(),
        typeof target_role === 'string' ? target_role.trim() : '',
        typeof work_setup === 'string' ? work_setup.trim() : '',
        skills.trim(),
        typeof bio === 'string' ? bio.trim() : '',
        req.user.user_id,
      ]
    );

    if (!result.rows.length) {
      return res.status(404).json({ message: 'User not found' });
    }

    return res.status(200).json({
      message: 'Profile updated successfully',
      user: formatUser(result.rows[0]),
    });
  } catch (err) {
    console.error('Profile update error:', err);
    return res.status(500).json({ message: 'Failed to update profile' });
  }
});

// ==========================================
// PEOPLE DIRECTORY
// ==========================================

app.get('/api/users/directory', requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT ${USER_FIELDS}
       FROM users
       WHERE user_id <> $1
       ORDER BY full_name ASC`,
      [req.user.user_id]
    );

    const users = result.rows.map(formatUser);

    return res.status(200).json({
      success: true,
      users,
      total: users.length,
    });
  } catch (err) {
    console.error('Error fetching people directory:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to load people directory.',
    });
  }
});

// ==========================================
// CONNECTIONS
// ==========================================

app.get('/api/connections', requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT CASE
         WHEN user_a_id = $1 THEN user_b_id
         ELSE user_a_id
       END AS connected_user_id
       FROM connections
       WHERE user_a_id = $1 OR user_b_id = $1`,
      [req.user.user_id]
    );

    return res.status(200).json({
      connectedIds: result.rows.map(row => row.connected_user_id),
    });
  } catch (err) {
    console.error('Error fetching connections:', err);
    return res.status(500).json({ message: 'Failed to fetch connections.' });
  }
});

app.post('/api/connections', requireAuth, async (req, res) => {
  const targetUserId = getValidUserId(
    req.body.target_user_id || req.body.targetUserId
  );
  const currentUserId = req.user.user_id;

  if (!targetUserId) {
    return res.status(400).json({ message: 'A valid target_user_id is required.' });
  }

  if (targetUserId === currentUserId) {
    return res.status(400).json({ message: 'You cannot connect with yourself.' });
  }

  try {
    const target = await pool.query(
      'SELECT user_id FROM users WHERE user_id = $1',
      [targetUserId]
    );

    if (!target.rows.length) {
      return res.status(404).json({ message: 'User not found.' });
    }

    const userA = Math.min(currentUserId, targetUserId);
    const userB = Math.max(currentUserId, targetUserId);

    await pool.query(
      `INSERT INTO connections (user_a_id, user_b_id)
       VALUES ($1, $2)
       ON CONFLICT (user_a_id, user_b_id) DO NOTHING`,
      [userA, userB]
    );

    return res.status(200).json({
      message: 'Connection saved successfully.',
      connected: true,
      target_user_id: targetUserId,
    });
  } catch (err) {
    console.error('Error creating connection:', err);
    return res.status(500).json({ message: 'Failed to create connection.' });
  }
});

app.delete('/api/connections', requireAuth, async (req, res) => {
  const targetUserId = getValidUserId(
    req.body.target_user_id || req.body.targetUserId
  );
  const currentUserId = req.user.user_id;

  if (!targetUserId) {
    return res.status(400).json({ message: 'A valid target_user_id is required.' });
  }

  if (targetUserId === currentUserId) {
    return res.status(400).json({ message: 'Invalid connection.' });
  }

  try {
    const userA = Math.min(currentUserId, targetUserId);
    const userB = Math.max(currentUserId, targetUserId);

    await pool.query(
      'DELETE FROM connections WHERE user_a_id = $1 AND user_b_id = $2',
      [userA, userB]
    );

    return res.status(200).json({
      message: 'Connection removed successfully.',
      connected: false,
      target_user_id: targetUserId,
    });
  } catch (err) {
    console.error('Error removing connection:', err);
    return res.status(500).json({ message: 'Failed to remove connection.' });
  }
});

// ==========================================
// DIRECT MESSAGES
// ==========================================

app.get('/api/messages', requireAuth, async (req, res) => {
  const otherUserId = getValidUserId(req.query.withUserId);
  const currentUserId = req.user.user_id;

  if (!otherUserId || otherUserId === currentUserId) {
    return res.status(400).json({ message: 'Invalid conversation.' });
  }

  try {
    const otherUser = await pool.query(
      'SELECT user_id FROM users WHERE user_id = $1',
      [otherUserId]
    );

    if (!otherUser.rows.length) {
      return res.status(404).json({ message: 'User not found.' });
    }

    const result = await pool.query(
      `SELECT message_id, sender_id, recipient_id, text, is_read, created_at
       FROM messages
       WHERE (sender_id = $1 AND recipient_id = $2)
          OR (sender_id = $2 AND recipient_id = $1)
       ORDER BY created_at ASC, message_id ASC`,
      [currentUserId, otherUserId]
    );

    await pool.query(
      `UPDATE messages SET is_read = TRUE
       WHERE sender_id = $1 AND recipient_id = $2 AND is_read = FALSE`,
      [otherUserId, currentUserId]
    );

    return res.status(200).json({ messages: result.rows });
  } catch (err) {
    console.error('Error fetching messages:', err);
    return res.status(500).json({ message: 'Failed to fetch messages.' });
  }
});

app.post('/api/messages', requireAuth, async (req, res) => {
  const recipientId = getValidUserId(req.body.recipient_id);
  const messageText = typeof req.body.text === 'string' ? req.body.text.trim() : '';
  const senderId = req.user.user_id;

  if (!recipientId || !messageText) {
    return res.status(400).json({
      message: 'A valid recipient_id and message text are required.',
    });
  }

  if (recipientId === senderId) {
    return res.status(400).json({ message: 'You cannot send a message to yourself.' });
  }

  if (messageText.length > 5000) {
    return res.status(400).json({ message: 'Message must not exceed 5000 characters.' });
  }

  try {
    const recipient = await pool.query(
      'SELECT user_id FROM users WHERE user_id = $1',
      [recipientId]
    );

    if (!recipient.rows.length) {
      return res.status(404).json({ message: 'Recipient not found.' });
    }

    const result = await pool.query(
      `INSERT INTO messages (sender_id, recipient_id, text)
       VALUES ($1, $2, $3)
       RETURNING message_id, sender_id, recipient_id, text, is_read, created_at`,
      [senderId, recipientId, messageText]
    );

    return res.status(201).json({
      message: 'Message sent successfully.',
      sentMessage: result.rows[0],
    });
  } catch (err) {
    console.error('Error sending message:', err);
    return res.status(500).json({ message: 'Failed to send message.' });
  }
});

// ==========================================
// COMMUNITY POSTS
// ==========================================

// GET ALL POSTS
app.get('/api/posts', requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
         p.post_id,
         p.user_id,
         p.content,
         p.created_at,
         p.updated_at,
         u.full_name,
         u.role,
         u.headline,
         u.location,
         (SELECT COUNT(*)::INTEGER FROM post_likes pl
          WHERE pl.post_id = p.post_id) AS likes_count,
         (SELECT COUNT(*)::INTEGER FROM post_comments pc
          WHERE pc.post_id = p.post_id) AS comments_count,
         EXISTS (
           SELECT 1 FROM post_likes my_like
           WHERE my_like.post_id = p.post_id
             AND my_like.user_id = $1
         ) AS liked_by_me
       FROM posts p
       JOIN users u ON u.user_id = p.user_id
       ORDER BY p.created_at DESC`,
      [req.user.user_id]
    );

    return res.status(200).json({
      success: true,
      posts: result.rows,
    });
  } catch (err) {
    console.error('Error fetching posts:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to load posts.',
    });
  }
});

// CREATE POST
app.post('/api/posts', requireAuth, async (req, res) => {
  const content = typeof req.body.content === 'string'
    ? req.body.content.trim()
    : '';

  if (!content) {
    return res.status(400).json({
      success: false,
      message: 'Post content cannot be empty.',
    });
  }

  if (content.length > 5000) {
    return res.status(400).json({
      success: false,
      message: 'Post cannot exceed 5000 characters.',
    });
  }

  try {
    const result = await pool.query(
      `INSERT INTO posts (user_id, content)
       VALUES ($1, $2)
       RETURNING post_id`,
      [req.user.user_id, content]
    );

    const post = await pool.query(
      `SELECT
         p.post_id, p.user_id, p.content, p.created_at, p.updated_at,
         u.full_name, u.role, u.headline, u.location,
         0::INTEGER AS likes_count,
         0::INTEGER AS comments_count,
         FALSE AS liked_by_me
       FROM posts p
       JOIN users u ON u.user_id = p.user_id
       WHERE p.post_id = $1`,
      [result.rows[0].post_id]
    );

    return res.status(201).json({
      success: true,
      message: 'Post created successfully.',
      post: post.rows[0],
    });
  } catch (err) {
    console.error('Error creating post:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to create post.',
    });
  }
});

// DELETE OWN POST
app.delete('/api/posts/:postId', requireAuth, async (req, res) => {
  const postId = getValidUserId(req.params.postId);

  if (!postId) {
    return res.status(400).json({ success: false, message: 'Invalid post ID.' });
  }

  try {
    const result = await pool.query(
      `DELETE FROM posts
       WHERE post_id = $1 AND user_id = $2
       RETURNING post_id`,
      [postId, req.user.user_id]
    );

    if (!result.rows.length) {
      return res.status(404).json({
        success: false,
        message: 'Post not found or you do not own this post.',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Post deleted successfully.',
    });
  } catch (err) {
    console.error('Error deleting post:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to delete post.',
    });
  }
});

// LIKE OR UNLIKE POST
app.post('/api/posts/:postId/like', requireAuth, async (req, res) => {
  const postId = getValidUserId(req.params.postId);

  if (!postId) {
    return res.status(400).json({ success: false, message: 'Invalid post ID.' });
  }

  try {
    const post = await pool.query(
      'SELECT post_id FROM posts WHERE post_id = $1',
      [postId]
    );

    if (!post.rows.length) {
      return res.status(404).json({ success: false, message: 'Post not found.' });
    }

    const existing = await pool.query(
      'SELECT like_id FROM post_likes WHERE post_id = $1 AND user_id = $2',
      [postId, req.user.user_id]
    );

    let liked;

    if (existing.rows.length) {
      await pool.query(
        'DELETE FROM post_likes WHERE post_id = $1 AND user_id = $2',
        [postId, req.user.user_id]
      );
      liked = false;
    } else {
      await pool.query(
        `INSERT INTO post_likes (post_id, user_id)
         VALUES ($1, $2)
         ON CONFLICT (post_id, user_id) DO NOTHING`,
        [postId, req.user.user_id]
      );
      liked = true;
    }

    const count = await pool.query(
      'SELECT COUNT(*)::INTEGER AS likes_count FROM post_likes WHERE post_id = $1',
      [postId]
    );

    return res.status(200).json({
      success: true,
      liked,
      likes_count: count.rows[0].likes_count,
    });
  } catch (err) {
    console.error('Error liking post:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to update like.',
    });
  }
});

// GET COMMENTS
app.get('/api/posts/:postId/comments', requireAuth, async (req, res) => {
  const postId = getValidUserId(req.params.postId);

  if (!postId) {
    return res.status(400).json({ success: false, message: 'Invalid post ID.' });
  }

  try {
    const result = await pool.query(
      `SELECT
         c.comment_id, c.post_id, c.user_id, c.content, c.created_at,
         u.full_name, u.role, u.headline
       FROM post_comments c
       JOIN users u ON u.user_id = c.user_id
       WHERE c.post_id = $1
       ORDER BY c.created_at ASC`,
      [postId]
    );

    return res.status(200).json({
      success: true,
      comments: result.rows,
    });
  } catch (err) {
    console.error('Error fetching comments:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to load comments.',
    });
  }
});

// ADD COMMENT
app.post('/api/posts/:postId/comments', requireAuth, async (req, res) => {
  const postId = getValidUserId(req.params.postId);
  const content = typeof req.body.content === 'string'
    ? req.body.content.trim()
    : '';

  if (!postId || !content) {
    return res.status(400).json({
      success: false,
      message: 'A valid post ID and comment are required.',
    });
  }

  if (content.length > 2000) {
    return res.status(400).json({
      success: false,
      message: 'Comment cannot exceed 2000 characters.',
    });
  }

  try {
    const post = await pool.query(
      'SELECT post_id FROM posts WHERE post_id = $1',
      [postId]
    );

    if (!post.rows.length) {
      return res.status(404).json({
        success: false,
        message: 'Post not found.',
      });
    }

    const inserted = await pool.query(
      `INSERT INTO post_comments (post_id, user_id, content)
       VALUES ($1, $2, $3)
       RETURNING comment_id`,
      [postId, req.user.user_id, content]
    );

    const result = await pool.query(
      `SELECT
         c.comment_id, c.post_id, c.user_id, c.content, c.created_at,
         u.full_name, u.role, u.headline
       FROM post_comments c
       JOIN users u ON u.user_id = c.user_id
       WHERE c.comment_id = $1`,
      [inserted.rows[0].comment_id]
    );

    return res.status(201).json({
      success: true,
      message: 'Comment added successfully.',
      comment: result.rows[0],
    });
  } catch (err) {
    console.error('Error adding comment:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to add comment.',
    });
  }
});

// DELETE OWN COMMENT
app.delete('/api/posts/comments/:commentId', requireAuth, async (req, res) => {
  const commentId = getValidUserId(req.params.commentId);

  if (!commentId) {
    return res.status(400).json({
      success: false,
      message: 'Invalid comment ID.',
    });
  }

  try {
    const result = await pool.query(
      `DELETE FROM post_comments
       WHERE comment_id = $1 AND user_id = $2
       RETURNING comment_id`,
      [commentId, req.user.user_id]
    );

    if (!result.rows.length) {
      return res.status(404).json({
        success: false,
        message: 'Comment not found or you do not own this comment.',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Comment deleted successfully.',
    });
  } catch (err) {
    console.error('Error deleting comment:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to delete comment.',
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

    return res.status(200).json(result.rows);
  } catch (err) {
    console.error('Error fetching jobs:', err);
    return res.status(500).json({ message: 'Error fetching jobs' });
  }
});

app.post('/api/jobs', async (req, res) => {
  const {
    employer_id, title, company_name, location,
    job_type, salary_range, description,
  } = req.body;

  if (
    typeof title !== 'string' ||
    typeof company_name !== 'string' ||
    !title.trim() ||
    !company_name.trim()
  ) {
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
        employer_id || null,
        title.trim(),
        company_name.trim(),
        location || '',
        job_type || '',
        salary_range || '',
        description || '',
      ]
    );

    return res.status(201).json({
      message: 'Job posted successfully!',
      job: result.rows[0],
    });
  } catch (err) {
    console.error('Error posting job:', err);
    return res.status(500).json({ message: 'Error posting job' });
  }
});

// ==========================================
// APPLICATIONS
// ==========================================

app.post('/api/applications', async (req, res) => {
  const { job_id, applicant_id, resume_url } = req.body;

  if (!job_id || !applicant_id) {
    return res.status(400).json({
      message: 'job_id and applicant_id are required.',
    });
  }

  try {
    const result = await pool.query(
      `INSERT INTO applications (job_id, applicant_id, resume_url)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [job_id, applicant_id, resume_url || '']
    );

    return res.status(201).json({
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

    return res.status(500).json({ message: 'Error submitting application' });
  }
});

app.get('/api/applications/user/:userId', async (req, res) => {
  const userId = getValidUserId(req.params.userId);

  if (!userId) {
    return res.status(400).json({ message: 'Invalid user ID.' });
  }

  try {
    const result = await pool.query(
      `SELECT
         a.application_id, a.status, a.applied_at,
         j.title, j.company_name, j.location
       FROM applications a
       JOIN jobs j ON a.job_id = j.job_id
       WHERE a.applicant_id = $1
       ORDER BY a.applied_at DESC`,
      [userId]
    );

    return res.status(200).json(result.rows);
  } catch (err) {
    console.error('Error fetching applications:', err);
    return res.status(500).json({ message: 'Error fetching applications' });
  }
});

// ==========================================
// HEALTH CHECK
// ==========================================

app.get('/', (req, res) => {
  return res.status(200).json({
    message: 'HeyJob API is running!',
    status: 'online',
  });
});

// ==========================================
// 404 HANDLER
// ==========================================

app.use((req, res) => {
  return res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

// ==========================================
// ERROR HANDLER
// ==========================================

app.use((err, req, res, next) => {
  console.error('Server error:', err);

  if (res.headersSent) {
    return next(err);
  }

  return res.status(500).json({
    success: false,
    message: 'Internal server error.',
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
      console.log('Community Posts API is ready.');
    });
  } catch (err) {
    console.error('Failed to initialize database and start server:', err);
    process.exit(1);
  }
}

startServer();

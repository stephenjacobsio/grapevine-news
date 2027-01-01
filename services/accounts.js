const { Pool } = require('pg');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { randomUUID, randomBytes, createHash, scrypt, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');
const scryptAsync = promisify(scrypt);
const HASH_SIZE = 64;
const SCRYPT_OPTIONS = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const SESSION_SECONDS = 14 * 24 * 60 * 60;
const MAX_BOOKMARKS = 2000;
const COOKIE = 'grapevine_session';
const tokenHash = token => createHash('sha256').update(token).digest('hex');

function credentials(value) {
  const username = typeof value?.username === 'string' ? value.username.trim().toLowerCase() : '';
  const password = typeof value?.password === 'string' ? value.password : '';
  return /^[a-z0-9][a-z0-9._@+-]{2,63}$/.test(username) && password.length >= 10 && password.length <= 128
    ? { username, password } : null;
}
async function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, HASH_SIZE, SCRYPT_OPTIONS);
  return salt.toString('hex') + ':' + hash.toString('hex');
}
async function verifyPassword(password, stored) {
  // Do comparable hashing work even when the account does not exist.
  const valid = typeof stored === 'string' && /^[a-f0-9]{32}:[a-f0-9]{128}$/.test(stored);
  const [salt, hash] = valid ? stored.split(':') : ['0'.repeat(32), '0'.repeat(128)];
  const actual = await scryptAsync(password, Buffer.from(salt, 'hex'), HASH_SIZE, SCRYPT_OPTIONS);
  return timingSafeEqual(actual, Buffer.from(hash, 'hex')) && valid;
}
function safeHttp(value) {
  if (typeof value !== 'string' || value.length > 2048) return '';
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? value : '';
  } catch { return ''; }
}
const cleanText = (value, length) => typeof value === 'string' ? value.trim().slice(0, length) : '';
function savedArticle(value) {
  const url = safeHttp(value?.url);
  const title = cleanText(value?.title, 500);
  if (!url || !title) return null;
  return {
    url, title, description: cleanText(value.description, 2000),
    urlToImage: safeHttp(value.urlToImage), imageCredit: cleanText(value.imageCredit, 200),
    publishedAt: cleanText(value.publishedAt, 64), author: cleanText(value.author, 150),
    licenseUrl: safeHttp(value.licenseUrl),
    source: { id: cleanText(value.source?.id, 50), name: cleanText(value.source?.name, 160), url: safeHttp(value.source?.url) },
  };
}

async function createAccountStore(pool) {
  const migration = await readFile(path.join(__dirname, '../db/001_accounts.sql'), 'utf8');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(318729145)');
    await client.query(migration);
    await client.query('COMMIT');
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }

  return {
    async signup(username, password) {
      const hash = await hashPassword(password);
      const result = await pool.query('INSERT INTO grapevine_users(id, username, password_hash) VALUES ($1,$2,$3) ON CONFLICT(username) DO NOTHING RETURNING id, username', [randomUUID(), username, hash]);
      return result.rows[0] || null;
    },
    async login(username, password) {
      const result = await pool.query('SELECT id, username, password_hash FROM grapevine_users WHERE username=$1', [username]);
      const user = result.rows[0];
      if (!await verifyPassword(password, user?.password_hash)) return null;
      return { id: user.id, username: user.username };
    },
    async session(userId) {
      const token = randomBytes(32).toString('base64url');
      await pool.query('DELETE FROM grapevine_sessions WHERE expires_at < now()');
      await pool.query('INSERT INTO grapevine_sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+$3*interval \'1 second\')', [tokenHash(token), userId, SESSION_SECONDS]);
      return token;
    },
    async user(token) {
      if (!/^[A-Za-z0-9_-]{43}$/.test(token || '')) return null;
      const result = await pool.query('SELECT u.id, u.username FROM grapevine_sessions s JOIN grapevine_users u ON s.user_id=u.id WHERE s.token_hash=$1 AND s.expires_at>now()', [tokenHash(token)]);
      return result.rows[0] || null;
    },
    async logout(token) {
      if (/^[A-Za-z0-9_-]{43}$/.test(token || '')) await pool.query('DELETE FROM grapevine_sessions WHERE token_hash=$1', [tokenHash(token)]);
    },
    async bookmarks(userId) {
      const result = await pool.query('SELECT article FROM grapevine_bookmarks WHERE user_id=$1 ORDER BY saved_at DESC, url', [userId]);
      return result.rows.map(row => row.article);
    },
    async save(userId, article) {
      // Lock the user row so concurrent saves cannot exceed that account's bound.
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT id FROM grapevine_users WHERE id=$1 FOR UPDATE', [userId]);
        const result = await client.query('SELECT count(*)::int AS n FROM grapevine_bookmarks WHERE user_id=$1', [userId]);
        const exists = await client.query('SELECT 1 FROM grapevine_bookmarks WHERE user_id=$1 AND url=$2', [userId, article.url]);
        if (result.rows[0].n >= MAX_BOOKMARKS && !exists.rowCount) { await client.query('ROLLBACK'); return false; }
        await client.query('INSERT INTO grapevine_bookmarks(user_id,url,article) VALUES ($1,$2,$3) ON CONFLICT(user_id,url) DO UPDATE SET article=EXCLUDED.article', [userId, article.url, JSON.stringify(article)]);
        await client.query('COMMIT'); return true;
      } catch (error) { await client.query('ROLLBACK'); throw error; }
      finally { client.release(); }
    },
    async remove(userId, url) { await pool.query('DELETE FROM grapevine_bookmarks WHERE user_id=$1 AND url=$2', [userId, url]); },
  };
}

function sessionToken(req) {
  return (req.headers.cookie || '').split(';').map(part => part.trim()).find(part => part.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1) || '';
}
function createAccountRouter(express, store, { secure = false, publicOrigin = '' } = {}) {
  const router = express.Router();
  const cookieOptions = { httpOnly: true, sameSite: 'strict', path: '/', secure };
  const attempts = new Map();
  function limit(req, res, next) {
    const now = Date.now();
    const key = req.ip;
    const entry = attempts.get(key);
    const attempt = entry && now - entry.start < 600000 ? entry : { count: 0, start: now };
    attempt.count++;
    attempts.delete(key);
    attempts.set(key, attempt);
    if (attempts.size > 2000) attempts.delete(attempts.keys().next().value);
    if (attempt.count > 15) return res.status(429).json({error:'Too many attempts. Please try again later.'});
    next();
  }
  router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
  router.use((req,res,next)=>{
    if (['GET','HEAD'].includes(req.method)) return next();
    // Require an exact same-origin browser request (or explicitly configured reverse proxy URL).
    const origin = req.get('origin');
    try {
      const parsed = new URL(origin);
      if (publicOrigin ? parsed.origin !== publicOrigin : !['https:','http:'].includes(parsed.protocol) || parsed.host !== req.get('host')) throw new Error();
    } catch { return res.status(403).json({error:'Cross-origin requests are not allowed.'}); }
    return next();
  });
  router.use(express.json({limit:'24kb'}));
  async function requireUser(req,res,next) {
    const user = await store.user(sessionToken(req));
    if (!user) return res.status(401).json({error:'Please log in.'});
    req.account = user; next();
  }
  router.get('/',async(req,res)=>res.json({enabled:true,user:await store.user(sessionToken(req))}));
  const establish = async (req,res,user) => {
    await store.logout(sessionToken(req));
    const token = await store.session(user.id);
    res.cookie(COOKIE,token,{...cookieOptions,maxAge:SESSION_SECONDS*1000}).json({user});
  };
  router.post('/signup',limit,async(req,res)=>{
    const input=credentials(req.body);
    if (!input) return res.status(400).json({error:'Use a username of 3–64 characters and a password of 10–128 characters.'});
    const user = await store.signup(input.username,input.password);
    if (!user) return res.status(409).json({error:'That username is already taken.'});
    await establish(req,res,user);
  });
  router.post('/login',limit,async(req,res)=>{
    const input=credentials(req.body);
    if (!input) return res.status(401).json({error:'Invalid username or password.'});
    const user=await store.login(input.username,input.password);
    if(!user) return res.status(401).json({error:'Invalid username or password.'});
    await establish(req,res,user);
  });
  router.post('/logout',async(req,res)=>{
    await store.logout(sessionToken(req));
    res.clearCookie(COOKIE,cookieOptions).json({ok:true});
  });
  router.get('/bookmarks',requireUser,async(req,res)=>res.json({articles:await store.bookmarks(req.account.id)}));
  router.put('/bookmarks',requireUser,async(req,res)=>{
    const article=savedArticle(req.body);
    if (!article) return res.status(400).json({error:'Invalid article.'});
    if (!await store.save(req.account.id,article)) return res.status(409).json({error:'Saved article limit reached.'});
    res.json({articles:await store.bookmarks(req.account.id)});
  });
  router.delete('/bookmarks',requireUser,async(req,res)=>{
    const url=safeHttp(req.body?.url);
    if(!url) return res.status(400).json({error:'Invalid article URL.'});
    await store.remove(req.account.id,url);
    res.json({articles:await store.bookmarks(req.account.id)});
  });
  router.use((err,_req,res,_next)=>{
    // Avoid returning database internals or logging passwords.
    if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') return res.status(400).json({error:'Invalid request.'});
    console.error('Account operation failed',err.code || err.name || 'error');
    res.status(500).json({error:'Account service temporarily unavailable.'});
  });
  return router;
}

function createPool() {
  return new Pool({ ...(process.env.DATABASE_URL ? {connectionString:process.env.DATABASE_URL} : {}), max:10, connectionTimeoutMillis:10000 });
}
module.exports = { createPool, createAccountStore, createAccountRouter, credentials, savedArticle };

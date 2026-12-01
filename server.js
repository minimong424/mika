const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || __dirname;
const DATA_FILE = path.join(DATA_DIR, 'data.json');
try { if (DATA_DIR !== __dirname && !fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true }); } catch (e) {}

let db = { users: {}, friends: {}, messages: [] };
try { db = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); } catch (e) {}

function save() {
  try { fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2)); } catch (e) {}
}
function hashPwd(p, salt) {
  return crypto.createHash('sha256').update(salt + '|' + p).digest('hex');
}
function send(res, code, data) {
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS'
  });
  res.end(JSON.stringify(data));
}
function readBody(req) {
  return new Promise(resolve => {
    let b = '';
    req.on('data', c => b += c);
    req.on('end', () => { try { resolve(JSON.parse(b || '{}')); } catch (e) { resolve({}); } });
  });
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
};

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return send(res, 200, { ok: true });
  const u = new URL(req.url, 'http://localhost');
  const p = u.pathname;

  try {
    // 用户名查重
    if (p === '/api/checkname' && req.method === 'GET') {
      const name = String(u.searchParams.get('username') || '').trim();
      return send(res, 200, { ok: true, exists: !!db.users[name], username: name });
    }

    // 注册
    if (p === '/api/register' && req.method === 'POST') {
      const b = await readBody(req);
      const name = String(b.username || '').trim();
      const pwd = String(b.password || '').trim();
      const nickname = String(b.nickname || '').trim() || name;
      const bio = String(b.bio || '').trim();
      if (!name || !pwd) return send(res, 400, { ok: false, msg: '账号密码不能为空' });
      if (db.users[name]) return send(res, 400, { ok: false, msg: '用户名已存在，请修改' });
      const salt = crypto.randomBytes(8).toString('hex');
      db.users[name] = { salt, hash: hashPwd(pwd, salt), nickname, bio };
      db.friends[name] = db.friends[name] || [];
      save();
      return send(res, 200, { ok: true, username: name, nickname, bio });
    }

    // 保存个人资料（昵称 + 一句话简介）
    if (p === '/api/profile' && req.method === 'POST') {
      const b = await readBody(req);
      const name = String(b.user || '').trim();
      const nickname = String(b.nickname || '').trim();
      const bio = String(b.bio || '').trim();
      if (!name) return send(res, 400, { ok: false, msg: '请先登录' });
      if (!nickname) return send(res, 400, { ok: false, msg: '昵称不能为空' });
      if (!db.users[name]) return send(res, 404, { ok: false, msg: '用户不存在' });
      db.users[name].nickname = nickname;
      db.users[name].bio = bio;
      save();
      return send(res, 200, { ok: true, nickname, bio });
    }

    // 登录
    if (p === '/api/login' && req.method === 'POST') {
      const b = await readBody(req);
      const name = String(b.username || '').trim();
      const pwd = String(b.password || '').trim();
      const user = db.users[name];
      if (!user || user.hash !== hashPwd(pwd, user.salt)) {
        return send(res, 401, { ok: false, msg: '账号或密码错误' });
      }
      return send(res, 200, { ok: true, username: name });
    }

    // 状态：已注册用户、好友、消息、用户资料
    if (p === '/api/state' && req.method === 'GET') {
      const name = String(u.searchParams.get('user') || '');
      const profiles = {};
      for (const k of Object.keys(db.users)) {
        profiles[k] = { nickname: db.users[k].nickname || k, bio: db.users[k].bio || '' };
      }
      return send(res, 200, {
        ok: true,
        users: Object.keys(db.users),
        profiles,
        self: name ? (db.users[name] ? { nickname: db.users[name].nickname || name, bio: db.users[name].bio || '' } : null) : null,
        friends: name ? (db.friends[name] || []) : [],
        messages: db.messages.filter(m => !name || m.from === name || m.to === name)
      });
    }

    // 加好友（双向）
    if (p === '/api/friend' && req.method === 'POST') {
      const b = await readBody(req);
      const name = String(b.user || '').trim();
      const friend = String(b.friend || '').trim();
      if (!name || !friend) return send(res, 400, { ok: false, msg: '参数错误' });
      db.friends[name] = db.friends[name] || [];
      db.friends[friend] = db.friends[friend] || [];
      if (!db.friends[name].includes(friend)) db.friends[name].push(friend);
      if (!db.friends[friend].includes(name)) db.friends[friend].push(name);
      save();
      return send(res, 200, { ok: true });
    }

    // 留言
    if (p === '/api/message' && req.method === 'POST') {
      const b = await readBody(req);
      const from = String(b.from || '').trim();
      const to = String(b.to || '').trim();
      const text = String(b.text || '').slice(0, 500);
      if (!from || !to || !text) return send(res, 400, { ok: false, msg: '参数错误' });
      db.messages.push({ from, to, text, time: Date.now() });
      save();
      return send(res, 200, { ok: true });
    }

    // 静态资源
    let file = (p === '/' || p === '/mika') ? '/index.html' : p;
    file = path.normalize(file).replace(/^(\.\.[\/\\])+/, '');
    const full = path.join(__dirname, file);
    if (!full.startsWith(__dirname)) return send(res, 403, { ok: false });
    fs.readFile(full, (err, data) => {
      if (err) { res.writeHead(404); return res.end('Not found'); }
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(full)] || 'application/octet-stream',
        'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0'
      });
      res.end(data);
    });
  } catch (e) {
    send(res, 500, { ok: false, msg: String(e) });
  }
});

server.listen(PORT, () => console.log('Starfield server running at http://localhost:' + PORT));

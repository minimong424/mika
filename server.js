const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const HTTP_PORT = Number(process.env.HTTP_PORT || 80);
const HTTPS_PORT = Number(process.env.HTTPS_PORT || 443);
const CERT_DIR = process.env.CERT_DIR || path.join(__dirname, 'cert');
const DATA_DIR = process.env.DATA_DIR || __dirname;
const DATA_FILE = path.join(DATA_DIR, 'data.json');
try { if (DATA_DIR !== __dirname && !fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true }); } catch (e) {}

let db = { users: {}, friends: {}, requests: [], messages: [], starOwners: {} };
try {
  db = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  db.requests = db.requests || [];
  db.messages = db.messages || [];
  db.starOwners = db.starOwners || {};
  for (const k of Object.keys(db.users || {})) {
    if (!db.users[k].status) db.users[k].status = 'online';
    if (db.users[k].autoReply === undefined) db.users[k].autoReply = false;
    if (db.users[k].autoReplyText === undefined) db.users[k].autoReplyText = '';
  }
  for (const k of Object.keys(db.friends || {})) {
    if (!Array.isArray(db.friends[k])) db.friends[k] = [];
  }
} catch (e) {}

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

const handler = async (req, res) => {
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
      const starKey = String(b.starKey || '').trim();
      if (!name || !pwd) return send(res, 400, { ok: false, msg: '账号密码不能为空' });
      if (db.users[name]) return send(res, 400, { ok: false, msg: '用户名已存在，请修改' });
      // 若指定星球已被认领则拒绝
      if (starKey && db.starOwners[starKey]) return send(res, 400, { ok: false, msg: '这颗星星已经被选择了' });
      const salt = crypto.randomBytes(8).toString('hex');
      db.users[name] = { salt, hash: hashPwd(pwd, salt), nickname, bio, status: 'online', autoReply: false, autoReplyText: '', shape: 'triangle', color: '#f8e4bc', starType: 'twinkle', starKey: starKey || '' };
      db.friends[name] = [name]; // 自己一开始就在好友列表里
      if (starKey) db.starOwners[starKey] = name;
      save();
      return send(res, 200, { ok: true, username: name, nickname, bio, starKey });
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

    // 保存星星外观（形状/颜色/类型）
    if (p === '/api/star' && req.method === 'POST') {
      const b = await readBody(req);
      const name = String(b.user || '').trim();
      if (!db.users[name]) return send(res, 404, { ok: false, msg: '用户不存在' });
      if (b.shape) db.users[name].shape = String(b.shape).slice(0, 40);
      if (b.color) db.users[name].color = String(b.color).slice(0, 20);
      if (b.starType) db.users[name].starType = String(b.starType).slice(0, 20);
      save();
      return send(res, 200, { ok: true });
    }

    // 设置在线状态 / 自动回复
    if (p === '/api/status' && req.method === 'POST') {
      const b = await readBody(req);
      const name = String(b.user || '').trim();
      const status = String(b.status || 'online').trim();
      const autoReply = !!b.autoReply;
      const autoReplyText = String(b.autoReplyText || '').slice(0, 200);
      if (!db.users[name]) return send(res, 404, { ok: false, msg: '用户不存在' });
      if (!['offline','online','busy','hidden'].includes(status)) return send(res, 400, { ok: false, msg: '状态无效' });
      db.users[name].status = status;
      db.users[name].autoReply = autoReply;
      db.users[name].autoReplyText = autoReplyText;
      save();
      return send(res, 200, { ok: true, status, autoReply, autoReplyText });
    }

    // 状态：用户列表、资料、好友、申请、消息
    if (p === '/api/state' && req.method === 'GET') {
      const name = String(u.searchParams.get('user') || '');
      const profiles = {};
      const statuses = {};
      for (const k of Object.keys(db.users)) {
        profiles[k] = {
          nickname: db.users[k].nickname || k,
          bio: db.users[k].bio || '',
          shape: db.users[k].shape || 'triangle',
          color: db.users[k].color || '#f8e4bc',
          starType: db.users[k].starType || 'twinkle'
        };
        let st = db.users[k].status || 'online';
        // 隐身对他人显示为离线
        if (st === 'hidden' && k !== name) st = 'offline';
        statuses[k] = { status: st, autoReply: !!db.users[k].autoReply };
      }
      const self = name && db.users[name]
        ? { nickname: db.users[name].nickname || name, bio: db.users[name].bio || '', status: db.users[name].status || 'online', autoReply: !!db.users[name].autoReply, autoReplyText: db.users[name].autoReplyText || '' }
        : null;
      return send(res, 200, {
        ok: true,
        users: Object.keys(db.users),
        profiles,
        statuses,
        self,
        starOwners: db.starOwners || {},
        friends: name ? (db.friends[name] || []) : [],
        requests: name ? db.requests.filter(r => r.to === name && r.status === 'pending') : [],
        messages: db.messages.filter(m => !name || m.from === name || m.to === name)
      });
    }

    // 发起好友申请
    if (p === '/api/friend/request' && req.method === 'POST') {
      const b = await readBody(req);
      const from = String(b.user || '').trim();
      const to = String(b.friend || '').trim();
      if (!from || !to) return send(res, 400, { ok: false, msg: '参数错误' });
      if (from === to) return send(res, 400, { ok: false, msg: '不能添加自己为好友' });
      if (!db.users[from] || !db.users[to]) return send(res, 404, { ok: false, msg: '用户不存在' });
      if ((db.friends[from] || []).includes(to)) return send(res, 400, { ok: false, msg: '已经是好友了' });
      if (db.requests.some(r => r.from === from && r.to === to && r.status === 'pending')) {
        return send(res, 400, { ok: false, msg: '申请已发送，请等待对方通过' });
      }
      db.requests.push({ from, to, time: Date.now(), status: 'pending' });
      save();
      return send(res, 200, { ok: true });
    }

    // 处理好友申请：通过 / 拒绝
    if (p === '/api/friend/handle' && req.method === 'POST') {
      const b = await readBody(req);
      const me = String(b.user || '').trim();
      const from = String(b.from || '').trim();
      const accept = !!b.accept;
      const idx = db.requests.findIndex(r => r.from === from && r.to === me && r.status === 'pending');
      if (idx < 0) return send(res, 404, { ok: false, msg: '申请不存在或已处理' });
      db.requests[idx].status = accept ? 'accepted' : 'rejected';
      if (accept) {
        db.friends[me] = db.friends[me] || [];
        db.friends[from] = db.friends[from] || [];
        if (!db.friends[me].includes(from)) db.friends[me].push(from);
        if (!db.friends[from].includes(me)) db.friends[from].push(me);
      }
      save();
      return send(res, 200, { ok: true, accepted: accept });
    }

    // 删除好友（双向解除）
    if (p === '/api/friend/remove' && req.method === 'POST') {
      const b = await readBody(req);
      const me = String(b.user || '').trim();
      const f = String(b.friend || '').trim();
      if (!me || !f) return send(res, 400, { ok: false, msg: '参数错误' });
      if (me === f) return send(res, 400, { ok: false, msg: '不能删除自己' });
      db.friends[me] = (db.friends[me] || []).filter(x => x !== f);
      db.friends[f] = (db.friends[f] || []).filter(x => x !== me);
      save();
      return send(res, 200, { ok: true });
    }

    // 留言（仅好友之间，不能给自己发）
    if (p === '/api/message' && req.method === 'POST') {
      const b = await readBody(req);
      const from = String(b.from || '').trim();
      const to = String(b.to || '').trim();
      const text = String(b.text || '').slice(0, 500);
      if (!from || !to || !text) return send(res, 400, { ok: false, msg: '参数错误' });
      if (from === to) return send(res, 400, { ok: false, msg: '不能给自己发消息' });
      if (!(db.friends[from] || []).includes(to) || !(db.friends[to] || []).includes(from)) {
        return send(res, 403, { ok: false, msg: '你们还不是好友，请等待对方通过好友申请' });
      }
      db.messages.push({ from, to, text, time: Date.now() });
      // 对方开启自动回复时，每收到一条消息就回一条设定内容（用户主动设置）
      if (db.users[to] && db.users[to].autoReply) {
        const reply = db.users[to].autoReplyText || '我暂时无法回复，请稍后再联系。';
        db.messages.push({ from: to, to: from, text: reply, time: Date.now() + 1 });
      }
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
};

// HTTP 80：直接服务（http://IP/）
http.createServer(handler).listen(HTTP_PORT, () =>
  console.log('HTTP listening on ' + HTTP_PORT));

// HTTPS 443：用自签证书（https://IP/）
try {
  const key = fs.readFileSync(path.join(CERT_DIR, 'key.pem'));
  const cert = fs.readFileSync(path.join(CERT_DIR, 'cert.pem'));
  https.createServer({ key, cert }, handler).listen(HTTPS_PORT, () =>
    console.log('HTTPS listening on ' + HTTPS_PORT));
} catch (e) {
  console.log('HTTPS disabled (no cert): ' + e.message);
}

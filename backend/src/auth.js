import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { db } from './db.js';

const secret = () => process.env.JWT_SECRET || 'change-this-secret';
export function login(req, res) {
  const { username, password } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE username=?').get(username);
  if (!user || !bcrypt.compareSync(password || '', user.password_hash)) return res.status(401).json({ message: 'Sai tài khoản hoặc mật khẩu' });
  const token = jwt.sign({ id: user.id, username: user.username, role: user.role, full_name: user.full_name }, secret(), { expiresIn: '8h' });
  res.json({ token, user: { id: user.id, username: user.username, role: user.role, full_name: user.full_name } });
}
export function auth(req, res, next) {
  const h = req.headers.authorization || '';
  if (!h.startsWith('Bearer ')) return res.status(401).json({ message: 'Thiếu token' });
  try { req.user = jwt.verify(h.slice(7), secret()); next(); }
  catch { res.status(401).json({ message: 'Token không hợp lệ hoặc đã hết hạn' }); }
}
export function adminOnly(req, res, next) {
  if (req.user?.role !== 'ADMIN') return res.status(403).json({ message: 'Chỉ Admin được thực hiện thao tác này' });
  next();
}
export function agentAuth(req, res, next) {
  const token = req.headers['x-agent-token'];
  if (!token || token !== (process.env.AGENT_TOKEN || 'CHANGE_ME_AGENT_TOKEN')) return res.status(401).json({ message: 'Agent token không hợp lệ' });
  next();
}

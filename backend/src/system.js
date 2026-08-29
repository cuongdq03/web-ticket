import {db} from './db.js';
export function info(req,res){res.json({app:'Asset IT',version:'3.0',database:'SQLite',node:process.version,server_time:new Date().toISOString(),asset_count:db.prepare('SELECT COUNT(*) c FROM assets').get().c,ticket_count:db.prepare('SELECT COUNT(*) c FROM tickets').get().c})}

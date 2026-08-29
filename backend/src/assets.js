import { db, history } from './db.js';

const fields = ['asset_code','hostname','device_type','category','manufacturer','model','serial_number','cpu','ram_gb','disk_gb','operating_system','ip_address','mac_address','status','employee_id','location','purchase_date','warranty_end','purchase_cost','notes'];
const nullable = v => v === undefined || v === null || v === '' ? null : v;
function payload(body) {
  const p = {};
  for (const f of fields) p[f] = nullable(body[f]);
  p.device_type = p.device_type || 'Desktop';
  p.category = p.category || 'Computer';
  p.status = p.status || 'ACTIVE';
  p.purchase_cost = Number(p.purchase_cost || 0);
  if (p.employee_id !== null) p.employee_id = Number(p.employee_id);
  if (p.ram_gb !== null) p.ram_gb = Number(p.ram_gb);
  if (p.disk_gb !== null) p.disk_gb = Number(p.disk_gb);
  return p;
}
function selectAsset(id) {
  return db.prepare(`SELECT a.*, e.employee_code, e.full_name AS employee_name, e.department, e.email
    FROM assets a LEFT JOIN employees e ON e.id=a.employee_id WHERE a.id=?`).get(id);
}

export function list(req, res) {
  const { q='', status='', category='', employee_id='', page='1', limit='20' } = req.query;
  const p = Math.max(1, Number(page)); const l = Math.min(100, Math.max(1, Number(limit))); const args=[];
  let where='WHERE 1=1';
  if(q){where += ` AND (a.asset_code LIKE ? OR a.hostname LIKE ? OR a.serial_number LIKE ? OR a.ip_address LIKE ? OR e.full_name LIKE ?)`; const s=`%${q}%`; args.push(s,s,s,s,s);}
  if(status){where+=' AND a.status=?';args.push(status);}
  if(category){where+=' AND a.category=?';args.push(category);}
  if(employee_id){where+=' AND a.employee_id=?';args.push(Number(employee_id));}
  const total=db.prepare(`SELECT COUNT(*) c FROM assets a LEFT JOIN employees e ON e.id=a.employee_id ${where}`).get(...args).c;
  const rows=db.prepare(`SELECT a.*, e.employee_code, e.full_name AS employee_name, e.department FROM assets a LEFT JOIN employees e ON e.id=a.employee_id ${where} ORDER BY a.updated_at DESC,a.id DESC LIMIT ? OFFSET ?`).all(...args,l,(p-1)*l);
  res.json({data:rows,page:p,limit:l,total,pages:Math.ceil(total/l)});
}
export function get(req,res){ const a=selectAsset(req.params.id); if(!a)return res.status(404).json({message:'Không tìm thấy tài sản'}); a.history=db.prepare('SELECT * FROM asset_history WHERE asset_id=? ORDER BY id DESC').all(a.id); a.maintenance=db.prepare('SELECT * FROM maintenance WHERE asset_id=? ORDER BY id DESC').all(a.id); res.json(a); }
export function create(req,res){
  const p=payload(req.body); if(!p.asset_code)return res.status(400).json({message:'Mã tài sản là bắt buộc'});
  try { const result=db.prepare(`INSERT INTO assets(${fields.join(',')}) VALUES(${fields.map(()=>'?').join(',')})`).run(...fields.map(f=>p[f])); history(result.lastInsertRowid,'CREATED','Tạo tài sản',req.user.username); res.status(201).json(selectAsset(result.lastInsertRowid)); }
  catch(e){res.status(400).json({message:e.message.includes('UNIQUE')?'Mã tài sản đã tồn tại':e.message});}
}
export function update(req,res){
  const old=selectAsset(req.params.id); if(!old)return res.status(404).json({message:'Không tìm thấy tài sản'}); const p=payload({...old,...req.body});
  try { db.prepare(`UPDATE assets SET ${fields.map(f=>`${f}=?`).join(',')},updated_at=CURRENT_TIMESTAMP WHERE id=?`).run(...fields.map(f=>p[f]),req.params.id); history(req.params.id,'UPDATED','Cập nhật thông tin tài sản',req.user.username); res.json(selectAsset(req.params.id)); }
  catch(e){res.status(400).json({message:e.message.includes('UNIQUE')?'Mã tài sản đã tồn tại':e.message});}
}
export function remove(req,res){ const a=selectAsset(req.params.id); if(!a)return res.status(404).json({message:'Không tìm thấy tài sản'}); db.prepare('DELETE FROM assets WHERE id=?').run(req.params.id); res.json({message:'Đã xóa tài sản'}); }
export function dashboard(req,res){
  const counts=Object.fromEntries(db.prepare('SELECT status,COUNT(*) c FROM assets GROUP BY status').all().map(x=>[x.status,x.c]));
  const categories=db.prepare('SELECT category,COUNT(*) c FROM assets GROUP BY category ORDER BY c DESC').all();
  const expiring=db.prepare(`SELECT COUNT(*) c FROM assets WHERE warranty_end IS NOT NULL AND warranty_end<>'' AND date(warranty_end) BETWEEN date('now') AND date('now','+30 day')`).get().c;
  const online=db.prepare("SELECT COUNT(*) c FROM assets WHERE last_seen IS NOT NULL AND datetime(last_seen)>=datetime('now','-15 minutes')").get().c;
  const openMaintenance=db.prepare("SELECT COUNT(*) c FROM maintenance WHERE status<>'DONE'").get().c;
  const recent=db.prepare(`SELECT a.id,a.asset_code,a.hostname,a.status,a.last_seen,a.updated_at,e.full_name employee_name FROM assets a LEFT JOIN employees e ON e.id=a.employee_id ORDER BY a.updated_at DESC LIMIT 8`).all();
  res.json({total:db.prepare('SELECT COUNT(*) c FROM assets').get().c,active:counts.ACTIVE||0,repair:counts.REPAIR||0,retired:counts.RETIRED||0,lost:counts.LOST||0,stock:counts.STOCK||0,online,expiring,openMaintenance,categories,recent});
}
export function inventory(req,res){
  const b=req.body||{}; if(!b.hostname && !b.mac_address)return res.status(400).json({message:'hostname hoặc MAC là bắt buộc'});
  let asset=b.mac_address ? db.prepare('SELECT * FROM assets WHERE mac_address=?').get(b.mac_address) : null;
  if(!asset && b.hostname) asset=db.prepare('SELECT * FROM assets WHERE hostname=?').get(b.hostname);
  const data={hostname:b.hostname||null,device_type:b.device_type||'Desktop',category:b.category||'Computer',manufacturer:b.manufacturer||null,model:b.model||null,serial_number:b.serial_number||null,cpu:b.cpu||null,ram_gb:b.ram_gb||null,disk_gb:b.disk_gb||null,operating_system:b.operating_system||null,ip_address:b.ip_address||null,mac_address:b.mac_address||null,last_seen:new Date().toISOString(),status:'ACTIVE'};
  if(asset){ db.prepare(`UPDATE assets SET ${Object.keys(data).map(k=>`${k}=?`).join(',')},updated_at=CURRENT_TIMESTAMP WHERE id=?`).run(...Object.values(data),asset.id); history(asset.id,'INVENTORY','Agent cập nhật inventory','agent'); return res.json(selectAsset(asset.id)); }
  const code=`AUTO-${String(Date.now()).slice(-8)}`; const all={asset_code:code,...data}; const r=db.prepare(`INSERT INTO assets(${Object.keys(all).join(',')}) VALUES(${Object.keys(all).map(()=>'?').join(',')})`).run(...Object.values(all)); history(r.lastInsertRowid,'INVENTORY','Agent tạo tài sản mới','agent'); res.status(201).json(selectAsset(r.lastInsertRowid));
}
export function historyList(req,res){
  const rows=db.prepare(`SELECT h.*,a.asset_code,a.hostname FROM asset_history h JOIN assets a ON a.id=h.asset_id ORDER BY h.id DESC LIMIT 300`).all(); res.json(rows);
}
